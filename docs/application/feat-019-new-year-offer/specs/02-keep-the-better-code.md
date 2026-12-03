# Spec 02 · Which code someone who already started gets

**Feature:** feat-019 · **PRD stories:** 9–12 · **Status:** Built (not deployed)

## What this covers

People who made an account and reached the card step but did not add a card: the five Black
Friday signups (BF30 on their unfinished subscription), and anyone on a no-card trial who comes
back through Bryan's link `drive-247.com/?signup=start&promo=NEWYEAR20`. The brief: "Let them keep
the 30% if they add a card before their trial ends ... They keep the better one, never both."

## Behaviour

- **02.1** A new signup during the offer gets NEWYEAR20 on a 14-day-trial card step: Growth's first 3 bills are $183.20.
- **02.2** A signup still waiting for a card whose unfinished subscription carries an earlier campaign code worth more than the code they would get now keeps it, on the same subscription, whether or not a campaign is running, and also when they type or arrive with NEWYEAR20. The earlier code's own end date does not take it away (it was valid when given).
- **02.3** If the earlier code is worth less, they get today's code and the old unfinished subscription is replaced: one discount, never both. A tie keeps what they have.
- **02.4** Bryan's link: a no-card trial with no code who signs in through `?signup=start&promo=NEWYEAR20` gets NEWYEAR20 when the card step opens.
- **02.5** The earlier code is not kept once the trial has ended (or its end is unknown), once a card was added, or when the code is switched off or is not a campaign code.
- **02.6** With nothing earlier, the signup gets today's code as before (feat-002 spec 05 unchanged).
- **02.7** "Worth" is the money the code takes off this plan over the bills it covers: percent or fixed off one bill × the number of bills (once = 1, repeating = its months, forever = counted as 12).
- **02.8** A referral that loses to a kept code is still credited to the referrer, as during a campaign (feat-002 05.2).

## Worked examples

| # | Earlier code | Today | Plan | Worth (earlier vs today) | Gets |
|---|---|---|---|---|---|
| 1 | BF30 | NEWYEAR20 | Growth | 3 × $68.70 = $206.10 vs 3 × $45.80 = $137.40 | BF30 |
| 2 | BF30 | none (after 31 Dec) | Growth | $206.10 vs $0 | BF30 |
| 3 | 10% × 3 | NEWYEAR20 | Growth | 3 × $22.90 = $68.70 vs $137.40 | NEWYEAR20 |
| 4 | 20% × 3 | NEWYEAR20 | Growth | $137.40 vs $137.40 | kept (tie) |
| 5 | BF30, trial ended | NEWYEAR20 | Growth | n/a | NEWYEAR20 |
| 6 | 50% once | NEWYEAR20 | Growth | $114.50 vs $137.40 | NEWYEAR20 |

## Database

None.

## Functions

`signup-payment-intent-v2`: reads the code on the signup's unfinished subscription (`earlierCampaignCode`) and decides with `keepEarlierCode` in `_shared/platform-promo-money.ts`.

## Screens

The card step shows the kept code like any applied code (BF30, 30% off, its prices in the timeline).

## Money and safety

Never two discounts: keeping the earlier code keeps its subscription; losing it replaces the subscription before a card is saved. The rule only looks at subscriptions still waiting for a card, so nobody paying is touched.

## Proof

| Statement | Proved by |
|---|---|
| 02.1–02.4 end to end | `evals/02-keep-the-better-code.mjs` (staging, Stripe test mode) |
| 02.2, 02.3, 02.5–02.7 and every worked example | `evals/02-keep-the-better-code.test.ts` (Vitest) |
| 02.8 | QA report |

## Not in this spec

The offer itself (01). Tracking (03).
