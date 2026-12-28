# Spec 03 · A booking or a handover that is not saved

**Feature:** feat-046 · When a step fails · **PRD stories:** 4, 5 · **Status:** Built

## What this covers
`create-booking.ts` after the rental row is written, and recording or undoing a handover in the Portal.

## Behaviour
- 03.1 When the extras, the invoice, the bill or the extra charges cannot be written, the rental just made is Cancelled, so its car is free at once. The renter still sees "We could not save your booking, so nothing has been charged".
- 03.2 Only that rental, and only while it is Pending and unpaid.
- 03.3 The cancel is tried twice. If both fail, the renter's next try still replaces the old booking, as before.
- 03.4 A handover (or its undo) that is not saved stops there with "nothing was changed. Please try again." The rental's status, the deposit and the emails come after it and are not reached. A write the database refuses without an error counts as not saved.

## Worked examples
None.

## Database
None new. Writes `rentals.status` and `rentals.cancellation_reason` (`customer_requested`, as for a replaced booking: staff see it, the renter does not).

## Functions
None.

## Screens
The rental page's Handover part shows the message as a red notice.

## Money and safety
It runs before any charge is opened, so no money can be in.

## Proof
| Statement | Proved by |
|---|---|
| 03.1 to 03.3 | `evals/03-unfinished-booking.test.ts` (Vitest) for the cancel itself; that every failing step calls it is read in the code |
| 03.4 | QA report |

## Not in this spec
A payment that arrives before the page finishes, and a price sent by the browser: both wait for a decision.
