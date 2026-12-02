# Spec 02 · A skip builds the portal with no card

**Feature:** feat-021 · **PRD stories:** 2, 8 · **Status:** Built (not deployed)

## What this covers

`signup-provision` building the company's portal on a free trial with no card, and what it records.

## Behaviour

- **02.1** `signup-provision` builds a portal for a subscription with no card only when **all** hold (`maySkipCard`): the request says `skipCard` (or the account already recorded a skip, so a retry after a reload stays a skip), the switch is on, and the Stripe subscription is `trialing`. Otherwise the card is required exactly as before (`PAYMENT_INCOMPLETE` / `PAYMENT_EXPIRED`).
- **02.2** The trial is the one the card step already made: same subscription, same end date, `missing_payment_method: cancel`. With no card by the end, Stripe cancels and the account closes, as today.
- **02.3** The skip is saved on the account (`d247_signup.cardSkipped`, `cardSkippedAt`, and `tracking`: fbc, fbp, the page, and the UTMs) and on the Stripe subscription (`d247_card_skipped: "true"`).
- **02.4** The company's booking site starts **on hold** (`tenants.booking_site_held = true`) with a private preview token (`booking_preview_token`). A rehearsal on the Northwind canary never puts its site on hold.
- **02.5** `tenant_subscriptions` is written as today: `trialing`, `trial_end`, and no card fields.
- **02.6** The welcome email says the trial runs until [date], to add a card in the portal any time before then, and links "Preview your booking site" with the preview token instead of "See your booking site live".
- **02.7** The response says `cardSkipped: true` and `startTrialEventId: null`.
- **02.8** The discount already on the subscription (NEWYEAR20 for a New Year signup, or a kept BF30) is not touched by the skip, so it applies when the card is added, even after 31 Dec. Never two.

## Worked examples

| # | skipCard | switch | Stripe status | Card | Result |
|---|---|---|---|---|---|
| 1 | yes | on | trialing | none | built, no card, site held |
| 2 | yes | off | trialing | none | PAYMENT_INCOMPLETE |
| 3 | no | on | trialing | none | PAYMENT_INCOMPLETE |
| 4 | yes | on | canceled | none | PAYMENT_EXPIRED |
| 5 | yes | on | trialing | saved | built as today (a card wins over a skip) |
| 6 | retry (account says skipped) | on | trialing | none | built, no card |

## Database

`tenants.booking_site_held`, `tenants.booking_preview_token`.

## Functions

`signup-provision` (and `_shared/card-skip.ts` `maySkipCard`, `_shared/signup-state.ts`).

## Screens

None.

## Money and safety

No money moves. The switch is checked on the server, so an old tab can't skip while it is off.

## Proof

| Statement | Proved by |
|---|---|
| 02.1 and every worked example | `evals/02-skip-builds-the-portal.test.ts` (`maySkipCard`, and the source of the gate) |
| 02.3–02.7 | `evals/02-skip-builds-the-portal.test.ts` (source); `evals/staging.mjs` (a real skip on staging) |
| 02.8 | `evals/staging.mjs` (the coupon on the subscription before and after the card); QA report |

## Not in this spec

Adding the card later (03), the site on hold (04).
