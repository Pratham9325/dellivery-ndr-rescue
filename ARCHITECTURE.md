# Architecture

## Request and recovery flow

```mermaid
flowchart TD
  T["TMS sandbox"] -->|Open NDR pages| I["Poller or evaluation start"]
  I --> D["Desk and per-conversation queue"]
  D --> A["Language, intent and policy"]
  A --> C["Customer web chat"]
  C -->|Reply or STOP| D
  A -->|Check PIN| K["Rate-limited TMS client"]
  A -->|Confirmed action| W["Persist pending write"]
  W --> K
  K -->|Stable idempotency key| T
  K -->|Acknowledgment or uncertainty| S[("Encrypted SQLite records")]
  D <--> S
  S --> O["Operations inbox"]
  O -->|Takeover or manual reply| D
  J["Reminder and retry scheduler"] --> D
```

## Boundaries

- `server.mjs` serves a fixed set of browser files, desk routes, customer chat and the two evaluation hooks. The process also runs the clock and an optional continuous poller.
- `core/desk.mjs` scopes every sandbox workspace to a keyed digest of its TMS credential. A browser demo uses a separate random workspace. Evaluation conversation IDs are high-entropy bearer capabilities. A separate random token in the URL fragment authorizes the customer chat. Treat the entire chat link as private.
- `core/intent.mjs` uses local intent rules plus a small character-trigram nearest-neighbour model for uncertain phrases. Its prototype utterances are hand-authored. This has predictable cost and makes errors reproducible. Novel slang, complex negation and mixed requests can need a human.
- `core/fields.mjs` handles IST dates and structured addresses. `core/language.mjs` contains response templates and per-brand policy. `core/agent.mjs` alone decides when the conversation may write.
- `core/tms.mjs` always calls the assigned sandbox host over HTTPS. The adapter accepts an injected transport in tests. `core/demo.mjs` keeps simulated operations local. A failed sandbox call never switches to the simulator.
- `public/app.js` renders the inbox, isolated customer chat, timeline and analytics. Each visible tab polls every four seconds. The server continues reminders when all tabs are closed.

## State and data

| Table | Purpose |
|---|---|
| conversations | Random conversation ID, unique scope and NDR, hashed contact, update time, next job, encrypted summary and encrypted conversation record. |
| limits | Per-tenant request timestamps for the last minute. Every retry reserves a slot. |
| suppressed | Tenant-scoped digest of the phone number, with AWB fallback when the number is missing. |

The record contains the current draft, pending confirmation, confirmed write in progress, result and ordered timeline. A transaction-sized SQLite upsert keeps the summary and conversation consistent. AES-256-GCM uses a fresh nonce per encrypted value and binds the conversation ID as additional data. The server keeps the TMS key inside the encrypted record for retries. A local key in the same data directory is convenient for development. Use a separate host secret and encrypted backups for deployment.

A conversation moves from Waiting to Active, Confirming and Resolved. A correction updates the draft and requires a fresh confirmation. Refusal leads to a confirmed return, abuse to polite closure. STOP immediately suppresses contact, including during takeover, permits a single acknowledgment and writes opt-out. A first unanswered interval sends one reminder. The second hands the case to the desk. Takeover pauses the agent. The operator can message directly or resume automation.

## Why a lost acknowledgment is safe

1. A single-process promise queue serializes work per conversation. Repeated feed entries resolve to the same scope and NDR row.
2. Before POST, the server saves the exact proposed payload and operation. The idempotency key is stable across retries and process restarts for each NDR and action.
3. A SQLite sliding window admits 30 calls per key in 60 seconds. Network errors, 408, 429 and 5xx use at most five attempts per cycle, exponential delay, jitter and Retry-After.
4. Only acknowledgment produces a success message. If delivery of the write is uncertain, the case goes to review. Up to five later recovery cycles reuse the same operation. Permanent validation failures stop automatic replay. The retry button can reissue a pending write.
5. The sandbox must honor Idempotency-Key. Before any manual override, compare the shipment timeline with the customer's last accepted proposal.

## Trade-offs and next steps

Run one always-on Node process with durable local storage. Multiple processes would need shared leases and a distributed scheduler. A 2,000-case sweep needs 40 full pages and competes with customer writes. Move to priority queues and webhook intake plus reconciliation at higher volume. For production add authenticated operators, scoped sessions, retention enforcement, edge abuse protection, carrier delivery receipts, independent monitoring and native-speaker evaluation. The pilot exposes only simulated or sandbox records. It cannot prove real-world delivery lift.
