# Dellivery NDR Rescue | Pilot discovery

## Where deliveries fail

Ritu owns last-mile results and the cost of returns. Fatima’s 40-person desk in Gurugram calls customers from a spreadsheet. Only about 35% are reached, often after the courier has already started the return. Karan owns the TMS and the next courier run. Customers need to change a slot, correct directions or decline an order in the language they use at home. Brands bear ₹150–200 in freight for each return.

About 18% of COD orders fail on the first attempt. The reported 31% RTO baseline uses a different measure. Confirm its denominator with Ritu before comparing it with pilot results.

| Failure in the 2,000-event sample | Cases | First action |
|---|---:|---|
| Unreachable | 757 | Ask for another day and slot |
| Address issue | 462 | Collect house number, street, landmark and PIN |
| Later delivery requested | 270 | Offer valid dates within three days |
| Refused | 266 | Clarify whether the household wants the parcel |
| COD not ready | 245 | Offer prepaid or a new slot |

The two largest groups account for 60.95% of events. Prioritize slot clarity and PIN correction. Keep a short path to decline without pressure.

## Five-day scope

1. Map the desk process, audit the dataset and agree on the four-week scorecard.
2. Poll the open NDR feed and handle outages, pagination and duplicate writes.
3. Add multilingual web chat, consent, one reminder and escalation.
4. Give operators the queue, history, manual replies and outcomes.
5. Replay the examples and test retries, restarts, safety and handoff.

The pilot uses a WhatsApp-style browser channel. The TMS owns payment links and courier routing. Actual WhatsApp delivery, voice calls, collection of payment details, discounts, refunds and production identity management are outside this build. Confirm the consent basis, retention period, same-day cutoffs and who may overrule an address change before exposing real orders.

## Four-week scorecard

| Measure | Definition and target |
|---|---|
| Outreach SLA | First outbound message within 30 minutes of attempted_at for every eligible NDR. Track delivery receipts separately once available. |
| RTO rate | Returned pilot shipments divided by eligible pilot shipments on the client’s agreed basis. Move from 31% to below 24%. |
| Re-attempt success | Delivered on the next attempt divided by re-attempts with known results. Target above 70%. Report pending counts. |
| Resolution | Median elapsed time from NDR intake to TMS acknowledgment under two hours. Report p90 and age of open cases. |
| Cost | Messaging, compute and desk labour divided by incremental saves. Investigate above ₹10 per rescue. |

## First week and risks

Start with matched pilot and holdout groups by brand, failure reason and location. Compare reply rate with the 35% call reach benchmark, segmented by language. Join shipment delivery and return events after a fixed observation period. Report confirmed recovery actions separately while final delivery is pending.

Review every incorrect booking, duplicate or post-STOP message on the day it occurs. Pause affected writes, preserve timestamps and compare the confirmation with the courier timeline. Reconcile missing acknowledgments with the same operation key. Monitor 429s, retries, stale pages, PIN rejection, time to first response and takeover queue depth. One reminder after 30 minutes and desk escalation after another 30 are pilot assumptions for review.

Sources used are the v1.1 client brief, kickoff transcript and counts from the NDR event file.
