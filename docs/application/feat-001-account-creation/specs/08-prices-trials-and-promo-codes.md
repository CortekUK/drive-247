# Spec 08 · Prices, trials and promo codes

**Feature:** feat-001 · Account creation and the account · **PRD stories:** 3 · **Status:** Draft · **Math spec**

## What this covers

What the card step shows and what Stripe charges: plan prices, the free trial, promo codes (BF30
and others), rounding, and changing plan with a code applied. The signup order change does not
touch this math; this spec records it so it can be proved.

## Behaviour

- 08.1 Money is in whole cents wherever it is stored or passed (`amount_cents`, coupon
  `amount_off`).
- 08.2 A plan's price on the landing page, on the card step and on the Stripe price is the same
  number, read from `signup_plans.amount_cents`.
- 08.3 With a trial, the card step shows $0.00 due today and nothing is charged at signup.
- 08.4 The first charge is on the day the trial ends (`trial_days` after signup) and is the plan
  price, less any discount still running.
- 08.5 BF30 takes 30% off each of the first 3 **paid** monthly bills. The trial is not one of
  them. The 4th paid bill is the full price.
- 08.6 A percentage discount is rounded to the cent, half up, on each bill. Since feat-002 it is
  the **discount** that is rounded and then taken off (`cents − round(cents × pct / 100)`, the one
  money module, `afterDiscountsCents`), which is how Stripe works out an invoice. Rounding the bill
  instead gave 1 cent more when the bill landed exactly on half a cent (row 7); no real plan price
  hits that. Stripe's own rounding must give the same cents; feat-002's eval 02.2 compares.
- 08.7 Codes are matched without regard to case or surrounding spaces (" bf30 " = BF30).
- 08.8 A code that does not exist, has ended (`expires_at`), or is not active is refused with a
  message, and the plan price shows without it.
- 08.9 A code limited to some plans (`restrict_signup_plan_keys`) is refused on any other plan.
- 08.10 Changing plan with a code applied keeps the code and works the discount out on the new
  plan's price.
- 08.11 Removing the code returns the full price.
- 08.12 *(Defect to fix)* The discount is worked out in two places: in the browser for display
  (`apps/web/src/lib/black-friday.ts`, `promo-offer.ts`) and on the server for Stripe
  (`_shared/platform-promo.ts`). The one place is `_shared/platform-promo-rules.ts`
  (`signupBill`); the card step shows the chosen plan's amount the server returns (`bill`). The
  browser keeps a preview only for prices the server has not been asked about yet (the pricing
  cards, the "Change plan" list), and that preview gives the same cents as the server for every
  worked example (08.18).
- 08.18 The browser's previews (`blackFridayCents`, `discountedPrice`) give the same whole cents as
  `promoBillCents` for every row, and never a fraction of a cent.
- 08.13 *(Defect to fix)* With a trial, the coupon is stretched by `floor(trialDays / 30)` months
  (`deferredCouponMonths`). Stripe counts a repeating coupon's months from the subscription start
  and stops at that end date, so a 60-day trial gets 4 discounted bills (row 13). The coupon length
  is instead the smallest whole number of months from signup that passes the last discounted bill
  (`couponMonthsFor`), so exactly 3 paid bills are discounted for every allowed trial length
  (08.5). *(Narrowed in review 1: a signup trial is at most 27 days, 08.19, so this holds for
  trials of 0 to 27 days.)*
- 08.14 Monthly bills keep the day of the first bill; in a month without that day, the bill falls on
  the month's last day (rows 14, 15).
- 08.15 A fixed discount takes whole dollars off and never takes a bill below $0.00 (rows 17, 18).
- 08.17 *(Decided by Ghulam, 29 Nov 2026.)* In his words: "The trial is always for 14 days. If the
  30% Black Friday discount and the trial overlap, the trial is part of the Black Friday offer:
  after the 14-day trial, the next three subscription cycles, the next three times the card is
  charged, are at 30% off." So a signup gets its trial, then exactly 3 discounted charges. A coupon
  counted from signup gives exactly 3 on every signup day only for trials of up to 27 days (28 or
  29 days with a signup on 29 or 30 November gave a 4th: 20 of 87,660 cases), so signup trials are
  capped at 27 days (08.19), and the sweep over trials of 0 to 27 days on every signup day passes.
- 08.19 A signup plan's free trial is at most 27 days. Super admin → Signup Plans refuses 28 or more
  with "A signup trial must be 27 days or fewer (1 to 27)." on the form, and `manage-signup-plans`
  (`set-trial`) refuses it too with the same words and `VALIDATION_FAILED`, so nothing can save it.
  (Review 1; capped at 27 after Ghulam's answer, 29 Nov 2026.)
- 08.20 During a free trial the portal never shows the list price as the first charge. The trial
  banner names the amount Stripe will actually take on the first bill (its upcoming invoice, so BF30
  shows $90.30, not $129), and names no amount while that is loading; only if Stripe cannot answer
  does it fall back to the plan's price. The "free trial is on" window says nothing has been charged
  and shows the first payment's date, not an amount. (28 Nov 2026, found testing review 1.)
- 08.16 A bill dated on the coupon's end date is not discounted. (This is how Stripe ends a
  repeating coupon; the QA report checks it on a Stripe test subscription.)

## Worked examples

Live staging plans (26 Nov 2026): Starter $129.00, Growth $229.00, Scale $349.00, 14-day trial.

| # | Case | Working (by hand) | Expected |
|---|---|---|---|
| 1 | Starter, no code | — | $129.00 a month |
| 2 | Starter + BF30 | $129.00 × 0.70 = $90.30 | Bills 1–3: $90.30, bill 4: $129.00 |
| 3 | Growth + BF30 | $229.00 × 0.70 = $160.30 | Bills 1–3: $160.30, bill 4: $229.00 |
| 4 | Scale + BF30 | $349.00 × 0.70 = $244.30 | Bills 1–3: $244.30, bill 4: $349.00 |
| 5 | Growth, 14-day trial, signup 26 Nov 2026 | 26 Nov + 14 days = 10 Dec | Today $0.00; 10 Dec $160.30 (BF30), 10 Jan $160.30, 10 Feb $160.30, 10 Mar $229.00 |
| 6 | Rounding, $99.99 + 30% | 9,999 × 0.70 = 6,999.3 → 6,999 | $69.99 |
| 7 | Rounding half, $0.05 + 30% | discount 5 × 0.30 = 1.5 → 2 (half up); 5 − 2 = 3 | $0.03 |
| 8 | 100% off, $129.00 | 12,900 × 0 = 0 | $0.00, never below 0 |
| 9 | ~~30-day trial + BF30, signup 26 Nov 2026~~ *withdrawn in review 1: trials are under 30 days* | First bill 26 Dec; bills 26 Dec, 26 Jan, 26 Feb discounted | 26 Dec, 26 Jan, 26 Feb: $160.30 (Growth); 26 Mar: $229.00 |
| 10 | Growth + BF30, changed to Scale | $349.00 × 0.70 = $244.30 | $244.30, not $160.30 |
| 11 | " bf30 " typed | trims and uppercases to BF30 | Same as row 3 |
| 12 | BF30 after 1 Dec 2026 04:59:59 UTC | expired | Refused; $229.00 |
| 13 | ~~60-day trial + BF30, signup 26 Nov 2026~~ *withdrawn in review 1* | 26 Nov + 60 days: 4 to 30 Nov, 31 in Dec (35), 25 in Jan (60) = 25 Jan | 25 Jan, 25 Feb, 25 Mar discounted; 25 Apr full price |
| 14 | No trial, signup 31 Jan 2027 (month end) | Bills keep day 31, or the month's last day | 31 Jan, 28 Feb, 31 Mar discounted; 30 Apr full price |
| 15 | ~~30-day trial, signup 30 Jan 2028 (leap year)~~ *withdrawn in review 1; row 19 keeps the leap day* | 30 Jan + 30 days: 1 to 31 Jan, 29 in Feb = 29 Feb | 29 Feb, 29 Mar, 29 Apr discounted; 29 May full price |
| 16 | ~~90-day trial, signup 26 Nov 2026~~ *withdrawn in review 1* | 4 + 31 + 31 + 24 = 90: 24 Feb 2027 | 24 Feb, 24 Mar, 24 Apr discounted; 24 May full price |
| 17 | $20 off (fixed), Starter | $129.00 − $20.00 = $109.00 | $109.00 |
| 18 | $200 off (fixed), Starter | $129.00 − $200.00 is below 0 | $0.00 |
| 19 | 29-day trial (the most allowed), signup 31 Jan 2028 (leap year) | 31 Jan + 29 days: 0 left in Jan, 29 in Feb = 29 Feb | 29 Feb, 29 Mar, 29 Apr discounted; 29 May full price |
| 20 | Trial of 30 days typed in Super admin | 30 is not under 30 | Refused: "A signup trial must be under 30 days (1 to 29)." |

## Database

None. `signup_plans` and `platform_promo_codes` are read, not changed.

## Functions

`signup-payment-intent-v2` returns `{ amountDueTodayCents, firstChargeCents, firstChargeAt,
discountedBills, fullPriceCents }` for the card step to show (08.12).

## Screens

`apps/web/src/components/onboarding/steps/payment-step.tsx` (design unchanged).

## Money and safety

This is real money. Every row above is run by Vitest, and the QA report redoes rows 2–5 and 9 on
a calculator against the card step, the Stripe test dashboard and the invoice.

## Proof

| Statement | Proved by |
|---|---|
| 08.1, 08.5, 08.6, 08.7, 08.13, 08.14, 08.15, 08.17 (rows 1–19) | `evals/08-prices-trials-and-promo-codes.test.ts` (Vitest) |
| 08.16 | QA report (only a real Stripe subscription shows where the coupon stops) |
| 08.19 (row 20) | `evals/08-prices-trials-and-promo-codes.mjs` (the function refuses 30) and `08-prices-trials-and-promo-codes.test.ts` (the form refuses 30, accepts 29); QA report (the form on screen) |
| 08.2, 08.3, 08.4, 08.8, 08.9, 08.10, 08.11, 08.12 | `evals/08-prices-trials-and-promo-codes.mjs` (staging, Stripe test mode) |
| 08.20 | QA report (the banner and the window on a new account's portal; the amount comes from Stripe's upcoming invoice via `get-subscription-details`) |
| Rows 2–5, 9 on the screen and invoice | QA report |

## Not in this spec

Apple Pay and Google Pay showing on a phone (QA report only).
