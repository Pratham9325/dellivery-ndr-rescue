# Dellivery NDR Rescue

Rescue Desk helps an operator resolve failed cash-on-delivery attempts in a WhatsApp-style web chat. The local application includes a customer view, operations inbox, transport-system adapter, reminder scheduler, analytics and an offline conversation evaluator.

**Runtime** · Node.js 22.13.1 or 24 LTS. No npm packages, cloud AI key, database server or paid messaging account are required to try the demo.

## Start on Windows

1. Extract the entire ZIP. Open the folder containing `server.mjs`.
2. Double-click **START_WINDOWS.bat**. It checks Node, copies the example environment file if missing and starts the server. Keep the command window open.
3. Open [http://127.0.0.1:3000](http://127.0.0.1:3000) if the browser does not open automatically. Stop with Ctrl+C.

If necessary, install [Node.js](https://nodejs.org/) first. A Node warning about experimental SQLite is expected on some versions. Change PORT in .env if another program uses 3000.

### Start from a terminal

```powershell
# Windows PowerShell, inside the extracted project
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm start
```

```sh
# macOS or Linux
test -f .env || cp .env.example .env
npm start
```

**Test logins** · No login for the demo. Each browser profile receives a separate demo workspace with 24 fictional cases. A second browser profile starts fresh. The sandbox workspace requires your own test tenant key. Use only sandbox data. The web chat does not send messages to real phone numbers.

## Try the demo

- Open Aarav Mehta's case. Check the proposed slot and click **Yes, confirm**. Look for the new outcome and simulated TMS receipt in the timeline.
- Choose **New case**, select **Address issue**, and send `Flat 9, Lake Road, near City Park, pin 40002`. Correct it to `400021`, review the address and reply `Yes`. The demo simulates PIN coverage. A connected sandbox calls the actual serviceability endpoint.
- Try `परसों शाम को आइए`, `kal subah bhejo` or `நாளை காலை வாருங்கள்`. The date must be today through three days ahead in IST, excluding Sunday. If the day is unavailable, choose an offered date.
- Choose **Open customer chat** for a second tab. Click **Take over** in the desk, send a customer message in the other tab and reply as the operator. **Resume AI** returns control. Verify **STOP** on a fresh case.
- Check **Analytics** for the recovery breakdown and estimated messaging spend. Set REMINDER_MINUTES to 0.1 and restart to try a six-second reminder interval on a new case. Restore it to 30 afterwards.

## Sandbox and evaluation

[Sandbox docs](https://d2fx6o52qv8n2b.cloudfront.net/) describe how to create a tenant using `POST /v1/sandbox/tenants` with a JSON name. Open **Demo workspace** to enter a tenant key and either an AWB or an open NDR page. Reconnect with that key after a page reload. The browser never saves it to local storage. The desk for the same key also contains conversations created by the evaluation API.

For continuous ingestion, set TMS_API_KEY in your private .env and restart. Polling defaults to ten minutes after each completed sweep. Keep this key separate from evaluator keys. Each tenant has a distinct AWB prefix. The sample file's AWBs cannot be used to test another tenant.

### Required HTTP contract

Set `ENABLE_EVAL=true` before starting. The example environment and Docker image enable this for the pilot. Without this flag the routes return 404. Send JSON with Content-Type application/json. Never paste a real key into tracked files or screenshots.

| Method and path | Request body | Successful response |
|---|---|---|
| POST /api/eval/conversations | `{"awb":"<sandbox AWB>","tms_api_key":"<tenant key>"}` | `{"conversation_id":"<id>","messages":[{"text":"..."}]}` |
| POST /api/eval/conversations/{id}/messages | `{"text":"Yes, confirm"}` | `{"messages":[{"text":"..."}]}` |
| GET /api/health | None | `{"ok":true,"eval":true}` when enabled |

Messages are returned after any required write attempt. An empty array means no reply, for example after STOP. Treat IDs and customer links as bearer capabilities. The application never substitutes demo data for a failed sandbox request.

### Tests and evidence

| Command | What it does |
|---|---|
| `npm test` | Runs 29 offline tests including both hooks, duplicate confirmations, lost responses, retry after restart, PIN validation, rate limiting, language changes, transfer and opt-out. |
| `npm run pilot` | Locates the official [v1.1 ZIP](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) in this folder, its parent or Downloads. Otherwise downloads it. Checks its content digest and extracts the two datasets into ignored pilot/. |
| `npm run evaluate` | Loads the pilot if needed and replays 300 conversations with a simulated TMS. |
| `npm run check:events` | Ingests 2,000 events twice in a temporary in-memory database and checks for one opener per NDR. |
| `npm run check:api` | Replays all 300 samples via the local HTTP endpoints. The transport stub drops every first write response to test deduplication. [Replay results](docs/api-replay.json) |
| `npm run smoke` | With the app running, creates a new sandbox tenant and fresh test NDR, confirms one evening slot through both eval hooks and reads the shipment back. Optional SMOKE_TMS_KEY supplies an existing test tenant. This command changes only a newly created sandbox shipment. |

For an offline evaluation with a renamed ZIP, run `npm run pilot -- "C:\path\to\pilot.zip"` first. An already extracted conversation file works with `npm run evaluate -- "C:\path\to\sample_conversations.jsonl"`.

**Local results** · 29 tests passed on Node 22.13.1 and 24.24.0. The double import produced 2,000 unique cases. [Sample replay](docs/evaluation.json) matched 300 of 300 labeled cases after the parser was adjusted using the examples. It checks the final action, structured fields, PIN rejection, confirmations, language state, reminders and suppression. The clock is fixed to Monday 21 December 2026 to keep both relative dates eligible. Separate tests cover Sunday and IST rollover. This is a development-set result. It does not predict hidden-case accuracy, language fluency or actual rescue rates.

**Live verification pending** · On 26 December 2026 the sandbox documentation loaded, but tenant creation repeatedly returned HTTP 500. The smoke test passed its local health check and stopped at tenant creation. The API integration has been tested against an injected mock. Verify read-back from a real tenant before submitting a link.

## Feature status and safety

| Area | Status |
|---|---|
| Discovery and scoping | [Discovery note](docs/discovery.md) covers the existing workflow, operations goals and risk controls. |
| Agent | Five NDR reasons, four language modes, structured confirmation, address and landmark collection, prepaid, return and rescheduling. |
| TMS | Pagination, per-key throttling, backoff, serviceability, durable pending writes and stable idempotency keys. Live verification pending. |
| Ops | Search, status, reason and language filters, separate customer view, human takeover, timeline and recovery analytics. |
| Safety | Local inference, no third-party prompts, no customer text or keys in application logs, encrypted records, one STOP acknowledgment and ongoing suppression. Operator messages are screened for common unsafe phrases. |
| Brand settings | Edit the policy map in core/language.mjs for tone, permitted languages and actions. |
| Out of scope | Production WhatsApp integration, voice calls, money movement and final courier delivery tracking. |

Contacted counts cases with an outbound message. Resolved counts acknowledged business outcomes including returns. Rescued divides acknowledged address, prepaid and slot actions by all cases. Median resolution uses elapsed time from intake to acknowledgment. Cost per rescue uses outbound messages times a configurable assumed rate of ₹0.25 divided by recovery actions. No delivery or financial savings are inferred.

## Optional deployment

Use one always-on Node process with HTTPS and a persistent writable disk. Static-only hosting cannot run the evaluation endpoints. Set HOST to 0.0.0.0, ENABLE_EVAL to true, DATA_DIR to the mounted disk directory and DATA_KEY to a private, stable 64-character random hex secret. Set the host's assigned PORT and start with `npm start`. Generate a key locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep it in host secrets. Losing it makes stored records unreadable.

```sh
docker build -t ndr-rescue .
docker run --rm -p 127.0.0.1:3000:3000 -v rescue-data:/data ndr-rescue
```

The Docker recipe is provided for portability. Validate it on the chosen host. Before submission, check a fresh private browser window, /api/health, both evaluation hooks and persistence across restarts. The host must remain available through 31 January. No public repository or deployment is included in this local bundle.

## AI usage log

OpenAI Codex assisted with requirements analysis, application and test implementation, debugging, documentation and the walkthrough. The runtime uses a local example-based intent model plus explicit rules and templates. No hosted LLM receives customer data. The pilot examples were inspected during development, including to fix Hinglish address parsing. Review changes and disclose assistance according to the competition rules.

See [verification report](docs/QA.md), [architecture](ARCHITECTURE.md), [walkthrough](docs/walkthrough.md) and [Lucide icon license](docs/LUCIDE-LICENSE.txt).
