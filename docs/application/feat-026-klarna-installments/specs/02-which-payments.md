# Spec 02 · Which payments can use Klarna

**Feature:** feat-026 · Installments with Klarna · **PRD stories:** 3, 5, 6, 7 · **Status:** Built, not deployed

## What this covers
When a payment form or page offers Klarna, how a card is still saved, and what the customer reads. All of it is decided in `supabase/functions/_shared/klarna.ts`.

## Behaviour
- **02.1** Klarna is offered only for a payment that clears the whole bill: the amount is at least what is still owed on the rental, less one cent for rounding.
- **02.2** What is owed is read from the ledger, not taken from the caller.
- **02.3** Klarna is never offered for an extension, a pay as you go bill, a pay as you go rental or an auto-extending rental.
- **02.4** If the switch, the rental or the ledger cannot be read, the payment goes ahead without Klarna. It never fails because of Klarna.
- **02.5** Affirm and Afterpay are never shown, on or off. While Klarna is off, Klarna is not shown either.
- **02.6** Klarna off: the payment saves the card the way it always did (`setup_future_usage: off_session` on the whole payment).
- **02.7** Klarna on: card, Link and Cash App are each saved by themselves, and Klarna is not asked to be saved. Saving the whole payment hides Klarna's plans.
- **02.8** The form in the browser is drawn with the same rules the server used, sent by the server.
- **02.9** An open payment is used again only if both its amount and its rules are still right. Otherwise it is cancelled and a new one is made.
- **02.10** `create-checkout-session` adds Klarna only when 02.1 to 02.3 allow it. For every other company its request to Stripe is what it was.
- **02.11** With Klarna chosen, the button says "Continue to Klarna" and the text says nothing about storing a card. With a card chosen, the words are unchanged.
- **02.12** After Klarna refuses, or the customer turns back, they read: "Klarna didn't go through, so nothing has been paid. Try again, or pay by card."
- **02.13** The line by the total is Stripe's own element. We write none of its words or sums.
- **02.14** Stripe hides Klarna from a customer in a country the account cannot serve. The country is the shipping address if there is one, otherwise where the customer's internet connection is.
- **02.15** If Stripe refuses a checkout page that asks for Klarna, the same page is made again for card only. The customer can always pay.

## Worked examples
| # | Owed | Paying | Klarna? | Working |
|---|---|---|---|---|
| 1 | $500.00 | $500.00 | Yes | equal |
| 2 | $500.00 | $499.99 | Yes | 500.00 − 0.01 = 499.99, the allowed cent |
| 3 | $500.00 | $499.98 | No | one cent below that |
| 4 | $500.00 | $100.00 | No | a part payment |
| 5 | $0.00 | $0.00 | No | nothing to pay |

## Database
None.

## Functions
`create-booking-payment-intent` returns `methodRules`. `create-checkout-session` is unchanged on the outside. `simple-booking` (`card-setup`) returns `klarna`, `methodRules` and `elements`. The unused `installmentId` input is gone from the first two.

## Screens
Booking site: `book-simple/pay-screen.tsx`, `book-simple/klarna.tsx`, and the shared `site-v2/booking/payment-panel.tsx`.

## Money and safety
A form drawn under other rules cannot confirm the payment: Stripe refuses it, and `methodRules` catches it first.

## Proof
| Statement | Proved by |
|---|---|
| 02.1 to 02.8 | `evals/02-which-payments.test.ts` |
| 02.9 to 02.15 | QA report: they need Stripe's and Klarna's own pages |

## Not in this spec
What happens after the payment: spec 03.
