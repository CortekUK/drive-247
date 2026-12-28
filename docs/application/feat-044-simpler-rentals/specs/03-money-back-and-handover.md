# Spec 03 · Money back, and the car going out

**Feature:** feat-044 · Simpler rentals · **PRD stories:** 8, 9, 10 · **Status:** Built

## What this covers
Refunding a payment, cancelling a rental, recording a payment's date, and the checks when a car goes out or comes back. Found by testing a rental from start to finish on 28 Dec 2026.

## Behaviour
- **03.1** What a payment can still give back is worked out charge by charge: what it paid for each, less what was already refunded for it. An extension's charge keeps its extension. A deposit paid with the rental is its own part.
- **03.2** "Everything" refunds each part in turn. A part refund of everything is split over the parts in the proportion they were paid, to the cent, and the shares add up to the amount.
- **03.3** The customer gets one message for the whole amount, not one per charge.
- **03.4** If a part fails, it stops there and says how much was refunded and why it stopped.
- **03.5** A payment recorded by hand (cash, transfer) has no card. The windows say "record", nothing is sent, and staff are told to give the money back themselves.
- **03.6** Cancelling refunds the newest payment only. When there are others, the window says how much stays. If the refund did not happen, the message says so.
- **03.7** Record Payment starts on today, on the company's own clock, and its calendar opens in front of the window.
- **03.8** Cancelling, rejecting or returning never marks a car Available while another Active rental has it. The database decides (`update_vehicle_status_on_rental_change`).
- **03.9** "Confirm collection" and "Confirm return" do not open while a typed mileage is refused or questioned.
- **03.10** After a return mileage adds or removes a charge, what is owed changes at once.
- **03.11** After the car is swapped, Agreement says at once that it no longer matches.
- **03.12** A finished or cancelled rental has no "Add period" and no "Take one" for a deposit.
- **03.13** Activity says "Payment link closed · not paid" for a link nobody paid.
- **03.14** No window is taller than the screen, and messages show in front of windows.
- **03.15** On a cancelled or rejected rental that never went out, Handover says there is no car to hand over, and Agreement neither warns that it is out of date nor offers to send a new one.
- **03.16** While a refund of several charges is running, the button says which one it is on ("Refunding 2 of 5..."), and the window cannot be closed until it is done.

## Worked examples
A payment of $74.50: Rental $45.00, Service Fee $20.00, Extras $5.00, Tax $4.50.

| # | Refund | Working | Rental | Fee | Extras | Tax |
|---|---|---|---|---|---|---|
| 1 | $74.50 | all of it | 45.00 | 20.00 | 5.00 | 4.50 |
| 2 | $37.25 | half of each | 22.50 | 10.00 | 2.50 | 2.25 |
| 3 | $10.00 | 6.040, 2.684, 0.671, 0.604: rounded down 9.99, the spare cent goes to the fee (largest remainder) | 6.04 | 2.69 | 0.67 | 0.60 |
| 4 | $0.01 | the spare cent goes to the rental | 0.01 | 0 | 0 | 0 |
| 5 | $99.99 | never more than was paid | 45.00 | 20.00 | 5.00 | 4.50 |
| 6 | $0 | nothing | 0 | 0 | 0 | 0 |

## Database
None. The rule that frees a car is `20261207190000_vehicle_data_rules.sql` (feat-022).

## Functions
- `process-refund`: takes `notifyCustomer` and `notifyAmount` (03.3). On a card payment that settled several charges, refunding one no longer makes the others look refunded. The payment staff chose is the one marked refunded.
- `cancel-rental-refund`, `reject-rental`, `cancel-booking-preauth`: no longer write the car's status (03.8). `cancel-rental-refund` records only what was left when part was refunded before.

## Screens
Portal: `refund-dialog.tsx`, `cancel-rental-dialog.tsx`, `add-payment-dialog.tsx`, and the rental page's Payments, Handover, Agreement and Activity. The sums live in `lib/refund-parts.ts`.

## Money and safety
Every refund still goes through `process-refund`, which checks the role and never gives back more than was paid for the charge. Nothing is retried by itself.

## Proof
| Statement | Proved by |
|---|---|
| 03.1, 03.2, 03.7 (the day) | `evals/03-refunds.test.ts` (Vitest, every worked example) |
| 03.3 to 03.16 on screen | QA report items 11 to 15 (a person has to see it) |

## Not in this spec
Stopping a new booking of a car that is late and not back: not decided.
