# Spec 04 · What a customer owes and has paid

**Feature:** feat-024 · Customers · **PRD stories:** 8, 14 · **Status:** Draft

## What this covers
The amounts shown for a customer and a rental: owed, received, refunded, and paid against a rental, on the staff portal's Money section, Rentals section and export, and on the renter's Rentals and Finances pages. Also that one booking is charged once.

## Behaviour
- **04.1** Money is worked in whole cents. Ledger amounts stored as dollars are turned into cents by rounding each row half away from zero before adding.
- **04.2** What a customer owes is the sum of `remaining_amount` over their ledger rows of type `Charge`, and never less than 0.
- **04.3** What a customer has received is the sum of their payments less the sum of their refunds.
- **04.4** A refund never lowers what is owed, and is labelled "Refunded", never "written off".
- **04.5** The staff Money section, the Rentals section, the customer list and the CSV export show the same owed amount for a customer.
- **04.6** A rental shows "paid" only for payments recorded against it; with no payment it shows "$0.00 paid of $X".
- **04.7** The renter's Finances chart has no point dated before the first charge.
- **04.8** A booking has at most one captured card payment for its first charge; a second hold on the same booking is released and never captured.
- **04.9** After a renter pays with a saved card, Finances shows the card.
- **04.10** The math lives in one place, `supabase/functions/_shared/customer-money-rules.ts`; `derive.ts`, the export and the booking site call it.
- **04.11** Only money that arrived counts as received. A card hold that is waiting, ran out or was let go does not, and neither does a payment that was reversed.

## Worked examples
All amounts in cents. "Charges" lists each charge's `remaining_amount`.

| # | Charges remaining | Payments | Refunds | Working | Owed | Received |
|---|---|---|---|---|---|---|
| 1 | 0 | 30000 | 0 | owed 0; received 30000 − 0 | 0 | 30000 |
| 2 | 15000 | 0 | 0 | owed 15000 | 15000 | 0 |
| 3 | 2085, 3000 | 0 | 0 | owed 2085 + 3000 = 5085 (Hector Vasquez, staging, 10 Dec 2026) | 5085 | 0 |
| 4 | 0 | 109946 | 21857 | owed 0; received 109946 − 21857 = 88089 | 0 | 88089 |
| 5 | 1 | 0 | 0 | one cent left | 1 | 0 |
| 6 | 2000 | 10000 | 21857 | refund does not lower owed: owed 2000; received 10000 − 21857 = −11857 | 2000 | −11857 |
| 7 | $10.005 stored | 0 | 0 | 1000.5 cents → rounds half away from zero to 1001 | 1001 | 0 |
| 8 | 1250000, 1250000 | 0 | 0 | 2500000 | 2500000 | 0 |
| 9 | 30860 | 15380 arrived; 15380 hold that ran out | 0 | the hold is left out: received 15380 (QA Demo Customer, staging, 26 Dec 2026) | 30860 | 15380 |

## Database
None for 04.1 – 04.7. 04.8: a unique partial index on `payments (rental_id) where status in ('captured','succeeded') and payment_type = 'initial'` (the exact column names confirmed when built).

## Functions
- `customer-money-rules.ts` (new, pure): `toCents(dollars)`, `owedCents(charges)`, `receivedCents(payments, refunds)`, `moneyArrived(status, captureStatus)`.
- The booking payment flow (`create-checkout-session` / `capture-booking-payment`): reuse an existing open hold for the rental instead of making a second.

## Screens
Portal `customers-v2/customer-detail/tab-money.tsx`, Rentals tab, customer list, export. Booking `portal-v2` Rentals and Finances.

## Money and safety
These are the numbers staff act on and renters pay from. 04.8 stops a renter paying twice for one booking.

## Proof
| Statement | Proved by |
|---|---|
| 04.1 – 04.4, 04.11 (math) | `evals/04-what-a-customer-owes.test.ts` (Vitest, every worked example) and the QA report |
| 04.8 | `evals/04-what-a-customer-owes.mjs` |
| 04.5 – 04.7, 04.9 | QA report (the numbers on several screens) |
| 04.10 | Code review |

## Not in this spec
How a booking's price is worked out.
