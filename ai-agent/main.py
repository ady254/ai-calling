import asyncio
import logging
import json
import aiohttp
from dotenv import load_dotenv
from livekit.agents import AgentSession, Agent, JobContext, JobProcess, WorkerOptions, cli, TurnHandlingOptions
from livekit.agents.voice.room_io import RoomInputOptions, RoomOptions
from livekit.plugins import silero
import os

from providers import (
    get_stt_provider,
    get_llm_provider,
    get_tts_provider,
    STTProvider,
    LLMProvider,
    TTSProvider,
)

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("voice-agent")

_SENSITIVE_KEY_PARTS = (
    "transcript", "phone", "email", "password", "token",
    "authorization", "secret", "api_key", "apikey", "dsn", "prompt",
)


def _scrub_sentry_data(obj, depth: int = 0):
    if depth > 6:
        return obj
    if isinstance(obj, dict):
        return {
            k: ("[redacted]" if any(p in str(k).lower() for p in _SENSITIVE_KEY_PARTS) else _scrub_sentry_data(v, depth + 1))
            for k, v in obj.items()
        }
    if isinstance(obj, (list, tuple)):
        return [_scrub_sentry_data(v, depth + 1) for v in obj]
    return obj


def _scrub_sentry_event(event: dict, _hint: dict) -> dict:
    for section in ("extra", "contexts", "tags"):
        if section in event:
            event[section] = _scrub_sentry_data(event[section])
    return event


def _init_sentry() -> None:
    dsn = os.getenv("SENTRY_DSN", "").strip()
    if not dsn:
        logger.info("SENTRY_DSN not set — error tracking disabled")
        return
    try:
        # pyrefly: ignore[missing-import]
        import sentry_sdk
    except ImportError:
        logger.warning("sentry-sdk not installed — error tracking disabled")
        return
    sentry_sdk.init(
        dsn=dsn,
        environment=os.getenv("ENVIRONMENT", "development"),
        before_send=_scrub_sentry_event,
    )
    sentry_sdk.set_tag("service", "ai-agent")
    logger.info("Sentry initialized for ai-agent")


_init_sentry()

BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:8000")
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "dev-internal-key-change-me")
ELEVENLABS_VOICE_ID = os.getenv("ELEVENLABS_VOICE_ID", "qtqlHrXyBpEXHx2JBPgx")

# ── TTS voice (ElevenLabs) ────────────────────────────────────────────────
# Model latency/quality ladder (pick via env):
#   eleven_flash_v2_5      ~75ms   fastest, lowest fidelity
#   eleven_turbo_v2_5      ~250ms  good balance (default)
#   eleven_multilingual_v2 ~500ms+ best fidelity, too slow for live calls
ELEVENLABS_MODEL = os.getenv("ELEVENLABS_MODEL", "eleven_flash_v2_5")
# stability/similarity/style/speed should MATCH what you tuned in the ElevenLabs
# dashboard for this voice — otherwise it sounds different from your preview.
ELEVENLABS_STABILITY = float(os.getenv("ELEVENLABS_STABILITY", "0.42"))
ELEVENLABS_SIMILARITY_BOOST = float(os.getenv("ELEVENLABS_SIMILARITY_BOOST", "0.78"))
ELEVENLABS_STYLE = float(os.getenv("ELEVENLABS_STYLE", "0.0"))          # [0.0-1.0] exaggeration
ELEVENLABS_SPEED = float(os.getenv("ELEVENLABS_SPEED", "1.0"))          # [0.8-1.2] talking speed
# speaker_boost lifts voice presence but adds a little latency — off by default for speed.
ELEVENLABS_SPEAKER_BOOST = os.getenv("ELEVENLABS_SPEAKER_BOOST", "false").lower() == "true"
# Default voice gender used for gendered languages (e.g. Hindi verbs) when the
# campaign/agent config does not specify voice_gender explicitly.
DEFAULT_VOICE_GENDER = os.getenv("DEFAULT_VOICE_GENDER", "female").strip().lower()

# ── LLM (Gemini) ──────────────────────────────────────────────────────────
# gemini-2.5-flash-lite is faster and has a higher free-tier request cap than
# gemini-2.5-flash (which is 5 req/min free → 429s that break the call).
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

# ── Turn-taking (how long to wait after the caller stops before replying) ──
# Lower max_delay = snappier replies; too low cuts callers off mid-thought on PSTN.
ENDPOINTING_MIN_DELAY = float(os.getenv("ENDPOINTING_MIN_DELAY", "0.35"))
ENDPOINTING_MAX_DELAY = float(os.getenv("ENDPOINTING_MAX_DELAY", "0.8"))

# Shared aiohttp session reused across calls to avoid per-call TCP/TLS overhead.
_http_session: aiohttp.ClientSession | None = None


def _get_http_session() -> aiohttp.ClientSession:
    global _http_session
    if _http_session is None or _http_session.closed:
        _http_session = aiohttp.ClientSession(
            timeout=aiohttp.ClientTimeout(total=10)
        )
    return _http_session


def prewarm(proc: JobProcess) -> None:
    """Preload Silero VAD once per worker process instead of on every call."""
    proc.userdata["vad"] = silero.VAD.load()
    logger.info("Prewarmed Silero VAD")


class MyAgent(Agent):
    def __init__(self, instructions: str):
        super().__init__(instructions=instructions)
        # Transcript is populated by on_user_input / on_agent_reply hooks below
        self.transcript: list[str] = []


async def fetch_campaign(campaign_id: str, contact_id: str | None = None) -> dict | None:
    try:
        headers = {"X-Internal-Key": INTERNAL_API_KEY}
        params = {"contact_id": contact_id} if contact_id else {}
        session = _get_http_session()
        async with session.get(
            f"{BACKEND_URL}/agent/internal/campaign/{campaign_id}",
            headers=headers,
            params=params,
        ) as resp:
            if resp.status == 200:
                return await resp.json()
            else:
                logger.warning(f"Campaign fetch returned {resp.status}")
    except Exception as e:
        logger.error(f"Failed to fetch campaign: {e}")
    return None


async def save_call_log(
    contact_id: str | None,
    campaign_id: str | None,
    transcript: str,
    duration: int,
) -> None:
    # Fix #2: Guard against None IDs — backend would crash on UUID(None)
    if not contact_id or not campaign_id:
        logger.warning(
            "save_call_log: missing contact_id or campaign_id — skipping log save. "
            f"contact_id={contact_id}, campaign_id={campaign_id}"
        )
        return

    try:
        headers = {"X-Internal-Key": INTERNAL_API_KEY}
        session = _get_http_session()
        # Fix #2: Properly await the response and check status
        async with session.post(
            f"{BACKEND_URL}/agent/internal/call_log",
            headers=headers,
            json={
                "contact_id": contact_id,
                "campaign_id": campaign_id,
                "status": "completed",
                "transcript": transcript,
                "duration": duration,
            },
        ) as resp:
            if resp.status != 200:
                body = await resp.text()
                logger.error(
                    f"Call log save returned HTTP {resp.status}: {body}"
                )
            else:
                logger.info("Call log saved successfully")
    except Exception as e:
        logger.error(f"Failed to save call log: {e}")


def _build_greeting(
    language: str,
    contact_name: str | None,
    company_name: str | None,
    voice_gender: str = "female",
) -> str:
    """Localized opening line with AI disclosure and gender-matched Hindi verbs.

    Spoken directly via TTS before the LLM runs, so it must match the voice's
    gender and script directly.
    """
    is_female = (voice_gender or "female").strip().lower() != "male"
    company = (company_name or "").strip() or "our team"
    hi_verb = "रही" if is_female else "रहा"

    templates = {
        "en": (
            "Hi {name}, I'm an AI assistant calling from {company}. Is this a good time to talk?",
            "Hi, I'm an AI assistant calling from {company}. Is this a good time to talk?",
        ),
        "hi": (
            f"नमस्ते {{name}}, मैं {{company}} की तरफ से एक एआई असिस्टेंट बोल {hi_verb} हूँ। क्या अभी बात करने का सही समय है?",
            f"नमस्ते, मैं {{company}} की तरफ से एक एआई असिस्टेंट बोल {hi_verb} हूँ। क्या अभी बात करने का सही समय है?",
        ),
        "ar": (
            "مرحباً {name}، أنا مساعد ذكاء اصطناعي أتصل بك من {company}. هل هذا وقت مناسب للحديث؟",
            "مرحباً، أنا مساعد ذكاء اصطناعي أتصل بك من {company}. هل هذا وقت مناسب للحديث؟",
        ),
    }
    with_name, without_name = templates.get(language, templates["en"])
    template = with_name if contact_name else without_name
    return template.format(name=contact_name, company=company)


def _build_phone_call_style(language: str, voice_gender: str = "female") -> str:
    """Build concise, language-appropriate live-call speaking instructions."""
    base = (
        "\n\nThis is a live phone call. Reply in plain spoken sentences only: "
        "no markdown, no asterisks, no bullet points, no parenthetical stage "
        "directions. Keep each reply short (1-2 sentences) and conversational."
    )
    if language == "hi":
        is_female = (voice_gender or "female").strip().lower() != "male"
        gender_rule = (
            "You are speaking with a FEMALE voice. Always use feminine first-person Hindi verbs "
            "(for example: 'बोल रही हूँ', 'कर रही हूँ', 'बताती हूँ', 'भेज दूँगी'). Never use masculine forms like 'रहा हूँ' or 'सकता हूँ'."
            if is_female
            else "You are speaking with a MALE voice. Always use masculine first-person Hindi verbs "
            "(for example: 'बोल रहा हूँ', 'कर रहा हूँ', 'बताता हूँ', 'भेज दूँगा')."
        )
        return (
            base
            + f"\n{gender_rule}\n"
            + "Write Hindi in Devanagari script so the voice pronounces it naturally. "
            + "Sound warm and natural like a real person on the phone — use short everyday words "
            + "('जी', 'अच्छा', 'ठीक है', 'समझ गई/गया') instead of stiff formal Hindi."
        )
    if language == "ar":
        return (
            base
            + "\nSpeak naturally and warmly like a real person on the phone, using short polite phrases."
        )
    return (
        base
        + "\nTalk like a real person on the phone, not a script: use contractions "
        + "(I'm, that's, we'll), start replies with a brief natural acknowledgment "
        + "when it fits (Sure, Got it, Okay), and vary your phrasing instead of "
        + "reusing the same stock lines. Avoid stiff customer-service phrases like "
        + "'That's a good question' or 'I understand your concern.'"
    )


async def entrypoint(ctx: JobContext):
    logger.info(f"Connecting to room {ctx.room.name}")
    await ctx.connect()

    metadata_str = ""
    for p in ctx.room.remote_participants.values():
        if p.metadata:
            metadata_str = p.metadata
            break

    campaign_id: str | None = None
    contact_id: str | None = None

    if metadata_str:
        # Fix #3: Replace bare `except: pass` with specific exception types
        try:
            metadata = json.loads(metadata_str)
            campaign_id = metadata.get("campaign_id")
            contact_id = metadata.get("contact_id")
        except (json.JSONDecodeError, KeyError, TypeError) as e:
            logger.warning(f"Failed to parse participant metadata: {e}. Raw: {metadata_str!r}")

    # Twilio-originated SIP calls carry no participant metadata (Twilio doesn't
    # set it), so the backend encodes campaign/contact context in the room name
    # instead: "call-<campaign_id>-<contact_id>" (see call_routes.py twilio_twiml).
    # UUIDs are a fixed 36 chars, which lets us slice them out even though they
    # contain hyphens themselves.
    if not campaign_id and ctx.room.name.startswith("call-"):
        remainder = ctx.room.name[len("call-"):]
        UUID_LEN = 36
        if len(remainder) >= UUID_LEN:
            campaign_id = remainder[:UUID_LEN]
            rest = remainder[UUID_LEN:]
            if rest.startswith("-") and len(rest) - 1 >= UUID_LEN:
                contact_id = rest[1:1 + UUID_LEN]
            logger.info(f"Parsed from room name: campaign_id={campaign_id}, contact_id={contact_id}")

    voice_id = ELEVENLABS_VOICE_ID
    voice_gender = DEFAULT_VOICE_GENDER
    greeting = "Hello, I'm an AI assistant. How can I help you today?"
    # These defaults are tuned to sound more natural and less robotic on live
    # phone calls. They can be overridden per campaign/agent or via env vars.
    stability = ELEVENLABS_STABILITY
    similarity_boost = ELEVENLABS_SIMILARITY_BOOST
    language = "en"
    campaign: dict | None = None
    raw_prompt = "You are a helpful AI assistant. Keep your answers brief."

    if campaign_id:
        logger.info(f"Fetching campaign config for: {campaign_id}")
        campaign = await fetch_campaign(campaign_id, contact_id)
        if campaign:
            # ai_prompt already has {{variables}} rendered server-side
            # (see /agent/internal/campaign in the backend) using this
            # contact's custom_fields (e.g. doctor_name, appointment_date).
            raw_prompt = campaign.get("ai_prompt") or raw_prompt
            if campaign.get("ai_voice"):
                voice_id = campaign.get("ai_voice")
            if campaign.get("voice_gender"):
                voice_gender = str(campaign.get("voice_gender")).strip().lower()

            stability = campaign.get("stability", stability)
            similarity_boost = campaign.get("similarity_boost", similarity_boost)
            language = campaign.get("language") or "en"

            variables = campaign.get("variables") or {}
            contact_name = variables.get("name")
            company_name = (
                variables.get("company_name")
                or variables.get("business_name")
                or campaign.get("campaign_name")
            )
            greeting = _build_greeting(language, contact_name, company_name, voice_gender)

    instructions = raw_prompt + _build_phone_call_style(language, voice_gender)

    # Deepgram's streaming WebSockets API does NOT support Whisper models (returns 405).
    # Deepgram nova-2 and nova-3 both support Arabic ("ar") natively!
    LANGUAGE_NAMES = {"en": "English", "hi": "Hindi", "ar": "Arabic"}
    language_name = LANGUAGE_NAMES.get(language, "English")
    instructions += f"\n\nRespond only in {language_name}, regardless of the language used elsewhere in these instructions."

    # Injectable providers for STT, LLM, and TTS (SOLID B1 fix)
    # Providers can be overridden via campaign config or environment variables
    campaign_data = campaign or {}
    stt_provider = get_stt_provider(campaign_data.get("stt_provider"))
    llm_provider = get_llm_provider(campaign_data.get("llm_provider"))
    tts_provider = get_tts_provider(campaign_data.get("tts_provider"))

    stt = stt_provider.build_stt(model="nova-3", language=language)

    my_agent = MyAgent(instructions=instructions)
    vad = ctx.proc.userdata.get("vad") or silero.VAD.load()

    session = AgentSession(
        vad=vad,
        stt=stt,
        llm=llm_provider.build_llm(model=GEMINI_MODEL),
        tts=tts_provider.build_tts(
            model=ELEVENLABS_MODEL,
            voice_id=voice_id,
            language=language,
            stability=stability,
            similarity_boost=similarity_boost,
            style=ELEVENLABS_STYLE,
            speed=ELEVENLABS_SPEED,
            use_speaker_boost=ELEVENLABS_SPEAKER_BOOST,
        ),
        allow_interruptions=True,
        turn_handling=TurnHandlingOptions(
            endpointing={"mode": "fixed", "min_delay": ENDPOINTING_MIN_DELAY, "max_delay": ENDPOINTING_MAX_DELAY},
            interruption={"enabled": True, "discard_audio_if_uninterruptible": True},
        ),
    )

    # Fix #25: Use get_running_loop() — get_event_loop() is deprecated in Python 3.10+
    start_time = asyncio.get_running_loop().time()

    # Transcript collection. The old user_speech_committed /
    # agent_speech_committed events don't exist in livekit-agents 1.6.x, so
    # those handlers never fired and every call saved an empty transcript.
    # This version emits `conversation_item_added` for each committed turn
    # (including the session.say greeting), carrying a ChatMessage whose
    # .text_content joins all text parts.
    @session.on("conversation_item_added")
    def on_conversation_item(ev):
        role = getattr(ev.item, "role", None)
        text = getattr(ev.item, "text_content", None)
        if role in ("user", "assistant") and text:
            label = "User" if role == "user" else "Agent"
            my_agent.transcript.append(f"{label}: {text}")

    # Per-turn latency logging (non-blocking, no PII / no transcript text).
    @session.on("metrics_collected")
    def on_metrics_collected(ev):
        m = getattr(ev, "metrics", None)
        if m is None:
            return
        metric_type = type(m).__name__
        parts = []
        for field in ("ttft", "ttfb", "duration", "end_of_utterance_delay", "transcription_delay"):
            val = getattr(m, field, None)
            if isinstance(val, (int, float)):
                parts.append(f"{field}={val * 1000:.0f}ms")
        if parts:
            logger.info(f"latency[{metric_type}] " + " ".join(parts))

    # Register disconnect handler BEFORE session.say so early hangups still save the call log.
    @ctx.room.on("participant_disconnected")
    def on_participant_disconnected(participant):
        logger.info(f"Participant disconnected: {participant.identity}")
        # Fix #25: get_running_loop() is the correct async-safe API
        end_time = asyncio.get_running_loop().time()
        duration = int(end_time - start_time)
        full_transcript = "\n".join(my_agent.transcript)
        logger.info(f"Saving call log. Duration={duration}s, transcript_lines={len(my_agent.transcript)}")
        asyncio.create_task(
            save_call_log(contact_id, campaign_id, full_transcript, duration)
        )

    room_options = RoomOptions(
        audio_input=RoomInputOptions(),
    )

    await session.start(
        room=ctx.room,
        agent=my_agent,
        room_options=room_options,
    )

    logger.info("Agent joined and is now listening.")
    await session.say(greeting)


if __name__ == "__main__":
    cli.run_app(WorkerOptions(entrypoint_fnc=entrypoint, prewarm_fnc=prewarm))