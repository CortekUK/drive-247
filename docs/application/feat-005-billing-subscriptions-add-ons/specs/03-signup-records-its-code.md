# Spec 03 · The signup records its code at once

**Feature:** feat-005 · Billing, subscriptions and add-ons · **PRD stories:** 9 · **Status:** Built (deployed to staging 30 Nov 2026)

## What this covers

A defect found on 30 Nov 2026: right after signing up with a code (BF30, or a referral), a company's Billing page showed the full price ($129, not $90.30) until the referral engine next ran, because only the engine wrote the record Billing reads. The fix records it during signup.

## Behaviour

- **03.1** When `signup-provision` has saved the company's subscription, it records the code the subscription was created with (`promo_code_redemptions`) within seconds, straight after it answers (24 Dec 2026: the person no longer waits for it).
- **03.2** It marks that subscription as scanned (`referral_subscription_scans`), so the engine does not look at it again.
- **03.3** A signup that came through a referral link during a campaign has its referral (`referrals`, `self_serve_checkout`) created at the same moment.
- **03.4** If recording fails, the signup still succeeds; the engine records it on its next run.
- **03.5** The engine and the signup use one function, `discoverRedemption` in `_shared/platform-promo.ts`. There is no second copy.
- **03.6** A signup with no code records nothing and still marks the subscription scanned.
- **03.7** Billing shows the discounted price on the company's first visit, with no engine run in between.

## Worked examples

None (the amounts are spec 02's).

## Database

None.

## Functions

`signup-provision`: step 7a', non-fatal, after the subscription row and tenant are saved. `referral-engine`: unchanged behaviour, now imports `discoverRedemption`.

## Screens

Portal Billing (`billing-v2/subscription-summary-v2.tsx`) reads the record through `tenant-referrals`.

## Money and safety

Display only: Stripe always charged the right amount. Writing the record twice is impossible (unique per code and tenant; the insert ignores a duplicate).

## Proof

| Statement | Proved by |
|---|---|
| 03.1–03.3, 03.6 | `evals/03-signup-records-its-code.mjs` (reads the records of a fresh signup) and a real signup on 30 Nov (+37, Hamza Fix Check: records at 14:11:03, referral to Hamza Ref Test) |
| 03.4 | Code reading (the call is inside try/catch), in the eval |
| 03.5 | `evals/03-signup-records-its-code.mjs` (source check) |
| 03.7 | QA report (seen on 30 Nov: Billing showed $160.30 for Growth straight after signup) |

## Not in this spec

The engine's other steps (spec 01).
