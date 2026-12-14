# Spec 03 · After a Klarna payment

**Feature:** feat-026 · Installments with Klarna · **PRD stories:** 4, 8, 9 · **Status:** Built, not deployed

## What this covers
How a Klarna payment is recorded, what both sides see on the rental, and the card the customer adds.

## Behaviour
- **03.1** How a payment was paid is read from Stripe, never from the browser. Only Klarna is written as `Klarna` in `payments.method`; every other method stays `Card`.
- **03.2** If Stripe cannot be reached, the payment is still recorded, as `Card`.
- **03.3** A checkout page that did not offer Klarna is neither read nor written by the Klarna code.
- **03.4** The four places that can settle a checkout page all record it: the live webhook, the test webhook, `process-pending-payment` and `recover-pending-stripe-payments`.
- **03.5** Only a rental with a Klarna payment that still stands asks for a card. Money that was given back in full does not count.
- **03.6** The "Add a card" step is done as soon as the customer has any saved card.
- **03.7** When a customer saves a card, the deposit is held on it for their open Klarna rentals that have no hold yet. If the hold fails, the card is still saved.
- **03.8** The rental page says "Paid in full with Klarna" when nothing is owed and a Klarna payment stands: portal and customer side. The portal's receipt says Klarna, not Card.
- **03.9** A Klarna payment is refunded by the normal refund, in full or in part.

## Worked examples
None.

## Database
None. `payments.method` already exists.

## Functions
`recordKlarnaCheckout`, `methodPaidWith` and `klarnaPaidRentals` in `_shared/klarna.ts`; `customer-cards` (`set-default`); `simple-booking` (the `card` step).

## Screens
Portal rental page: `rental-detail/stage-payments.tsx`. Customer rental page: `portal-v2/rentals/[id]/page.tsx` and `booking-steps-card.tsx`.

## Money and safety
Until a card is added there is nothing to hold the deposit on or to charge later. The rental page says so as a step to do; it does not block the booking.

## Proof
| Statement | Proved by |
|---|---|
| 03.1, 03.2, 03.3, 03.4, 03.5 | `evals/03-after-the-payment.test.ts` |
| 03.6, 03.7, 03.8, 03.9 | QA report: they need a real Klarna test payment |

## Not in this spec
Telling staff that a card is still missing. Not being built.
