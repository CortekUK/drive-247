# Spec 02 · Taking a staff payment

**Feature:** feat-030 · New Rental takes payment three ways, with extras · **PRD stories:** 2, 3, 4, 5, 7, 10, 11 · **Status:** Built

## What this covers
The edge function `staff-rental-payment`: recording a payment taken in person, and emailing a payment link, with every refusal. Card on the screen is the existing booking payment and is not changed.

## Behaviour
- 02.1 A caller who is not signed in is refused with 401 `signed_out`.
- 02.2 A signed-in person who is not active staff of a company is refused with 403 `not_staff`.
- 02.3 Staff with the `viewer` role are refused with 403 `view_only`, "View-only staff cannot take payments.", and nothing is written.
- 02.4 A manager without `editor` access to Rentals is refused with 403 `view_only`.
- 02.5 A rental of another company is refused with 404 `not_found`.
- 02.6 A rental that is Cancelled, Rejected or Closed is refused with 409 `not_open`.
- 02.7 `record` with a way that is not Cash, Card or Bank Transfer is refused with 400 `bad_method`.
- 02.8 `record` on a rental that owes nothing is refused with 409 `already_paid`, and no payment is written.
- 02.9 `record` whose amount differs from what is owed by more than 1 cent is refused with 409 `price_changed`, "The price has changed. Nothing was recorded.", and no payment is written.
- 02.10 A good `record` writes one payment: amount = what was owed, method as chosen, status `Applied` once it is applied to the charges, `booking_source = 'admin'`, `created_by` = the staff member.
- 02.11 After a good `record` the payment is applied to the charges, the rental owes 0 and `payment_status` is `fulfilled`.
- 02.12 A good `record` writes one history row: action `payment_created`, with amount, method, note and who.
- 02.13 Two `record` calls for the same rental leave exactly one payment.
- 02.14 The note is cut to 200 characters.
- 02.15 `link` for a customer with no email is refused with 422 `no_email` and nothing is sent.
- 02.16 `link` for a company on Square is refused with 409 `no_links`.
- 02.17 A good `link` writes one Pending payment with a Stripe checkout session for what is owed, whose metadata says `source = 'staff_link'`, and emails it to the customer.
- 02.18 A good `link` leaves the rental unpaid (`payment_status` stays `pending`) and writes history `payment_link_sent`.
- 02.19 `resend` closes the earlier open link (Stripe session expired, payment `Reversed`) before sending a new one, so only one link is open.
- 02.20 If the email cannot be sent, nothing is charged and the call answers 502 `not_sent`.

## Worked examples
None. The math is spec 01.

## Database
None new. Writes `payments`, `ledger_entries` (through `apply-payment`), `rentals.payment_status`, `audit_logs`.

## Functions
`staff-rental-payment` (JWT on). Body `{ action: 'record' | 'link' | 'resend', rentalId, expectedCents, method?, note? }`.
Answers: `{ ok: true, paid, amountCents, method }` for record; `{ ok: true, sent: true }` for link and resend. Errors: `{ ok: false, code, error }` with the codes above, plus 400 `bad_request` and 500 `not_recorded` / `failed`.

## Screens
None (spec 03).

## Money and safety
Only active staff with edit rights take money, only on their own company's rentals, and only for what the server says is owed. A paid-in-person record moves no money; it states money was taken. A link charges through Stripe Checkout; the card never touches our servers.

## Proof
| Statement | Proved by |
|---|---|
| 02.1, 02.2, 02.3, 02.5, 02.6, 02.7, 02.8, 02.9, 02.10, 02.11, 02.12, 02.13, 02.14, 02.15 | `evals/02-staff-payments.mjs` |
| 02.4 | QA report (needs a manager login with view-only Rentals) |
| 02.16 | QA report (needs a Square company login) |
| 02.17, 02.18, 02.19, 02.20 | QA report (a real email and Stripe's own page; an eval would send mail to a person) |

## Not in this spec
What happens after the link is paid, expires or the rental is cancelled: spec 03.
