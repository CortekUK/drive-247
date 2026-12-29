# Spec 05 · "I'll take cash for now"

**Feature:** feat-030 · New Rental takes payment three ways, with extras · **PRD stories:** 12, 13, 14 · **Status:** Built (on trial, 29 Dec 2026)

## What this covers
A company on the new portal that does not want to connect Stripe or Square yet can still add rentals and record the money by hand. This is the portal only. The company's booking website is not changed here.

## Behaviour
- 05.1 The "Set up payments to add a rental" window has a third row, "I'll take cash for now". Only the owner, an admin or a super admin sees it.
- 05.2 Pressing it shows one short window that says what works and what does not until payments are set up. "Continue with cash" saves the choice and opens New Rental. It is not asked again.
- 05.3 The database refuses the choice from a manager, ops or viewer login.
- 05.4 The choice counts only while no payment company is connected. Connecting Stripe or Square brings the card choices back by itself; nothing has to be switched off.
- 05.5 New Rental asks "How did the customer pay?" with Cash, Card machine, Bank transfer and Not paid yet. There is no card form, no payment link and no paying in parts.
- 05.6 "Not paid yet" saves the rental with what it owes and records no payment. The car is booked for those days. No timer cancels it, and leaving the page does not cancel it.
- 05.7 When the whole amount is recorded later on such a rental, it counts as paid, so it can then be made longer.
- 05.8 "Take a payment" and "Collect a payment" offer only recording by hand: no card button and no email link.
- 05.9 Extra days, and late days, go on the bill now as one payment for staff to collect. No card is tried from these screens and turning on renewals is not offered.
- 05.10 At handover no deposit hold is promised.
- 05.11 The dashboard says "You're taking cash for now. Want to take cards too?" to the owner and admins, with "Set up payments", which opens Integrations. It names no payment company, cannot be closed, and goes away once one is connected.
- 05.12 A company in v1 is never affected.

## Worked examples
None. The amounts are the rental's own; nothing new is calculated.

## Database
`tenants.cash_payments_since timestamptz`, null until chosen. Trigger `trg_guard_cash_payments_choice` (05.3). Not readable without signing in. Migration `20261229120000_cash_payments.sql`, rollback beside it.

## Functions
None changed.

## Screens
Portal: `components/rentals/connect-stripe-required-dialog.tsx`, `hooks/use-rental-creation-gate.ts` (`cashOnly`), `lib/payment-setup.ts`, `components/rentals-v2/new-rental/staff-new-rental.tsx`, `components/shared/dialogs/add-payment-dialog.tsx`, `components/customers/collect-payment-dialog.tsx`, `components/rentals-v2/rental-detail/{split-plan,renewal-card,stage-payments,stage-handover}.tsx`, `components/dashboard-v2/stripe-connect-banner.tsx`.
New Rental's payment step: `apps/booking/src/northwind-site/site-v2/book-simple/{pay-screen,pay-form,staff-pay-choice}.tsx`.

## Money and safety
Nothing is charged. A payment recorded by hand goes through `staff-rental-payment` or Take a payment as before, so the amount is what the rental owes.

## Proof
| Statement | Proved by |
|---|---|
| 05.4 | `evals/05-cash-for-now.test.ts` |
| 05.1, 05.2, 05.3, 05.5 to 05.12 | `evals/05-cash-for-now.test.ts` (source) and the QA report |

## Not in this spec
- Booking requests on the company's website (the customer picks a car, staff accept or decline).
- What the customer reads in their account and emails. Until that is built, their Pay button does not work for such a company.
- A cash deposit.
- The hourly payment job (`split-payments-run`). Extra days that are still unpaid when they start are still emailed to the customer to pay online, also in a company on cash. To change with part 2: skip a company on cash.
