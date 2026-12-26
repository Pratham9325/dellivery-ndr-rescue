# Rescue Desk verification | 26 December 2026

## Local checks

| Check | Observed result |
|---|---|
| Node.js 22.13.1 and 24.24.0 | 29 tests passed on each runtime, including both eval endpoints, the scheduler, the operator and customer views, and process restart recovery |
| Original pilot sample replay | 300 of 300 matched at a fixed Monday in IST with a simulated TMS |
| HTTP replay | 814 loopback requests, 300 conversations, 224 expected writes, 224 deliberately dropped first responses, 448 POST attempts and 224 unique simulated updates |
| Bulk feed | 2,000 unique conversations after processing all records twice, one opener per conversation |
| Browser | Verified analytics, combined reason and language filters, new case, a corrected evening proposal and Tamil payment confirmation. Demo payment status, metrics and timeline updated. |
| Privacy | No raw API key or test name in persisted test rows. Invalid workspace and chat tokens were rejected. The local agent makes no remote LLM requests. |

The original 18 automated checks passed before fixes. Eleven new cases cover first-person English time phrases, ambiguous days, withdrawal of a refusal, mixed-language date corrections, safety false positives, payment and return consent, duplicate retry handling, desk-to-chat interaction, input validation and failed authorization. Quick replies now follow the selected language.

## Limits

The organizer's documentation loaded. POST /v1/sandbox/tenants returned HTTP 500 again, so remote read-back is unverified. The local tests simulate TMS responses, including PIN serviceability. The 300 examples are a development set. Hidden tests, production WhatsApp and actual deliveries were outside this check.

The Windows launcher was reviewed as text. Node ran on Linux. The Windows shell, Docker runtime, public hosting and uptime were not tested. The optional outbound voice-call feature is absent.

## Repeat the checks

Run these commands from the project folder with Node.js installed. Use the original v1.1 ZIP for the dataset checks. The pilot loader also looks in Downloads or can fetch a copy.

```sh
npm test
npm run evaluate
npm run check:events
npm run check:api
```

For a live verification, keep the local app running with ENABLE_EVAL=true and run `npm run smoke` from a second terminal. This creates a test shipment and requests a single re-attempt on the organizer's sandbox.
