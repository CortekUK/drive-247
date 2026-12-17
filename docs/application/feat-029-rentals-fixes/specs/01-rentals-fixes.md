# Spec 01 · Rentals fixes

**Feature:** feat-029 · Rentals fixes · **PRD stories:** 1 to 9 · **Status:** Built

## What this covers
The nine fixes from the 16 Dec 2026 staging test of Haris's guide "How rentals are made".

## Behaviour
- 01.1 A renter cannot add extras once the rental has started; `simple-booking` `add-extras` answers 409 `started`.
- 01.2 A staff cancel through `cancel-rental-refund` saves the staff reason and sets `cancellation_requested` to false.
- 01.3 A customer who signs up through a staff invite gets a login linked to their customer record (`customer_users`).
- 01.4 Applying a promo code on the pay screen does not crash it; the Stripe card form and Klarna line are rebuilt for the new price.
- 01.5 Rentals whose card payment failed are not shown in the portal's Rentals list.
- 01.6 The customer's rental pages refresh by themselves when staff change the rental.
- 01.7 The cancel dialog scrolls on a small screen.
- 01.8 "Almost there" shows the right state on the pay screen.
- 01.9 The name a customer typed is kept between booking steps.

## Worked examples
None.

## Database
None.

## Functions
`simple-booking` (add-extras refusal), `cancel-rental-refund` (reason and request flag), `submit-customer-registration` (invite login).

## Screens
Booking `book-simple/pay-screen.tsx`, `pay-stripe.tsx`; portal Rentals list and cancel dialog; customer portal rental pages.

## Money and safety
01.4 rebuilds the card form for the new price, so the customer is charged the price shown after a promo code.

## Proof
| Statement | Proved by |
|---|---|
| 01.1, 01.2, 01.3 | `evals/01-rentals-fixes.mjs` |
| 01.4 to 01.9 | QA report (screens and Stripe's own form) |

## Not in this spec
New Rental payment choices: feat-030.
