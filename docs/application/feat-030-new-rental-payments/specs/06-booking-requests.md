# Spec 06 · Booking requests on the website of a company on cash

**Feature:** feat-030 · New Rental takes payment three ways, with extras · **PRD stories:** 15 to 19 · **Status:** Built (on trial, 29 Dec 2026)

## What this covers
A company that takes cash for now (spec 05) has no card step on its booking website. The customer sends a request instead, staff accept or decline it, and the money is taken by hand at pickup. Also what the customer reads about paying in their account and emails.

## Behaviour
- 06.1 A company is "on cash" only when it chose cash and has no working Stripe or Square. The server decides it, never the visitor's page. When the Square account cannot be read, the answer is no.
- 06.2 On such a company's website the last step is "Your details": no card form, no payment in parts, and the button reads "Send request". Every other company's website is unchanged.
- 06.3 The booking is saved as Pending and unpaid, so the car is taken for those days. The customer then types the code sent to their email.
- 06.4 The request goes to the company only after the email is proved. The company gets one alert and one email, and the customer one email, however often it is sent.
- 06.5 The company has 24 hours to answer, or until pickup if that is sooner.
- 06.6 On the rental, staff who may change rentals see Accept and Decline. A viewer, and a manager without edit access to Rentals, are refused. Staff of another company are told it was not found.
- 06.7 Accept marks the rental approved and emails the customer that it is confirmed and what to pay at pickup. No payment is recorded.
- 06.8 Decline cancels the rental, frees the car and emails the customer, with the note if staff wrote one.
- 06.9 The customer can take the request back until it is answered. The car is free again.
- 06.10 Only the first answer counts. An accept, a decline, a take-back and the timer can never both win.
- 06.11 A request nobody answers in time is declined by the hourly job. The company and the customer are both told.
- 06.12 A request whose email code is never typed is let go by the hourly job once it is 30 minutes old, so within about 90 minutes. Nobody is told.
- 06.13 If staff change the price of a waiting request, it stays waiting. Its 24 hours are then counted from when it was booked.
- 06.14 A request that was sent, accepted or made by staff is never cancelled or reused by the website, even when somebody types the same email.
- 06.15 In the customer's account every Pay button of such a company is replaced by "Pay <company> directly". After the company accepts, the ID, protection and agreement steps show as they do for a paid booking, and the rental's badge says "Upcoming".
- 06.16 When extra days fall due in a company on cash, no card is tried and no payment page is sent. The customer is asked once to pay the company directly, and the company is told once.
- 06.17 Once the company has taken any of the money, the request can no longer be taken back, declined or run out. Staff can accept it, or cancel the rental.
- 06.18 A customer who comes back to the code page after the car was let go sees "That car was let go" and a button to choose a car again, not a car that is held.
- 06.19 A request waiting for an answer is in the dashboard's Requests box, and opens its rental. It leaves the box once it is answered. One whose email is not confirmed is not there.

## Worked examples
None. The price is the booking's own; nothing new is calculated. The times (24 hours, pickup, 30 minutes) are run in the eval.

## Database
None. A request is a plan with `pay_way = 'person'` and no `created_by`; `hold_expires_at` is when the answer is due, and is empty until it is sent.

## Functions
- `booking-requests` (new, signed-in callers only): `send`, `withdraw` for the customer who owns the rental; `accept`, `decline { note? }` for staff. Refusals: `not_found` 404, `view_only` 403, `not_sent`, `answered` and `over` 409.
- `split-payments-run`: a new step, `requests` (06.11, 06.12), and 06.16.
- Booking site routes: `/api/booking/cash` answers yes or no; `/api/booking/create` decides 06.2; `/api/booking/result` keeps 06.14.
- One place for the rule: `_shared/booking-request-rules.ts`.

## Screens
Website: `northwind-site/site-v2/book-simple/{pay-screen,pay-form,after-pay,choose-screen,simple-booking-page}.tsx`. Portal: `rental-detail/booking-request-bar.tsx`. Customer account: `portal-v2/rentals/[id]/{request-card,booking-steps-card,plan-card,page}.tsx`, `portal-v2/{alert-bar,pay/pay-provider}.tsx`.

## Money and safety
Nothing is charged. Which payment accounts a company has is never sent to a visitor, only yes or no.

## Proof
| Statement | Proved by |
|---|---|
| 06.1, 06.5, 06.12, 06.13, 06.14 | `evals/06-booking-requests.test.ts` |
| 06.2 to 06.4, 06.6 to 06.11, 06.15 to 06.19 | `evals/06-booking-requests.test.ts` (source) and the QA report |

## Not in this spec
- The alert "New Booking Pending", which the database already sends when any website booking is saved. It arrives before the email is proved.
- A deposit in cash.
- The older booking website (companies in v1).
