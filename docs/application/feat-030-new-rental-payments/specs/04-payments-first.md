# Spec 04 · Payments are set up before the first rental

**Feature:** feat-030 · New Rental takes payment three ways, with extras · **PRD stories:** 1 · **Status:** Built (on trial, 29 Dec 2026)

## What this covers
The window a company on the new portal meets when it presses New Rental before it can take money, and when it counts as able to.

## Behaviour
- 04.1 The window's title is "Set up payments to add a rental". It offers Stripe, marked "Recommended", and Square, and says in one line what each can do.
- 04.2 "Connect Stripe" and "Connect Square" each open their own setup on the Integrations page, not the whole list.
- 04.3 Square is not offered when the company's choice of Stripe is locked, or when its country is known and Square does not work there.
- 04.4 A company that chose Square but has not connected it is stopped too, and is offered only "Connect Square". Choosing Square used to be enough.
- 04.5 A Square account that is disconnected, or that Square could not switch on (no place that takes cards), does not count as connected. A sign-in that has run out still counts.
- 04.6 When the connection could not be read, nobody is stopped.
- 04.7 New Rental itself asks, so every way in meets the window: the button on Rentals and on a customer, the phone's + button, search, Finances and a typed address.
- 04.8 "Not now" closes the window. On New Rental itself it goes to Rentals.
- 04.9 Only our own test company (`northwind`) sees "Skip (testing)". Every company on the new portal used to.
- 04.10 Staff who are not the owner or an admin cannot connect payments, so they see "Ask the account owner or an admin to do it" and no choices.

## Worked examples
None.

## Database
None. Reads `tenants` (`payment_provider`, `payment_provider_locked_at`, `country`) and `square_connections_public` (`status`, `location_id`).

## Functions
None.

## Screens
Portal: `components/rentals/connect-stripe-required-dialog.tsx`, `hooks/use-rental-creation-gate.ts`, `lib/payment-setup.ts`, `components/rentals-v2/new-rental/staff-new-rental.tsx`.

## Money and safety
Nothing is charged here. It is a window, not a lock: the server refuses card payments without a connected account.

## Proof
| Statement | Proved by |
|---|---|
| 04.3 to 04.6 | `evals/04-payments-first.test.ts` |
| 04.1, 04.2, 04.7, 04.9, 04.10 | `evals/04-payments-first.test.ts` (source) and the QA report |
| 04.8 | QA report |

## Not in this spec
Whether a company that only takes cash may add rentals with nothing connected: Ghulam to decide.
