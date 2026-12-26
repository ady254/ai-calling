# Sentry Production Monitoring Guide (Beginner-Friendly)

Good news: **Sentry is already coded and wired into this project** (both the **FastAPI backend** and the **ARQ background worker**) in `backend/app/core/observability.py`.

It is **off by default** until you add your `SENTRY_DSN` to your production `.env`. You do **not** need to write any new code to turn it on.

---

## Step 1 — Create a Free Sentry Account & Project (3 minutes)

1. Go to [https://sentry.io](https://sentry.io) and sign up (the free Developer plan gives 5,000 errors/month — plenty for pilot & early production).
2. Click **Create Project**:
   - **Platform:** Select **FastAPI** (under Python).
   - **Alert frequency:** Choose *"Alert me on every new issue"* (so you get emailed/Slacked immediately when something breaks).
   - **Project name:** `v3-ai-calling-backend`
3. After creating the project, Sentry will show you a **DSN** URL that looks like:
   ```text
   https://a1b2c3d4e5f6@o123456.ingest.us.sentry.io/7654321
   ```
   Copy this URL. *(You can always find it later under **Settings → Projects → your project → Client Keys (DSN)**.)*

---

## Step 2 — Add Sentry to Your EC2 Production `.env`

1. SSH into your AWS EC2 server and open your project `.env`:
   ```bash
   ssh -i "your-key.pem" ubuntu@<YOUR_EC2_IP>
   cd ~/ai-calling
   nano .env
   ```
2. Add (or update) these 4 lines in `.env`:
   ```env
   SENTRY_DSN=https://your-actual-dsn-here@o123456.ingest.us.sentry.io/7654321
   ENVIRONMENT=production
   SENTRY_TRACES_SAMPLE_RATE=0.1
   LOG_FORMAT=json
   ```
   - `SENTRY_DSN`: Turns Sentry on for both `backend` and `worker`. (Leave it empty on your laptop so local testing never spams Sentry.)
   - `ENVIRONMENT=production`: Tags all errors as `production` in Sentry.
   - `SENTRY_TRACES_SAMPLE_RATE=0.1`: Tracks performance on 10% of requests (keeps you inside the free tier).
   - `LOG_FORMAT=json`: Emits structured JSON logs with `request_id` on EC2.

3. Save and exit `nano` (`Ctrl + O`, `Enter`, `Ctrl + X`).

4. Restart the backend and worker containers so they pick up the new `.env`:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d backend worker
   ```

5. Confirm Sentry initialized (you should **not** see `"SENTRY_DSN not set — error tracking disabled"` anymore):
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail 25 backend
   
   
   ```

---

## Step 3 — Send a Test Error to Verify It Works

Run this one-liner on EC2 to fire a harmless test event into Sentry:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend python -c "
from app.core.observability import init_sentry
import sentry_sdk
init_sentry()
sentry_sdk.capture_message('V3 Production Sentry Test - working!')
sentry_sdk.flush(timeout=5)
print('Sent!')
"
```

Open **Sentry → Issues** in your browser. Within 5–10 seconds you should see:
`V3 Production Sentry Test - working!`

Click it and click **Resolve** so your inbox stays clean.

---

## Step 4 — How to Use Sentry When Something Breaks in Production

### 1. Check **Issues** (Your Main Inbox)
- Go to **Issues** in the left sidebar.
- Filter by `is:unresolved` and `environment:production`.
- Sentry automatically **groups** identical crashes together (e.g., if 50 users hit the same bug, you see **1 Issue** with `Events: 50`).

### 2. Read an Issue (What to Look At)
Click any issue to see:
- **Error title & message** (top): e.g. `KeyError: 'contact_id'` or `HTTPException` or `asyncpg.OperationalError`.
- **Stack trace** (middle): Shows the exact file and line number in `backend/app/...` that crashed. Focus on the frames inside `app/` (your code), not library internals.
- **Request details**: The exact HTTP method & URL that failed (e.g. `POST /call/campaign/{id}/start`).
- **Breadcrumbs**: The sequence of logs/DB queries that happened right before the crash.

### 3. Match a User Bug Report Using `X-Request-ID`
Every API response from FastAPI includes an `X-Request-ID` header (e.g. `a9f3c210e4b1`), and every log line emitted during that request includes `"request_id": "a9f3c210e4b1"`.
- If a client reports an error, you can grep that ID in EC2 logs:
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.prod.yml logs backend | grep a9f3c210e4b1
  ```

### 4. Set Up Alerts (So You Don't Have to Check Manually)
1. In Sentry, go to **Alerts → Create Alert**.
2. Choose **Issues** → **Set Conditions**:
   - **When:** *A new issue is created*
   - **If:** *The event's `environment` equals `production`*
   - **Then:** *Send a notification to Email* (or Slack / WhatsApp webhook if you connect one later).
3. Save the rule.

### 5. Workflow After Fixing a Bug
1. Read the stack trace in Sentry → fix the bug in code → push & deploy to EC2.
2. In Sentry, click **Resolve** on the issue.
3. If the same bug ever happens again in production, Sentry will automatically **re-open** the issue and alert you (regression detection).

---

## Privacy & What Is Protected Automatically

`backend/app/core/observability.py` automatically scrubs sensitive fields **before** any event is sent to Sentry:
- Redacted keys include: `phone`, `email`, `transcript`, `summary`, `follow_up`, `prompt`, `password`, `token`, `secret`, `api_key`, `customer_name`, `contact_name`, `notes`.
- `send_default_pii` is set to `False`, so Sentry does not attach caller IPs, cookies, or auth headers.

---

## What Sentry Covers Right Now vs. Later

| Service | Covered by Sentry today? | Notes |
|---|---|---|
| **FastAPI `backend`** | Yes | Auto-captures unhandled 500s & exceptions |
| **ARQ `worker`** | Yes | Auto-captures failed campaign & outcome-extraction jobs |
| **`ai-agent` (LiveKit)** | Yes | Auto-captures `logger.error` & unhandled call/worker exceptions (tagged `service:ai-agent`) |
| **Next.js `frontend` (Vercel)** | Not yet | View runtime logs in Vercel Dashboard → Logs |
