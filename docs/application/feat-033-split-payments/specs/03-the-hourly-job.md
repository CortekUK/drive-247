# Spec 03 · What happens by itself

**Feature:** feat-033 · Split payments, one kind of rental, and v2 links · **PRD stories:** 6, 7, 8, 11, 12, 18, 21, 28 · **Status:** Built

## What this covers
The edge function `split-payments-run`, run every hour: taking later payments, trying a refused card again, letting go of an unpaid link booking, asking "keep it or return it", and saying a car is late.

## Behaviour
- 03.1 A caller without the platform secret, the service role key or a super admin login is refused with 401.
- 03.2 A waiting part is billed once its day has come where the company is: the day itself from 9:00, or any later day. Not before.
- 03.3 After billing, everything a rental's parts owe and whose day has come is taken in ONE charge from the card on file. The booking's own first part is never taken by the job. Extra days are taken even when they are the only row (a rental made before plans existed).
- 03.4 The card is the one on the platform account the rental's last card payment went through, not `rentals.platform_account`, which the v2 booking never fills in.
- 03.5 Paid: the renter is emailed what was taken and when the next payment is; an emailed pay page is closed once nothing is owed; history `split_payment_taken`.
- 03.6 No card on file, or a company on Square: the renter is emailed a page to pay on, once per part, and the company is told. A Stripe page keeps the card for the payments after it. This is not counted as a try.
- 03.7 Refused: the try is counted, the bank's words are stored, the renter is emailed with a page to pay on, the company is told, history `split_payment_failed`.
- 03.8 One try a day. A part tried today waits for the next morning.
- 03.9 After the second refusal the part is stopped. The company is told "failed twice". Nothing more is tried by itself.
- 03.10 A rental is never cancelled or changed because a payment failed.
- 03.11 Two runs at once, or a run that is repeated, take a payment once: each try is claimed on the part before the card is asked, and the charge carries a key made of the part and the try.
- 03.12 A draft plan paid for by a link holds its car until 24 hours after it was made, or pickup if sooner. After that, if the rental is still Pending and unpaid and the link was not paid this minute: the link is closed, the rental is Cancelled with the reason "The payment link was not paid in time", the company is told and the renter is emailed.
- 03.13 An Active rental longer than 7 days: from 7 days before its return day the renter is emailed "Keep it longer, or return it?", once.
- 03.14 The day before the return day, with no answer: the renter is asked again, once. If they were already asked a week before, the company is told they have not answered. A rental of 7 days or less is only asked this once, and the company is not told.
- 03.15 An answer (return, or a request to stay) stops the questions. Making the rental longer starts them again for the new return day.
- 03.16 An Active rental more than an hour past its return time: the renter and the company are each told once. No money is added.
- 03.17 A plan whose first payment is in but was never started is started, or voided if its bill was re-priced.
- 03.18 Each of these steps runs by itself: one that fails does not stop the others.
- 03.19 On staging only, the body may carry `now` (a test clock) and `refuse_cards` (answer every card as refused without asking Stripe).
- 03.20 A pay page emailed for a v2 rental is closed once nothing is owed on the rental, or when the rental is Cancelled or Rejected. At once when staff take the money (`take`, `late`, `extend` in `split-payments`; `record` in `staff-rental-payment`); by the job's "stale links" step each hour for the rest (the renter paid on their own page). A v1 rental's links are never touched.
- 03.21 A pay page closed unpaid is stored as `Reversed` with `refund_reason` starting `[VOIDED]` (one constant, `VOIDED_LINK_NOTE`). So the company is not told "Refund processed" for money that never arrived, and the Payments page reads "Voided". Before this, closing a link raised that notice; so did "Send a new link" in New Rental.
- 03.22 A page Stripe will not close (it was paid this second, or Stripe did not answer) is left as it is: the webhook records it, or the next run closes it.
- 03.23 The schedule calls the job with the platform secret from the database. Production has that secret. Staging does not, so on staging the scheduled call is refused (401) and the job runs only when run by hand.

## Worked examples
R-4a142b on staging, 17 days from 1 Jun 2027, every 7, company in New York. Run with a test clock:

| Clock (New York) | What the job did |
|---|---|
| 6 Jun 10:00 | nothing (the day is 7 Jun) |
| 7 Jun 07:00 | nothing (before 9:00) |
| 7 Jun 10:00 | billed part 2, took 297.00 |
| 7 Jun 10:30 | nothing |
| 14 Jun 10:00 | billed part 3, took 127.28. Billed 741.28, paid 741.28, owed 0 |

R-e892b2, part 3 of 127.28, with `refuse_cards`:

| Clock | What the job did |
|---|---|
| 15 Aug 10:00 | billed, refused (try 1), pay page emailed, company told |
| 15 Aug 16:00 | nothing |
| 16 Aug 10:00 | refused (try 2), stopped, new pay page, company told "failed twice" |
| 17 Aug 10:00 | nothing. The rental is still Pending |

R-24c74e, a link booking: nothing at 23 hours; at 25 hours the link was closed, the rental Cancelled, the car Available.

R-e892b2, an emailed link for 127.28 that was then paid another way (18 Dec 2026):

| The money came in by | The emailed link | "Refund processed" notices |
|---|---|---|
| The renter's own page (the job's sweep, next run) | Voided by the sweep; a second run did nothing | none new |
| Staff, "Try the card" | Voided at once | none new |
| Staff, paid in person, Cash | Voided at once | none new |

## Database
None new (spec 02). Writes `rental_split_payments` (attempts, last_error, link_sent_at, stopped_at), `rental_payment_plans` (hold_released_at, end_asked_*, late_notified_at), `payments`, `rentals.status` (03.12 only), `audit_logs`, `notifications`.

## Functions
`split-payments-run` (verify_jwt off; checked in code). `staff-rental-payment` (feat-030): the `[VOIDED]` note on the links it closes, and closing a link after a recorded payment. Shared: `_shared/staff-payment-rules.ts` (`VOIDED_LINK_NOTE`), `_shared/split-payments-server.ts` (`chargeCardOnFile`, `payAddress`, `closeOpenLinks`, `emailCustomer`, `tellCompany`). The job is scheduled by the migration.

## Screens
None.

## Money and safety
A card is charged with nobody at the screen, so: the amount is what the stored parts still owe, never more than the rental owes; every try is claimed first; a charge that went through is always recorded, and if the record cannot be written it is logged and never tried again. A pay page is closed before a new one is made, so the same money cannot be paid twice.

## Proof
| Statement | Proved by |
|---|---|
| 03.1 to 03.3, 03.5 to 03.12, 03.18, 03.19 | Walked on staging on 18 Dec 2026 with the test clock (tables above). An eval script is still to be written. |
| 03.4 | Walked: the first run found no card through `rentals.platform_account`; after the change the saved card was charged. |
| 03.13 to 03.17 | QA report |
| 03.20 to 03.22 | Walked on staging on 18 Dec 2026 (table above). QA report. |
| 03.23 | Read on 18 Dec 2026: staging's scheduled calls answer 401; production holds the secret. |

## Not in this spec
The buttons people press: spec 02 (`split-payments`) and spec 04.
