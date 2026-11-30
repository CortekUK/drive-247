# Spec 02 · Discounts meeting on one bill

**Feature:** feat-005 · Billing, subscriptions and add-ons · **PRD stories:** 4, 5, 6, 7, 8 · **Status:** Built (being proved)

## What this covers

What a bill comes to when the referral reward meets other discounts on one subscription: a signup promo or campaign code, a super admin's one-off discount, the leave (retention) offer, a loyalty reward, a plan change, and an add-on line. Brief items S6, M4 and M8. The math lives in `_shared/platform-promo-money.ts` (`afterDiscountsCents`); this spec proves Stripe's real invoices agree with it.

## Behaviour

- **02.1** Money is whole cents everywhere.
- **02.2** Discounts on one subscription are taken one after the other, in the order of the subscription's `discounts` list, each on what is left. They are never added together.
- **02.3** Each percent is rounded to the nearest cent, half up, on the amount left at that step.
- **02.4** The referral reward is always last in the list. Super admin's one-off (`apply-subscription-discount-v2`), the leave offer (`accept-retention-offer`) and a loyalty reward (`tenure-rewards-run`) are each inserted before it, and keep every other discount.
- **02.5** A signup promo (BF30) and the referral reward on one subscription: bill = plan − 30%, then − the level's percent of what is left (M8).
- **02.6** A fixed discount larger than what is left makes the bill $0. Nothing goes below $0, and nothing carries to the next bill.
- **02.7** With an add-on line on the bill, the referral reward and a plan-only promo touch the plan line only; the add-on is billed in full (M4).
- **02.8** A Stripe invoice built from the same discounts equals `afterDiscountsCents` to the cent.
- **02.9** A plan change confirmed through Stripe's own page with a promotion code keeps the referral reward and the running signup discount on the subscription. The code is parked on the subscription at `session` (`d247_pending_plan_promo`, `d247_pending_plan_price`) and added at `confirm` between the other discounts and the reward; the confirm page gets no discount list and no promo box. The new code applies from the next bill, not to the change's immediate charge. *(Was false until 30 Nov 2026: the page was sent `discounts: [{ promotion_code }]`, which replaced the whole list. findings F1.)*
- **02.11** The portal's Billing price and Price breakdown take the same discounts in the same order as Stripe (signup code, stay offer, referral reward last), each on what is left, so the screen equals the next Stripe bill. (findings F16)
- **02.10** Applying super admin's one-off twice keeps one admin discount, not two.

## Worked examples

Worked by hand. Plans: Starter $129.00, Growth $229.00, Scale $349.00.

| # | Case | Working | Result |
|---|---|---|---|
| 1 | Growth, reward 10% only | 22900 − 2290 = 20610 | $206.10 |
| 2 | **M8** Growth, BF30 then reward 10% | 22900 − 6870 = 16030; 10% of 16030 = 1603; 16030 − 1603 = 14427 | $144.27 |
| 3 | Starter, BF30 then reward 20% | 12900 − 3870 = 9030; 20% of 9030 = 1806; 9030 − 1806 | $72.24 |
| 4 | Scale, BF30 then reward 30% | 34900 − 10470 = 24430; 30% of 24430 = 7329; 24430 − 7329 | $171.01 |
| 5 | Growth, BF30, admin $20, reward 10% | 16030 − 2000 = 14030; 10% = 1403; 14030 − 1403 | $126.27 |
| 6 | Growth, BF30, leave offer 10%, reward 10% | 16030 − 1603 = 14427; 10% of 14427 = 1442.7 → 1443; 14427 − 1443 | $129.84 |
| 7 | Order matters: Growth, admin $20 then reward 10% | 22900 − 2000 = 20900; 10% = 2090; 20900 − 2090 | $188.10 (reward first would give $186.10) |
| 8 | **M4** Growth + $20 add-on, reward 10% | plan 22900 − 2290 = 20610; add-on 2000 untouched; 20610 + 2000 | $226.10 |
| 9 | Starter, admin $150, reward 10% | 12900 − 15000 → 0; 10% of 0 = 0 | $0.00 |
| 10 | Rounding half: Starter, admin $38.55, reward 10% | 12900 − 3855 = 9045; 10% of 9045 = 904.5 → 905 (half up); 9045 − 905 | $81.40 |
| 11 | Growth, BF30, admin $20, leave 10%, reward 20% (four discounts) | 16030 → 14030 → 14030 − 1403 = 12627 → 20% of 12627 = 2525.4 → 2525; 12627 − 2525 | $101.02 |

## Database

None.

## Functions

None changed. Read: `apply-subscription-discount-v2`, `accept-retention-offer`, `tenure-rewards-run`, `change-subscription-plan-v2`, `_shared/platform-promo.ts` (`reconcileTierOnSubscription`).

## Screens

Portal Billing → Breakdown lists each discount line. Checked in the QA report.

## Money and safety

Every row ends on a real bill. Guarded by one money module and by real-invoice evals. 02.9 is a suspected defect: if true, a referrer that uses a code while changing plan loses its reward until the next engine run, and loses its signup discount for good.

## Proof

| Statement | Proved by |
|---|---|
| 02.1–02.3, 02.6, worked examples | `evals/02-stacking.test.ts` (Vitest, every row) and the QA report (rows 2, 6, 10, 11 on a calculator) |
| 02.4 | `evals/02-stacking-stripe.mjs` (reads each function's list building) |
| 02.5, 02.7, 02.8 | `evals/02-stacking-stripe.mjs` (real Stripe test invoices: rows 2, 5, 6, 8, 10, 11) |
| 02.9 | `evals/02-stacking-stripe.mjs` (the same update the confirm page makes, through the API) and the QA report |
| 02.10 | QA report (super admin screen) |

## Not in this spec

Pause and add-on billing themselves (later slices). Loyalty rewards stay switched off; only their place in the list is checked.
