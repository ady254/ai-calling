# Project TODO & Known Issues

## Done (Already in Repo)
- Provider abstractions implemented in `backend/app/providers/` (`TelephonyProvider`, `LLMProvider`) and `ai-agent/providers.py` (`STTProvider`, `LLMProvider`, `TTSProvider`).
- Monolithic `call_routes.py` split into `twilio_webhook_service.py`, `analytics_service.py`, `call_service.py`, and `repositories/`.
- Multi-tenant ownership dependencies (`backend/app/dependencies/ownership.py`) and signup gate (`ALLOW_PUBLIC_SIGNUP=false` default).
- Structured JSON logging + Sentry PII scrubbing (`backend/app/core/observability.py`).
- GitHub Actions CI (`backend` pytest, single `alembic heads` check, `frontend` tsc + build).
- Per-agent `prompt_template`, `prompt_template_version`, and `outcome_schema` columns + migrations (`0005`, `0006`).
- Persistent project memory (`AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/TODO.md`).
- Removed all frontend mock data files (`frontend/utils/mock*.ts`), dead mock pages (`analytics`, `workflows`), standalone `/dashboard/call-logs` & `/dashboard/calls`, AI sentiment fields/columns, "View Sample Intelligence", `contacts.ai_insights` DB column (`0007_drop_contact_ai_insights`), and hardcoded mock AI sections.
- Rebuilt Campaigns list and Campaign Details UI with integrated call logs table, filters, CSV export, and right-hand call detail panel (real audio player, outcome/summary, transcript, Copy/Download), backed by tenant-scoped `CampaignCallsService` (`GET /call/campaign/{campaign_id}/calls`) and aggregated call stats in `CampaignRepository.list_by_business`.
- Built industry-aware `PromptAssembler` + `template_registry` (`backend/app/services/prompt_assembler.py`, `backend/app/services/template_registry.py`) with `GET /agent/templates`, zero-cost `POST /agent/prompt/assemble`, rate-limited `POST /agent/prompt/generate`, and embedded `PromptBuilderPanel` inside Agent Configuration (plus Hindi/Arabic options).

---

## Known Issues Audit (Verified Against Current Code)

1. **ARQ `job_timeout` & `max_tries=3` re-run risk — `still present`**
   - `backend/app/worker.py:120-125` (`WorkerSettings`) does not set `job_timeout` (defaults to ARQ's 300s), so campaigns running >5 minutes can be killed mid-run, and `max_tries = 3` applies globally to `process_campaign_task` (risking retries / re-dialing if `CALLING` contacts are reset).

2. **Two `CallLog` rows created per call — `still present`**
   - Row 1 is created at dial time with `call_sid` and `status="started"` (`backend/app/services/campaign_executor.py:363-371` and `backend/app/services/call_service.py:50-58`).
   - Row 2 is created at hangup by `ai-agent/main.py:80-115` -> `POST /agent/internal/call_log` (`backend/app/api/agent_routes.py:270-280`) with `transcript`/`duration` and no `call_sid`. Twilio status/recording callbacks only update Row 1 (`twilio_webhook_service.py:131,185`).

3. **Outcome results never update `Contact` CRM/DNC state — `still present`**
   - `extract_outcome_task` (`backend/app/worker.py:72-117`) and `_extract_and_store_outcome` (`backend/app/api/agent_routes.py:214-249`) only update `CallLog`. They never update `Contact.pipeline_stage`, `Contact.lead_score`, `Contact.ai_insights`, or set `Contact.status = ContactStatus.DO_NOT_CALL` when `outcome == "do_not_call"`.

4. **`extract_call_outcome` swallows errors and uses `str.format` on braced templates — `still present`**
   - `backend/app/services/ai_service.py:76-78` calls `template.format(transcript=transcript)` after appending `outcome_schema`; any `{` / `}` in a custom `prompt_template` or JSON `outcome_schema` raises `KeyError`/`ValueError`.
   - `backend/app/services/ai_service.py:98-100` catches `Exception` and returns `None`, so `extract_outcome_task` (`backend/app/worker.py:104-117`) never raises and ARQ never retries failed extractions.

5. **Double-start race on Start Campaign — `still present`**
   - `backend/app/api/call_routes.py:58-70` checks `campaign.status in [CampaignStatus.ACTIVE]` and calls `start_campaign_execution` (`backend/app/services/campaign_executor.py:118-138`), which enqueues the ARQ job without an atomic DB status update or Redis `SET NX` lock (`CampaignStatus.ACTIVE` is only set later inside the worker at `campaign_executor.py:288`).

6. **Empty-token Twilio bypass, 7200s dial limit, missing caps/hours/consent — `still present`**
   - `validate_twilio_signature` (`backend/app/services/twilio_webhook_service.py:26-28`) returns `True` if `TWILIO_AUTH_TOKEN` is empty.
   - `generate_twiml` (`twilio_webhook_service.py:74`) sets `time_limit=7200` (2 hours).
   - No per-business spending/minute cap, no calling-hours check (e.g. 9AM-9PM IST), and no consent timestamp/source columns or NDNC/DND scrub integration (note: `ContactStatus.DO_NOT_CALL` does exist in `backend/app/models/contact.py:19` and is checked before dialing in `campaign_executor.py:346` and `call_service.py:34`).

7. **`_wait_for_contact_resolution` Pub/Sub race and timeout false-failure — `still present`**
   - `backend/app/services/campaign_executor.py:432-444` checks the DB *before* subscribing to Redis Pub/Sub `campaign:resolution:{campaign_id}:{contact_id}`; a resolution event arriving between lines 433 and 444 is missed.
   - Lines `453-476` mark any non-terminal contact `FAILED` after `timeout_seconds=300`, even if a live call >5 minutes is still in progress.

8. **`recover_orphaned_contacts` resets all `CALLING` contacts on every API start — `still present`**
   - `backend/app/main.py:61` runs `recover_orphaned_contacts()` (`backend/app/services/campaign_executor.py:96-115`), resetting every `CALLING` row across all campaigns to `PENDING` with no age threshold or active-worker check.

9. **Campaign API schema & executor gaps — `still present`**
   - `CampaignUpdate` (`backend/app/schemas/campaign_schema.py:30`) allows setting `status` directly via `PUT /campaign/{id}`.
   - `CampaignRepository.create` (`campaign_repository.py:92-96`) and `add_contacts` (`campaign_repository.py:142-157`) do not verify that `contact_ids` belong to the caller's `business_id`.
   - `campaign.agent_id` is missing from `CampaignCreate`, `CampaignUpdate`, `CampaignOut` (`campaign_schema.py`), and `CampaignRepository.create`, so `agent_id` sent by `CampaignWizard.tsx:105` is silently dropped.
   - `Campaign.max_retries` and `Campaign.scheduled_at` are never read by `campaign_executor.py`.

10. **CSV import BOM, phone normalization, and dedupe — `still present`**
    - `backend/app/api/contact_routes.py:247` decodes with `"utf-8"` instead of `"utf-8-sig"`, so Excel BOM prefixes `\ufeff` onto the first column header and breaks `row.get("name")`.
    - No E.164 phone normalization (default region `IN`) and no per-business deduplication before inserting rows.

11. **`ai-agent` reliability, greeting, and latency gaps — `resolved`**
    - Fixed `campaign` `UnboundLocalError`, updated `_build_greeting` to use `company_name` + AI disclosure + Devanagari gender-matched Hindi (`DEFAULT_VOICE_GENDER` / `voice_gender`), localized `_build_phone_call_style`, moved `participant_disconnected` before `session.say`, added `FallbackAdapter` support in `GoogleLLMProvider.build_llm` (`GEMINI_FALLBACK_MODEL` / `OPENAI_API_KEY`), prewarmed `silero.VAD.load()` in `prewarm_fnc`, reused a shared `aiohttp.ClientSession`, tuned default endpointing (`0.35–0.8s`), lowered default `ELEVENLABS_STABILITY` (`0.42`) / `ELEVENLABS_SIMILARITY_BOOST` (`0.78`) / `ELEVENLABS_SPEAKER_BOOST` (`false`), and added non-blocking `metrics_collected` latency logging.

12. **Frontend call-detail (and dashboard/analytics) mock data — `resolved`**
    - All `frontend/utils/mock*.ts` files, dead mock pages (`analytics`, `workflows`), fake overview KPIs/charts/insights, fake campaign details chart/funnel/pipeline (`$4,000`)/insights, and fake call-detail AI sections have been removed. Overview, Campaign Details, and Call Details now render only real backend data with explicit empty/error states.

13. **Security hygiene (`git ls-files`) — `still present (partial)`**
    - `terraform.tfstate` (1 file, repo root) IS tracked in git.
    - `ai-agent/venv/` (5,580 files) IS tracked in git.
    - `.env*`: only the 5 `*.example` files are tracked (`.env.docker.example`, `.env.example`, `ai-agent/.env.example`, `backend/.env.example`, `frontend/.env.example`); live `.env*` files are untracked/gitignored.
    - Additional findings: `terraform/aws/ec2.tf` (gitignored) contains hardcoded credentials in `user_data`; `backend/run_benchmarks.py:8` contains a hardcoded JWT token in git.

### Additional Code Bugs Discovered During Audit
- `backend/app/repositories/campaign_repository.py:135`: `renew()` sets `twilio_call_sid=None` on `CampaignContact`, which does not have a `twilio_call_sid` column (`backend/app/models/campaign_contact.py`), so `POST /campaign/{id}/renew` will fail at runtime.
- `backend/app/services/analytics_service.py:156,164`: hardcodes `est_pipeline = appointments * 4000` (`$` currency) and hospital/appointment labels (`Appointments Booked`, `Appointment booked`).
- Unmasked phone numbers logged in `campaign_executor.py:377,392,397`, `call_service.py:37`, and `twilio_webhook_service.py:111` instead of using `_mask_phone`.
- Dead code: `_extract_and_store_outcome` in `backend/app/api/agent_routes.py:214-249` and `backend/app/services/voice_service.py` (uses a module-level `_client` singleton and hardcoded `VOICE_ID`).

---

## In Progress
- Pre-pilot stabilization and MVP priority execution (no active implementation branch changes yet).

---

## Next (MVP Priorities)
1. **LLM fallback and filler line** — Wrap `ai-agent/providers.py` LLM with 429/503 fallback/retry, prewarm Silero VAD, fix `campaign` `UnboundLocalError`, register `participant_disconnected` before `session.say`, add AI-disclosure + `company_name` greeting, and add per-turn latency logging.
2. **One `CallLog` row per call** — Update existing dial-time `CallLog` (or correlate by `call_sid`/metadata) instead of inserting a duplicate row from `/agent/internal/call_log`; fix `_wait_for_contact_resolution` subscription ordering and ARQ `job_timeout`/`max_tries` split.
3. **Truthful call-detail & dashboard UI** — Strip `mockCallDetail`, `mockDashboardData`, `mockCampaignDetail`, and hardcoded `$1,500`/`$4,000`/hospital copy; render only fields computed from real calls with explicit empty states.
4. **India compliance & campaign safety** — Enforce 9AM-9PM IST calling windows, Redis `SET NX` double-start lock, consent/DND tracking + auto-setting `DO_NOT_CALL` from outcomes, `validate_twilio_signature` fail-closed in prod, lower `time_limit`, and CSV `utf-8-sig` + E.164 (`IN`) normalization + dedupe.
5. **Human notification for good leads** — Send instant webhook/WhatsApp/email alert when `outcome` indicates a qualified/interested/callback lead, and sync `Contact.pipeline_stage` / `lead_score`.
6. **Per-campaign "what should the AI find out" fields** — Wire `Campaign.agent_id` end-to-end (`CampaignCreate`/`CampaignOut`) and support structured per-campaign extraction fields without `str.format` brace crashes.
7. **Pilot with 30-50 real leads** — Scrubbed, consented test batch with live monitoring, per-turn latency review, and outcome accuracy verification before scaling.
