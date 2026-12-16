# Spec 01 · The money rules

**Feature:** feat-030 · New Rental takes payment three ways, with extras · **PRD stories:** 2, 3, 4, 11 · **Status:** Built

## What this covers
How much a staff payment is for, and when the amount on the staff member's button is still right. It stops at the numbers; recording and sending are spec 02.

## Behaviour
- 01.1 Money is in whole cents everywhere this feature passes it. Charges are stored in dollars, and each charge's remaining amount is turned into cents by rounding to the nearest cent (half away from zero) before adding.
- 01.2 What a rental owes is the sum, in cents, of the remaining amounts of its charges.
- 01.3 A missing or empty remaining amount counts as 0.
- 01.4 What a rental owes is never below 0. A credit on one charge does not make the rental owe a negative amount.
- 01.5 The amount on the button matches what is owed when they differ by 1 cent or less. The button's amount is rounded to whole cents first.
- 01.6 A difference of 2 cents or more is a mismatch, in either direction.
- 01.7 An amount that is not a number (missing, text, infinite) is a mismatch.
- 01.8 Paid in person takes exactly three ways: `Cash`, `Card` (card machine) and `Bank Transfer`. Anything else is refused.
- 01.9 The amount recorded or put on a link is what the rental owes, worked out on the server, never the amount sent by the screen.

## Worked examples

What is owed (01.1 to 01.4), worked by hand:

| # | Remaining amounts ($) | Working | Owed (cents) |
|---|---|---|---|
| 1 | 116.00, 35.00, 35.00, 11.60, 20.00 | 11600 + 3500 + 3500 + 1160 + 2000 | 21760 |
| 2 | 116.00, 35.00, 35.00, 11.60, 20.00, 20.00 | 21760 + 2000 (two child seats) | 23760 |
| 3 | 0, 0 | 0 + 0 | 0 |
| 4 | (no charges) | nothing to add | 0 |
| 5 | 10.005 | 1000.5 rounds to 1001 | 1001 |
| 6 | 0.01 | 1 | 1 |
| 7 | 50.00, -80.00 | 5000 − 8000 = −3000, floored at 0 | 0 |
| 8 | null, "12.50" | 0 + 1250 | 1250 |
| 9 | 12500.00 | 1250000 | 1250000 |

Does the button still match (01.5 to 01.7):

| # | Owed (cents) | Button (cents) | Working | Matches |
|---|---|---|---|---|
| 1 | 21760 | 21760 | difference 0 | yes |
| 2 | 21760 | 21761 | difference 1 | yes |
| 3 | 21760 | 21759 | difference 1 | yes |
| 4 | 21760 | 21762 | difference 2 | no |
| 5 | 21760 | 22160 | Civic $58 → $60 a day, 2 days: +$4.00 | no |
| 6 | 21760 | 21760.4 | rounds to 21760 | yes |
| 7 | 21760 | "abc" | not a number | no |
| 8 | 0 | 0 | difference 0 | yes |

## Database
None. It reads `ledger_entries.remaining_amount` for `type = 'Charge'`.

## Functions
The one place the math lives: `supabase/functions/_shared/staff-payment-rules.ts` (no imports): `centsOwed(remaining[])`, `priceMatches(owedCents, expectedCents)`, `PAID_IN_PERSON_METHODS`. `staff-rental-payment` is the only caller.

## Screens
None.

## Money and safety
This decides what is charged. The server works the amount out again from the rental's charges, so a changed or tampered screen cannot record or charge a different amount.

## Proof
| Statement | Proved by |
|---|---|
| 01.1 to 01.8 (math) | `evals/01-money-rules.test.ts` (Vitest, every worked example) and the QA report |
| 01.9 | `evals/02-staff-payments.mjs` (the stored payment equals what was owed) |

## Not in this spec
How the rental's price is first worked out (the booking quote). Recording and refusing: spec 02.
