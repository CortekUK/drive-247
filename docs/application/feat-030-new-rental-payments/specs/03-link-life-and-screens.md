# Spec 03 · A link's life, and the screens

**Feature:** feat-030 · New Rental takes payment three ways, with extras · **PRD stories:** 1, 4, 5, 6, 7, 8, 9 · **Status:** Built

## What this covers
What happens to a payment link after it is sent (paid, declined, expired, cancelled), and what staff see on New Rental and on the rental's page.

## Behaviour
- 03.1 When a link is paid and the Stripe webhook arrives, the payment is committed and the rental's `payment_status` becomes `fulfilled`.
- 03.2 When the webhook misses, the job `recover-pending-stripe-payments` commits the paid session, and for a session with `source = 'staff_link'` sets the rental's `payment_status` to `fulfilled` (only if it is still `pending`).
- 03.3 A declined card on the link leaves the rental unpaid and the link open.
- ~~03.4 A link that expires never cancels the rental; it stays Pending and unpaid.~~ Replaced by 03.15.
- 03.5 Cancelling a rental (`cancel-rental-refund`) expires every open link of that rental in Stripe and marks its payment `Reversed` with `capture_status = 'expired'`. A link already paid is left alone.
- 03.6 New Rental shows "How is the customer paying?" with Card on this screen, Paid in person and Email a payment link, only for companies on Stripe.
- 03.7 Paid in person shows Cash, Card machine, Bank transfer and an optional note, and the button reads "Record $X paid" with the total.
- 03.8 Email a payment link shows a warning and refuses when the customer has no email.
- 03.9 After paying in person staff see "Payment recorded. The rental is paid."
- 03.10 The rental's payments section shows "Unpaid · payment link sent X ago" with Send a new link and Cancel rental while a link is open and money is owed.
- 03.11 Extras show + and −; + stops at each extra's maximum; the extras are added to the price, the total and the rental's charges.
- 03.12 The button is disabled while a payment is being saved.
- 03.13 With "Email a payment link" chosen and no customer picked yet, a grey line says "Select a customer first. We'll email the link to their saved address." The red "no email address" line shows only for a picked customer who has none (29 Dec 2026).
- 03.14 The button for someone new reads "Invite a new customer", "They sign up with a link, then you pick them here". It is a sign-up link, not a payment link (29 Dec 2026).
- 03.15 An emailed link that is not paid within 24 hours, or by pickup if that is sooner, cancels the rental and frees the car. Staff and the customer are told (feat-033, the hourly job).

## Worked examples
None.

## Database
None new.

## Functions
`recover-pending-stripe-payments` (scheduled), `cancel-rental-refund` (JWT on), `stripe-webhook-test` / `-live`. Changes are the two marked 03.2 and 03.5.

## Screens
- Portal `/rentals/new` → booking app's `book-simple/pay-form.tsx`, `staff-pay-choice.tsx`, `pay-stripe.tsx`.
- Portal rental page → `components/rental-detail/stage-payments.tsx` (`UnpaidLinkBar`).

## Money and safety
Closing old links on resend and on cancel means the same money cannot be paid twice, and nobody pays for a cancelled rental.

## Proof
| Statement | Proved by |
|---|---|
| 03.1 to 03.14 | QA report (each needs Stripe's own page, a real email, the scheduled job or a screen) |

## Not in this spec
Refunds after a paid rental is cancelled (existing cancel dialog).
