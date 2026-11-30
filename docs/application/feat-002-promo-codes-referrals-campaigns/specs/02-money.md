# Spec 02 · The money: prices, trials, stacking, rounding

**Feature:** feat-002 · **PRD stories:** 2, 4, 8, 13, 17 · **Status:** Built (not deployed)

## What this covers

Every number a discount puts on a bill: the price after a code, how many months a coupon runs past a free trial, two discounts on one bill, a fixed amount bigger than the plan, a plan change mid-discount, and rounding. One place: `supabase/functions/_shared/platform-promo-money.ts`.

## Behaviour

- **02.1** Money is whole cents everywhere in the module.
- **02.2** A percent discount takes `round(amount × percent / 100)` cents off, to the nearest cent, half up.
- **02.3** A fixed discount takes its dollars × 100 off, never more than the amount: a bill can be $0, never below.
- **02.4** Several discounts apply one after the other, each on what is left. They are never added.
- **02.5** The landing page, the card step's campaign box and the plan picker all compute prices with this module. The edge functions use the same file. There is no second copy.
- **02.6** A "3 months" code covers exactly 3 paid bills for any signup free trial (0 to 27 days, the cap set by Ghulam on 29 Nov, feat-001 08.19), on every signup day. The coupon's months are counted on the calendar from the signup moment (`couponMonthsForPaidBills`).
- **02.7** A "once" code with a trial covers the first paid bill only, never the $0 trial bill.
- **02.8** A "forever" code is never stretched.
- **02.9** Coupons already on subscriptions are not changed.
- **02.10** After a plan change, a running promo or referral discount is moved to the new plan for exactly the discounted bills left (`carryOverMonths`). After the last discounted bill, nothing is moved.
- **02.11** The moved discount keeps its place among the subscription's discounts. The referral reward stays last.
- **02.12** The coupon's length on the real Stripe coupon (`couponMonthsForPaidBills`, this feature) and feat-001's `couponMonthsFor` (its spec 08.13) give the same number of months for every trial from 0 to 27 days (feat-001's cap, 08.19), every signup day of 2027 and 2028, and 1 to 6 discounted months. Both rounds fixed the same bug; the server keeps this feature's, and feat-001's proof still holds.

## Worked examples

Plans: Starter $129.00, Growth $229.00, Scale $349.00.

| # | Case | Working | Result |
|---|---|---|---|
| 1 | 10% Starter | 12900 × 0.10 = 1290 off | $116.10 |
| 2 | 10% Growth | 22900 × 0.10 = 2290 off | $206.10 |
| 3 | 10% Scale | 34900 × 0.10 = 3490 off | $314.10 |
| 4 | 20% Starter / Growth / Scale | 2580 / 4580 / 6980 off | $103.20 / $183.20 / $279.20 |
| 5 | 30% (BF30) Starter / Growth / Scale | 3870 / 6870 / 10470 off | $90.30 / $160.30 / $244.30 |
| 6 | 50% Starter / Growth / Scale | half | $64.50 / $114.50 / $174.50 |
| 7 | $20 once | 12900−2000, 22900−2000, 34900−2000 | $109.00 / $209.00 / $329.00 |
| 8 | $150 once | 12900−15000 → 0; 22900−15000; 34900−15000 | $0.00 / $79.00 / $199.00 |
| 9 | 20% then 10% tier | Starter 12900→10320→10320−1032=9288; Growth 22900→18320→16488; Scale 34900→27920→25128 | $92.88 / $164.88 / $251.28 |
| 10 | BF30 then 30% tier | Starter 12900→9030→9030−2709=6321; Growth 22900→16030→16030−4809=11221; Scale 34900→24430→24430−7329=17101 | $63.21 / $112.21 / $171.01 |
| 11 | 12.5% Growth | 22900 × 0.125 = 2862.5 → 2863 off (half up) | $200.37 |
| 12 | 15% Starter | 12900 × 0.15 = 1935 off | $109.65 |
| 13 | 33% Scale | 34900 × 0.33 = 11517 off | $233.83 |
| 14 | Growth, BF30, signup 25 Nov 2026, 14-day trial | bills 9 Dec, 9 Jan, 9 Feb at $160.30; coupon 3 months ends 25 Feb; 9 Mar $229.00 | saved 3 × $68.70 = $206.10 |
| 15 | 30-day trial, signup 1 Dec, "3 months" | trial ends 31 Dec; bills 31 Dec, 31 Jan, 28 Feb; coupon must end after 28 Feb and by 31 Mar → 3 months (ends 1 Mar) | 3 bills. The old rule (4 months, ends 1 Apr) gave 4 |
| 16 | 30-day trial, signup 1 Feb 2027 | trial ends 3 Mar; bills 3 Mar, 3 Apr, 3 May; 3 months ends 1 May (too early) → 4 months, ends 1 Jun | 3 bills |
| 17 | 60-day trial, signup 1 Dec | trial ends 30 Jan; bills 30 Jan, 28 Feb, 30 Mar; 3 months ends 1 Mar (too early), 4 ends 1 Apr | 3 bills |
| 18 | Plan change 20 Dec, next bill 9 Jan, discount ends 25 Feb | bills left: 9 Jan, 9 Feb; a coupon from 20 Dec must pass 9 Feb → 2 months (ends 20 Feb) | 2 bills, 2 months |
| 19 | Referrer on Growth, 0–6 counted referrals | tiers 1→10%, 3→20%, 5→30% | $229.00, $206.10, $206.10, $183.20, $183.20, $160.30, $160.30 |
| 20 | "You have saved": 3 bills at 10% on Growth | 3 × 2290 | $68.70 |

## Database

None.

## Functions

`_shared/platform-promo-money.ts`: `discountOffCents`, `afterDiscountsCents`, `couponMonthsForPaidBills`, `paidBillsCovered`, `carryOverMonths`, `formatUsdCents`. Used by `ensureCodeCoupon` and `carryPromoToNewProduct` (`_shared/platform-promo.ts`), `change-subscription-plan-v2` (on `confirm`), and `apps/web/src/lib/promo-offer.ts` through the `@d247-promo/*` alias.

## Screens

The landing page plan prices, the card step campaign box and the plan picker show these numbers.

## Money and safety

Every row here ends on a real bill. Stripe works out the bill itself. Whether Stripe rounds a half cent up, and whether Stripe carries an oversized fixed discount over to the next bill, are **not yet proved against Stripe**. They are in the Stripe test-clock eval and on the QA report.

## Proof

| Statement | Proved by |
|---|---|
| 02.1–02.4, 02.6–02.8, 02.10 (math), every worked example | `evals/02-money.test.ts` (Vitest) |
| 02.2, 02.3, 02.6, 02.10 against a real Stripe bill | `evals/02-money-stripe.mjs` (Stripe test clock on the staging test account) |
| 02.5 | `evals/02-money-stripe.mjs` (source check: no other price math in apps/web) |
| 02.9, 02.11 | `evals/02-money-stripe.mjs` |
| 02.12 | `evals/coupon-length-agrees.test.ts` (Vitest, 122,808 cases) |
| Rows 5, 10, 11, 14 by hand | QA report |

## Not in this spec

Which code a signup gets (05). When a referral counts (03).
