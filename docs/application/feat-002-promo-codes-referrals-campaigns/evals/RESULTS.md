# Eval results · feat-002-promo-codes-referrals-campaigns

**FAIL** · 47/53 statements proved · 135 checks · 2026-11-28 22:54 UTC

Run on staging by `npm run eval -- feat-002`, at commit `2cecddd5` on `hamza/feat-002/promo-codes-campaigns-referrals` (with uncommitted changes).
This file is written by the command. Do not edit it by hand.

| Statement | Result | Checks | Eval |
|---|---|---|---|
| 01.1 | pass | 1 | `01-code-rules.mjs` |
| 01.2 | pass | 1 | `01-code-rules.mjs` |
| 01.3 | pass | 1 | `01-code-rules.mjs` |
| 01.4 | pass | 1 | `01-code-rules.mjs` |
| 01.5 | pass | 1 | `01-code-rules.mjs` |
| 01.6 | pass | 1 | `01-code-rules.mjs` |
| 01.7 | pass | 1 | `01-code-rules.mjs` |
| 01.8 | pass | 1 | `01-code-rules.mjs` |
| 01.9 | pass | 1 | `01-code-rules.mjs` |
| 01.10 | pass | 1 | `01-code-rules.mjs` |
| 01.12 | pass | 1 | `01-code-rules.mjs` |
| 02.2 | FAIL | 8 | `02-money-stripe.mjs`, `02-money.test.ts` |
| 02.3 | FAIL | 3 | `02-money-stripe.mjs`, `02-money.test.ts` |
| 02.4 | pass | 2 | `02-money.test.ts` |
| 02.5 | pass | 1 | `02-money-stripe.mjs` |
| 02.6 | FAIL | 40 | `02-money-stripe.mjs`, `02-money.test.ts` |
| 02.7 | pass | 1 | `02-money.test.ts` |
| 02.10 | pass | 4 | `02-money-stripe.mjs`, `02-money.test.ts` |
| 02.12 | pass | 1 | `coupon-length-agrees.test.ts` |
| 03.1 | pass | 2 | `03-referrals.mjs`, `02-money.test.ts` |
| 03.2 | pass | 2 | `03-referrals.mjs`, `02-money.test.ts` |
| 03.3 | pass | 2 | `03-referrals.mjs`, `02-money.test.ts` |
| 03.4 | pass | 2 | `03-referrals.mjs`, `02-money.test.ts` |
| 03.5 | pass | 2 | `03-referrals.mjs`, `02-money.test.ts` |
| 03.6 | pass | 2 | `03-referrals.mjs`, `02-money.test.ts` |
| 03.7 | pass | 9 | `02-money.test.ts` |
| 03.8 | FAIL | 1 | `03-referrals.mjs` |
| 03.9 | pass | 1 | `03-referrals.mjs` |
| 03.10 | pass | 10 | `02-money.test.ts` |
| 03.11 | pass | 1 | `03-referrals.mjs` |
| 04.2 | pass | 1 | `04-campaigns.mjs` |
| 04.3 | pass | 2 | `04-campaigns.mjs`, `02-money.test.ts` |
| 04.4 | pass | 2 | `04-campaigns.mjs`, `02-money.test.ts` |
| 04.5 | pass | 1 | `04-campaigns.mjs` |
| 04.6 | pass | 2 | `04-campaigns.mjs`, `02-money.test.ts` |
| 04.7 | pass | 1 | `04-campaigns.mjs` |
| 04.9 | pass | 1 | `04-campaigns.mjs` |
| 04.11 | pass | 1 | `04-campaigns.mjs` |
| 04.12 | pass | 1 | `04-campaigns.mjs` |
| 04.13 | pass | 1 | `04-campaigns.mjs` |
| 04.14 | pass | 1 | `04-campaigns.mjs` |
| 05.1 | pass | 1 | `02-money.test.ts` |
| 05.2 | FAIL | 2 | `05-which-code-wins.mjs`, `02-money.test.ts` |
| 05.3 | pass | 3 | `05-which-code-wins.mjs`, `02-money.test.ts` |
| 05.4 | FAIL | 1 | `05-which-code-wins.mjs` |
| 05.5 | pass | 2 | `02-money.test.ts` |
| 05.6 | pass | 1 | `05-which-code-wins.mjs` |
| 05.7 | pass | 1 | `02-money.test.ts` |
| 06.1 | pass | 1 | `06-leave-offer-and-admin.mjs` |
| 06.3 | pass | 1 | `06-leave-offer-and-admin.mjs` |
| 06.6 | pass | 1 | `06-leave-offer-and-admin.mjs` |
| 06.7 | pass | 1 | `06-leave-offer-and-admin.mjs` |
| 06.8 | pass | 1 | `06-leave-offer-and-admin.mjs` |

## What failed

- **02.2** Stripe rounds 12.5% off $229.00 to $200.37 (half up), the same as the screen (`02-money-stripe.mjs`): Set STRIPE_SUBSCRIPTION_TEST_SECRET_KEY to a Stripe TEST key (sk_test_…)
- **02.3** A $150 fixed code on $129 makes a $0 bill and the next bill is full price (`02-money-stripe.mjs`): Set STRIPE_SUBSCRIPTION_TEST_SECRET_KEY to a Stripe TEST key (sk_test_…)
- **02.6** A 14-day trial from 1 Dec with a '3 months' code gives exactly 3 discounted bills (`02-money-stripe.mjs`): Set STRIPE_SUBSCRIPTION_TEST_SECRET_KEY to a Stripe TEST key (sk_test_…)
- **03.8** The engine counts the same companies (3 counted -> 20% tier) (`03-referrals.mjs`): counted: paid, paid-then-due, 100%: expected 3, got 0
- **05.4** During a campaign the lookup refuses another code with campaign_applied (`05-which-code-wins.mjs`): a real campaign (Black Friday 2026) is running on staging: run this eval when none is
- **05.2** The server credits a carried referral during a campaign (metadata + engine) (`05-which-code-wins.mjs`): set up
