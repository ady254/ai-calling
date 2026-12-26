# AGENTS.md

## What This Project Is
An outbound AI voice-calling platform for businesses (Meta-ads leads, EdTech, B2B, and B2C). Businesses upload contacts, configure an AI persona and campaign prompt, and launch automated outbound phone campaigns; a real-time voice agent conducts each conversation over PSTN/SIP and extracts structured post-call outcomes and summaries back into the CRM.

## Call Flow
`dashboard -> FastAPI -> ARQ worker (Redis/Upstash) -> Twilio call -> LiveKit SIP room -> ai-agent (Deepgram STT, Gemini LLM, ElevenLabs TTS) -> call log saved -> outcome extraction ARQ job (Gemini)`

## Folder Map
- `backend/app/main.py`: FastAPI entrypoint, lifespan startup recovery, CORS, Request-ID, and router registration.
- `backend/app/worker.py`: ARQ background worker (`process_campaign_task`, `extract_outcome_task`, `max_tries=3`).
- `backend/app/api/`: Route handlers (`auth`, `business`, `campaign`, `contact`, `call`, `livekit`, `agent` + `/agent/internal/*`).
- `backend/app/services/`: Business logic (`campaign_executor.py`, `ai_service.py`, `analytics_service.py`, `twilio_webhook_service.py`, `call_service.py`).
- `backend/app/providers/`: Injectable `TelephonyProvider` (Twilio/Telnyx/Mock) and `LLMProvider` (Gemini/OpenAI/Mock) abstractions.
- `backend/app/repositories/`: Async SQLAlchemy data-access layer (`BaseRepository`, `CampaignRepository`, `ContactRepository`, `CallLogRepository`, `AgentRepository`).
- `backend/app/models/` & `backend/app/schemas/`: SQLAlchemy ORM models and Pydantic request/response schemas.
- `backend/app/core/`: Config (`config.py`), JWT (`security.py`), SlowAPI Redis rate limits (`rate_limit.py`), Sentry + JSON logging (`observability.py`).
- `backend/app/dependencies/`: Auth (`get_current_user`), tenant resolution (`get_user_business`), DB session, and ownership checks (`ownership.py`).
- `backend/app/utils/`: Safe `{{var}}` prompt templating (`templating.py`) and bcrypt helpers (`security.py`).
- `backend/alembic/`: Async Alembic migrations (`0001` through `0006`, single head).
- `backend/tests/`: Pytest unit test suite (10 test modules).
- `ai-agent/`: LiveKit voice worker (`main.py`, `providers.py` for STT/LLM/TTS, `Dockerfile`).
- `frontend/`: Next.js (React 19, Tailwind) dashboard (`app/`, `components/`, `services/`, `hooks/`, `types/`, `utils/`).
- `terraform/aws/`: AWS EC2 security group, variables, outputs, provider (`ec2.tf` is gitignored).
- `docs/`: Runbooks (`CHEATSHEET.md`, `ONBOARDING.md`, `DEPLOYMENT.md`, `DEPLOY-ROADMAP-BEGINNER.md`), `sector-packs/`, `ARCHITECTURE.md`, `TODO.md`.
- `.github/workflows/ci.yml`: CI running backend `pytest`, `alembic heads == 1`, and frontend `tsc` + `next build`.

## Stack and Deployment
- **Backend & Worker**: FastAPI + Uvicorn, async SQLAlchemy + `asyncpg`, Alembic, ARQ worker (`arq app.worker.WorkerSettings`).
- **Database & Queue**: Managed Neon Postgres and Upstash Redis (`rediss://`) in production (`docker-compose.prod.yml` disables local `postgres`/`redis` containers defined in `docker-compose.yml`).
- **Media & Telephony**: Twilio outbound calls + TwiML SIP bridge into LiveKit Cloud; `ai-agent` uses Deepgram (`nova-3`), Gemini (`gemini-2.5-flash`), ElevenLabs (`eleven_flash_v2_5` default), and Silero VAD.
- **Hosting**: Docker Compose (`backend`, `worker`, `ai-agent`, `caddy`) on AWS EC2 behind Caddy TLS (`v3api.innvox.in`); Next.js frontend on Vercel. Note: `terraform/aws/` provisions AWS EC2 (`ec2.tf` is untracked; `docs/DEPLOYMENT.md` still references an older GCP/Cloud Run plan).

## Commands
- **Run backend tests**: `cd backend && pytest` (install dev deps with `pip install -r backend/requirements-dev.txt`).
- **Check single Alembic head**: `cd backend && alembic heads`
- **Frontend typecheck & build**: `cd frontend && pnpm exec tsc --noEmit && pnpm run build`
- **Run stack (prod on EC2)**: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`
- **Run stack (local dev)**: `docker compose up -d --build`
- **View AI agent logs**: `docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f ai-agent` (local: `docker compose logs -f ai-agent`)
- **Provision client user** (public signup is disabled by default): `cd backend && python scripts/create_user.py --name "Client" --email ops@client.com`

## Rules to Always Follow
1. **Tenant isolation**: Every query on tenant data must filter by `business_id` (or use `dependencies/ownership.py`).
2. **Migrations only**: Schema changes only through Alembic migrations in `backend/alembic/versions/` with a single head.
3. **No PII in logs**: Never log full phone numbers or transcripts; use `_mask_phone` (`backend/app/providers/telephony.py`) and preserve `observability.py` PII scrubbing.
4. **Vertical-agnostic shared code**: No sector-specific wording (hospital, appointment, doctor) in shared code or UI; sector content belongs in campaign/agent config or `docs/sector-packs/`.
5. **Truthful analytics**: Never show dashboard analytics that are not computed from actual calls. No placeholder, formula-faked, or hardcoded mock data in live views.
6. **Protect live-call latency**: Do not add slow/blocking calls to the per-turn voice path in `ai-agent/main.py`.
7. **Small, verified edits**: Keep changes small; do not refactor unrelated files; run tests (`pytest`, `tsc --noEmit`) before saying done.
8. **India compliance**: Calling hours 9AM-9PM IST, consent and DND respected, and call greeting must disclose it is an AI.
9. **Secrets hygiene**: Never open, read, print, or commit `.env`, `.env.*`, `*.tfstate*`, `terraform/aws/ec2.tf`, or `venv/`. Read only `*.example` files for env var names.

## Current Status
- **Done**: Provider abstractions (`backend/app/providers/`, `ai-agent/providers.py`), Twilio webhook & analytics service extraction, repository layer, Sentry + JSON logging with PII scrubbing, signup gate, CI workflow, agent prompt template/schema migrations (`0005`–`0006`), persistent project memory (`AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/TODO.md`), full mock-data & fake-AI cleanup (`0007_drop_contact_ai_insights`), removed standalone `/dashboard/call-logs` and rebuilt Campaigns + Campaign Details UI with integrated call logs, filters, CSV export, and slide-over recording/transcript panel backed by tenant-scoped `CampaignCallsService` (`GET /call/campaign/{id}/calls`) and aggregated campaign list stats, `ai-agent` latency/naturalness improvements (VAD prewarm, shared HTTP session, `FallbackAdapter` LLM fallback, per-turn `metrics_collected` latency logging, Devanagari gender-matched AI-disclosure greeting & localized Hindi style, `participant_disconnected` ordering, `campaign` `UnboundLocalError` fix), industry-aware `PromptAssembler` + `template_registry` (`GET /agent/templates`, `POST /agent/prompt/assemble`, rate-limited `POST /agent/prompt/generate`) and embedded `PromptBuilderPanel` inside Agent Configuration (plus `hi`/`ar` language options).
- **In progress**: Pre-pilot stabilization (see `@docs/TODO.md`).
- **Next**: LLM fallback + filler line, truthful call-detail/dashboard pages, single `CallLog` row per call, India compliance controls (9AM-9PM IST, DND/consent), hot-lead notifications, per-campaign extraction fields, and 30-50 lead pilot.

## Update Rule
At the end of every task, update the **Current Status** section above and `docs/TODO.md` to reflect completed, in-progress, and newly discovered items.

## Detailed Documentation
- @docs/ARCHITECTURE.md
- @docs/TODO.md
