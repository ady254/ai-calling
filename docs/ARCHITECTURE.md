# Architecture

## 1. Call Lifecycle (Step by Step)

1. **Start Campaign (Dashboard -> API)**
   - Frontend calls `POST /call/campaign/{campaign_id}/start` (`frontend/services/campaign-service.ts` -> `backend/app/api/call_routes.py:start_campaign`).
   - `start_campaign` checks tenant ownership (`get_user_business`), verifies status is not already `CampaignStatus.ACTIVE`, checks pending/total contacts via `CampaignRepository`, and calls `start_campaign_execution` (`backend/app/services/campaign_executor.py`).
2. **Enqueue Campaign Job**
   - `start_campaign_execution` opens an ARQ Redis pool (`_get_redis_pool`), clears `campaign:status:{campaign_id}`, and enqueues `"process_campaign_task"` with `(campaign_id, business_id)`.
3. **Worker Orchestration**
   - The ARQ worker (`backend/app/worker.py:process_campaign_task`) invokes `_process_campaign` (`backend/app/services/campaign_executor.py`).
   - `_process_campaign` marks the campaign `ACTIVE` (`_finalize_campaign`), loads pending contact IDs (`_fetch_all_pending`), and fans out calls bounded by `asyncio.Semaphore(MAX_CONCURRENT=5)`.
   - Before each dial, `_call_with_semaphore` checks the Redis pause/cancel flag (`_check_control_flag`) and marks `CampaignContact.call_status = CALLING` (`_mark_calling`).
4. **Place Outbound Call**
   - `_call_single_contact` (`campaign_executor.py`) skips contacts without a phone number or with `ContactStatus.DO_NOT_CALL`, then calls `asyncio.to_thread(provider.make_call, ...)` on `TwilioProvider` (`backend/app/providers/telephony.py`).
   - *(Single calls bypass ARQ via `POST /call/start/{contact_id}` -> `backend/app/services/call_service.py:start_call`.)*
   - On `status == "initiated"`, `_call_single_contact` inserts an initial `CallLog(status="started", call_sid=...)` row, then `_wait_for_contact_resolution` subscribes to Redis Pub/Sub channel `campaign:resolution:{campaign_id}:{contact_id}` (300s timeout).
5. **TwiML & LiveKit SIP Room Naming**
   - Twilio requests `POST /call/twilio/twiml?campaign_id=...&contact_id=...` (`backend/app/api/call_routes.py:twilio_twiml`).
   - `validate_twilio_signature` and `generate_twiml` (`backend/app/services/twilio_webhook_service.py`) construct room name `call-{campaign_id}-{contact_id}` and return `<Dial timeout="120" time_limit="7200" record="record-from-answer-dual" recording_status_callback="{BASE_URL}/call/twilio/recording-callback"><Sip>sip:{room_name}@{LIVEKIT_SIP_DOMAIN}</Sip></Dial>`.
   - *(Web browser test tokens use `GET /livekit/token` in `backend/app/api/livekit_routes.py`, scoped to `biz-{business_id}-{room_name}`.)*
6. **Agent Entrypoint & Config Fetch**
   - LiveKit Cloud dispatches the room to `ai-agent/main.py:entrypoint`.
   - `entrypoint` connects to the room, extracts `campaign_id` and `contact_id` from remote participant metadata or by slicing UUIDs out of the `call-<campaign_id>-<contact_id>` room name, and calls `fetch_campaign` -> `GET {BACKEND_URL}/agent/internal/campaign/{campaign_id}?contact_id={contact_id}` (`X-Internal-Key` checked by `verify_internal_key` in `backend/app/api/agent_routes.py`).
   - `get_campaign_config_internal` merges `Campaign`, `Business`, `Agent` (when `campaign.agent_id` is set), and `Contact` (`name`, `phone_number`, `email`, `company`, `custom_fields`), rendering `{{variable}}` placeholders via `render_template` (`backend/app/utils/templating.py`).
7. **Live Conversation & Transcript Capture**
   - `ai-agent/main.py` resolves providers via `ai-agent/providers.py` (`get_stt_provider` -> Deepgram `nova-3`, `get_llm_provider` -> Google Gemini, `get_tts_provider` -> ElevenLabs `eleven_flash_v2_5` default), loads Silero VAD (`silero.VAD.load()`), starts `AgentSession`, and speaks `_build_greeting(...)` via `session.say`.
   - Committed user/agent messages are appended to `my_agent.transcript` via `@session.on("conversation_item_added")`.
8. **Call Log Save**
   - On `@ctx.room.on("participant_disconnected")`, `ai-agent/main.py:save_call_log` POSTs `{contact_id, campaign_id, status: "completed", transcript, duration}` to `POST /agent/internal/call_log` (`backend/app/api/agent_routes.py:create_call_log_internal`).
   - `create_call_log_internal` creates a `CallLog` row and enqueues `"extract_outcome_task"` into ARQ Redis.
9. **Twilio Status & Recording Callbacks**
   - Twilio POSTs `/call/twilio/status-callback` -> `handle_status_callback` (`twilio_webhook_service.py`) updates the `CallLog` row matching `call_sid` (`CallLogRepository.update_status_by_sid`), updates `CampaignContact.call_status` (`COMPLETED` or `FAILED`), and publishes to Redis Pub/Sub (`_notify_contact_resolution`).
   - Twilio POSTs `/call/twilio/recording-callback` -> `handle_recording_callback` stores `recording_url` on the `CallLog` matching `call_sid`. Recordings are proxied via `GET /call/logs/{log_id}/recording` (`call_service.py:fetch_call_recording_bytes`).
10. **Post-Call Outcome Extraction**
    - ARQ runs `extract_outcome_task` (`backend/app/worker.py`), loads any per-agent `Agent.prompt_template` / `Agent.outcome_schema`, calls `extract_call_outcome` (`backend/app/services/ai_service.py` -> `GeminiLLMProvider` in `backend/app/providers/llm.py`), normalizes `outcome` against `CALL_OUTCOMES`, and updates `CallLog` (`outcome`, `summary`, `follow_up`).

---

## 2. Data Model Summary (`backend/app/models/`)

| Table | Model File | Key Columns |
|---|---|---|
| `users` | `user.py` | `id` (UUID PK), `name`, `email` (unique, indexed), `password_hash` |
| `businesses` | `business.py` | `id` (UUID PK), `user_id` (unique FK -> `users.id`), `name`, `industry`, `default_language` |
| `agents` | `agent.py` | `id`, `business_id` (FK), `name`, `description`, `system_prompt`, `prompt_template`, `prompt_template_version`, `outcome_schema`, `language`, `voice_id`, `stability`, `similarity_boost`, timestamps |
| `campaigns` | `campaign.py` | `id`, `business_id` (FK), `agent_id` (nullable FK -> `agents.id`), `name`, `description`, `objective`, `language`, `status` (`CampaignStatus`), `ai_prompt`, `ai_voice`, `max_retries`, `scheduled_at`, timestamps |
| `contacts` | `contact.py` | `id`, `business_id` (FK), `name`, `phone_number`, `email`, `company`, `tags`, `notes`, `custom_fields` (JSONB), `status` (`ContactStatus`, includes `do_not_call`), `industry`, `lead_score`, `pipeline_stage`, `ai_insights` (JSONB), timestamps |
| `campaign_contacts` | `campaign_contact.py` | `id`, `campaign_id` (FK cascade), `contact_id` (FK cascade), `call_status` (`CampaignContactStatus`), `called_at`, `notes`, `created_at`; unique `(campaign_id, contact_id)` |
| `call_logs` | `call_log.py` | `id`, `contact_id` (FK), `campaign_id` (FK), `business_id` (FK), `status`, `transcript`, `duration`, `recording_url`, `outcome`, `summary`, `follow_up`, `call_sid` (indexed), timestamps |

---

## 3. Where Prompts Live

- **Agent persona prompt**: `Agent.system_prompt` (`backend/app/models/agent.py`), edited in Dashboard -> Agent Configuration (`frontend/app/dashboard/agents/agent-client.tsx`). Overrides `Campaign.ai_prompt` when `Campaign.agent_id` is set (`backend/app/api/agent_routes.py:187-196`).
- **Campaign prompt**: `Campaign.ai_prompt` (`backend/app/models/campaign.py`), configured in `frontend/components/campaign-builder/StepAIAgent.tsx`. `{{variable}}` placeholders are substituted server-side by `render_template` (`backend/app/utils/templating.py`).
- **Live phone style & greeting**: `PHONE_CALL_STYLE`, `_build_greeting()`, and the `"Respond only in {language_name}..."` suffix in `ai-agent/main.py`.
- **Outcome extraction prompt**: `_EXTRACTION_PROMPT` in `backend/app/services/ai_service.py`, optionally overridden/extended per agent via `Agent.prompt_template` and `Agent.outcome_schema`.
- **Sector starter packs**: `docs/sector-packs/TEMPLATE.md`, `healthcare.md`, `real-estate.md` (documentation templates only).

---

## 4. External Services & Configuration Env Vars (Names Only)

| Service / Purpose | Env Var Names | Where Read |
|---|---|---|
| **Neon / PostgreSQL** | `DATABASE_URL` (`DB_PASSWORD` for local Compose) | `backend/app/core/config.py`, `backend/alembic/env.py`, `docker-compose.yml` |
| **Upstash / Redis** | `REDIS_URL` | `backend/app/core/config.py`, `backend/app/worker.py`, `backend/app/core/rate_limit.py` |
| **Auth & Internal API** | `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `INTERNAL_API_KEY`, `ALLOW_PUBLIC_SIGNUP` | `backend/app/core/config.py`, `ai-agent/main.py` |
| **App URLs & CORS** | `BASE_URL`, `ALLOWED_ORIGINS`, `BACKEND_URL` (agent), `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_LIVEKIT_URL` | `backend/app/core/config.py`, `ai-agent/main.py`, `frontend/services/api.ts` |
| **LiveKit Cloud** | `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL`, `LIVEKIT_SIP_DOMAIN` | `backend/app/core/config.py`, `ai-agent/main.py` |
| **Twilio (Telephony)** | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` (optional `TELEPHONY_PROVIDER`, `TELNYX_API_KEY`, `TELNYX_PHONE_NUMBER`) | `backend/app/core/config.py`, `backend/app/providers/telephony.py`, `twilio_webhook_service.py` |
| **Google Gemini (LLM)** | `GEMINI_API_KEY`, `GOOGLE_API_KEY` (agent LiveKit plugin), `GEMINI_MODEL`, `LLM_PROVIDER` (optional `OPENAI_API_KEY`) | `backend/app/providers/llm.py`, `ai-agent/main.py`, `ai-agent/providers.py` |
| **Deepgram (STT)** | `DEEPGRAM_API_KEY`, `STT_PROVIDER` | `.env.example`, `ai-agent/providers.py` |
| **ElevenLabs (TTS)** | `ELEVEN_API_KEY`, `TTS_PROVIDER`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, `ELEVENLABS_STABILITY`, `ELEVENLABS_SIMILARITY_BOOST`, `ELEVENLABS_STYLE`, `ELEVENLABS_SPEED`, `ELEVENLABS_SPEAKER_BOOST` (optional `CARTESIA_API_KEY`) | `backend/app/core/config.py`, `ai-agent/main.py`, `ai-agent/providers.py` |
| **Agent Turn Timing** | `ENDPOINTING_MIN_DELAY`, `ENDPOINTING_MAX_DELAY` | `ai-agent/main.py` |
| **Observability** | `SENTRY_DSN`, `ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE`, `LOG_LEVEL`, `LOG_FORMAT` | `backend/app/core/config.py`, `backend/app/core/observability.py` |
