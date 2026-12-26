# Walkthrough practice

## Five-minute demo

1. Start with the failure mix. Explain why unreachable customers and incomplete addresses were prioritized. Together they represent 1,219 of 2,000 NDRs.
2. Open a new English case. Pick a permitted date, request a morning slot, change to evening and only then confirm. Point out the single write receipt and the revised proposal in the timeline.
3. Open a Hinglish address case. Send “Flat 9, River Lane, near City Park, pin 40002”. Supply “400021” and review the structured fields before accepting.
4. Open a Tamil COD case. Try “ஆன்லைனில் செலுத்தலாமா?” and “ஆம், சரி”. The TMS owns the payment link. Show the handling of a discount request in another case.
5. Open the customer view in a second tab. Take over, send a manual reply, then send STOP from the customer side. Explain the single acknowledgment and contact suppression.
6. Run the offline tests. Show the lost-response assertion in tests/integration.test.mjs, including two transport attempts with identical keys and a single simulated booking. Describe the separate live smoke test and any remaining verification gaps.

## If Ritu reports a wrong reschedule

“I’m sorry the courier received the wrong slot. I’ll put the case under manual review and check whether dispatch can still pause that run. I’ll compare the customer’s exact confirmation, the IST date calculation, the payload and the TMS timeline before requesting any correction. If other shipments share the same fault, I’ll pause that path and have the desk review them. I’ll come back to you with the affected count, the immediate fix and a regression test.”

A duplicated write and a misinterpreted date are different incidents. Idempotency handles the former. Correct interpretation needs explicit date and slot confirmation, handling of corrections and a final date check. Never promise that an already dispatched courier can be recalled.

## Decisions to be ready to explain

- Polling catches events even when webhook delivery fails. A full 2,000-event sweep takes at least 40 pages under a 30-per-minute limit. A later version should prioritize customer writes.
- A small local classifier and structured parsing limit privacy exposure and cost. They need more evaluation on unseen and mixed-language conversations.
- An acknowledgment is a recovery action. Actual rescue requires the carrier's final delivery status and a comparable control group.
- The pilot uses an always-on single process. Multiple replicas need database-backed job ownership and serialization across workers.

## Week one

Start with a small brand cohort. Review the daily unanswered and takeover queue, outreach within 30 minutes, first-reply rate, unserviceable PINs, duplicate attempts, opt-outs, language-specific correction rates, p50 and p90 resolution times and cost per action. Compare mature RTO and next-attempt results against a matched holdout. Investigate incorrect bookings and post-STOP contact immediately.

## Three-line description for review

Rescue Desk helps customers resolve failed COD deliveries in English, Hinglish, Hindi and Tamil through a WhatsApp-style web chat.
Node.js and SQLite power the local intent model, confirmed TMS updates, retry protection and an operations inbox with human takeover.
Next steps are to verify the hosted sandbox end to end and measure actual delivery success and RTO reduction in a controlled pilot.
