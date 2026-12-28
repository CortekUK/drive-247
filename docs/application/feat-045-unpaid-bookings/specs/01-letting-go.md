# Spec 01 · An unpaid website booking lets go of its car

**Feature:** feat-045 · Unpaid bookings let go of the car · **PRD stories:** 1 to 4 · **Status:** Built

## What this covers
The booking site saves the rental before the card is asked, so the car is held while the customer pays. This is what happens when they never finish and never come back. Leaving the page in the normal way is feat-044, spec 04 (04.12, 04.13).

## Behaviour
- 01.1 A booking made on the website, still Pending and unpaid 30 minutes after it was made, is Cancelled and its car is free. The job runs every minute.
- 01.2 A new card form, or a card the bank refused, starts the 30 minutes again.
- 01.3 A booking whose card form never opened is let go the same way.
- 01.4 The charge is closed at Stripe first. When Stripe says it was paid, is going through or is held, or does not answer, the booking is left as it is.
- 01.5 Left alone: a booking that is paid, Active, approved by staff, made by staff, paid by an emailed link (feat-033, 03.12: 24 hours) or in person, or of a company on Square.
- 01.6 Left alone: a booking with any other payment on it.
- 01.7 Left alone: a booking older than 24 hours. The job never sweeps through old bookings.
- 01.8 The payment row becomes `Reversed`, `capture_status = 'cancelled'`, with a note starting `[VOIDED]`, so staff are not told "Refund processed".
- 01.9 The reason is `customer_requested`, the same as when the customer leaves the page: the renter's list does not show the booking, staff still see it as Cancelled. No email or alert is sent.
- 01.10 Paying for a booking that was let go is refused: "This booking was not paid in time, so the car was released. Nothing has been charged. Please book again."
- 01.11 A failure in this step never stops the job's payment steps, which run before it.

## Worked examples
None. No amount is worked out.

## Database
None new. Writes `rentals.status`, `rentals.cancellation_reason` and `payments`.

## Functions
- `recover-pending-stripe-payments` (scheduled every minute): new last step, answers `unpaidReleased` and `unpaidErrors`.
- `create-booking-payment-intent`: 409 `booking_released` (01.10).
- The rule lives in one place: `supabase/functions/_shared/unpaid-booking-rules.ts`. The work is in `_shared/unpaid-bookings.ts`.

## Screens
None.

## Money and safety
It can only stop a charge, never make one. The charge is closed before the booking, so a bank check finished late cannot take money for a car that was let go.

## Proof
| Statement | Proved by |
|---|---|
| 01.1 to 01.7 | `evals/01-letting-go.test.ts` (the rule itself, Vitest) |
| 01.1, 01.8, 01.9, 01.10 | Walked on staging on 28 Dec 2026: R-946201, card form opened 10:56:18 UTC and no card typed, let go at 11:27:02. The car was free again, the renter no longer saw it, no refund alert, no email, and a paid booking of the same renter was untouched. R-7e4676 refused with 01.10. |
| 01.4 with a bank window left open | QA report, item 1 |
| 01.11 | Read in the code: its own `try`, after the payment steps |

## Not in this spec
When staff are told about a new booking (today: as soon as Pay is pressed). Bookings made on the older booking site, which has no payment plan.
