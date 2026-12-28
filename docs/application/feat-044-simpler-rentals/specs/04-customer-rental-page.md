# Spec 04 · What the customer reads on their rental

**Feature:** feat-044 · Simpler rentals · **PRD stories:** the customer's own rental page · **Status:** Built

## What this covers
The wording and the phone layout of a rental in the customer's own portal. No price, refund or rule changes.

## Behaviour
- **04.1** A charge added after booking reads in plain words: a fine says "Fine", extra mileage says how far over in the company's own unit, and extra days say which days. No internal code is shown.
- **04.2** A cancelled rental shows the company's own reason. A saved code such as `rejected_by_admin` is not shown.
- **04.3** A rental paid in parts says "Paid so far" while a later part is still to come, and "Paid" only when nothing is left.
- **04.4** A cancelled rental says "refunded to your card" only when every refund went to a card. Otherwise it says "refunded".
- **04.5** When part of a rental was refunded, the Payment card says how much was refunded.
- **04.6** The fuel reads "Gas" for a company charging in US dollars, as on the booking page.
- **04.7** On a phone, each part of the payment plan has its name, with its days under it, beside the amount and the status.
- **04.8** On a phone, the car's name in the Rentals list runs up to the status and is not split by the width of the dates.
- **04.9** The staff Cancel Rental window says the customer sees the reason, and says so when everything paid was already refunded.
- **04.10** Booking a car with the optional phone left blank keeps the phone number already saved for that customer.
- **04.11** Once a booking is paid, the next booking starts empty: the car and days just booked are not kept.
- **04.12** When a payment fails and the customer leaves the page (the cross, a link, or closing the tab), the unpaid try is cancelled and the car is free again. It is not shown in their rentals.
- **04.13** Leaving while a payment is still running, or on the way back from the bank's own page, or after the connection dropped mid-payment, cancels nothing.

## Worked examples
None.

## Database
None.

## Functions
None.

## Screens
Booking app: `/portal/rentals` and `/portal/rentals/[id]`. Portal: the Cancel Rental window.

## Money and safety
Only words change, and a saved phone number is no longer erased. No amount is worked out here that was not already on the page.

## Proof
| Statement | Proved by |
|---|---|
| 04.1, 04.2 | `evals/04-customer-words.test.ts` (Vitest) |
| 04.3 to 04.13 | QA report (a person has to see it) |

## Not in this spec
Letting the customer extend or cancel by themselves: both stay requests the company answers.
