# Spec 01 · The referral reward on the bill

**Feature:** feat-005 · Billing, subscriptions and add-ons · **PRD stories:** 1, 2, 3, 7, 8, 9 · **Status:** Built (being proved)

## What this covers

How a referrer's level becomes money off its own Stripe subscription: the referral engine puts exactly one reward coupon on it, swaps it when the level changes, takes it off at level 0, and records what it saved on each paid bill. How the reward meets other discounts is spec 02. Who counts as a referral is feat-002 spec 03.

## Behaviour

- **01.1** A referrer's level is the highest tier whose threshold its counted referrals reach. Defaults: 1 → 10%, 3 → 20%, 5 → 30% off. Tiers never add up.
- **01.2** The reward is a Stripe coupon with the id `d247-ref-tier-pct-{value}-{productId}` (for example `d247-ref-tier-pct-10-prod_X`), `duration: forever`, `applies_to.products = [the plan's product]`, metadata `d247_kind = referral_tier`. The same level on the same plan always reuses the same coupon.
- **01.3** After an engine run, a referrer with level > 0 has **exactly one** discount whose coupon id starts `d247-ref-tier-` on its live subscription, and it is the coupon for its level and its current plan product.
- **01.4** After an engine run, a referrer at level 0 has **no** tier discount.
- **01.5** Moving up a level (10% → 20%) replaces the tier discount in one subscription update. The 10% discount is gone after it.
- **01.6** Moving down (20% → 10%) or to 0 works the same way: the next bill uses the new level, or the full price.
- **01.7** Every other discount on the subscription is kept, by its existing `di_` id, in its existing order. The tier discount is put last.
- **01.8** Two tier discounts on one subscription (a bad state) become one after a run.
- **01.9** A run where nothing has changed makes no Stripe write.
- **01.10** After a plan change, the next run puts the coupon for the **new** plan's product, at the same level, and removes the old one.
- **01.11** The reward takes money off the plan line only. An add-on line or a usage charge on the same invoice is billed in full (`applies_to`).
- **01.12** A level change shows on the next invoice. An invoice already finalised is never changed.
- **01.13** For each paid invoice of the referrer since its first referral, the engine writes one `referral_savings` row with the sum of the tier discount lines on that invoice, in cents. One row per invoice, never two.
- **01.14** "Saved so far" on the referrer's Referrals page is the sum of its `referral_savings` rows.
- **01.15** The engine runs by itself every 15 minutes (production; on staging since 30 Nov 2026).
- **01.16** Every threshold, on the real subscription: 1 counted → 10%, 2 → 10%, 3 → 20%, 4 → 20%, 5 → 30%, 6 → 30%.
- **01.17** A referrer whose referrals are switched off by super admin gets no reward, whatever it has counted; its code is refused at checkout.
- **01.18** When the level changes, the referrer gets a notice in the portal and an email naming the new reward.
- **01.19** The referral link a person sees and shares opens the landing page of the place they are on: `{slug}.portal.drive-247.com` → `drive-247.com`, `{slug}.portal.ray2.drive-247.com` → `ray2.drive-247.com`, `{slug}.portal.staging.drive-247.com` → `staging.drive-247.com`, `{slug}.portal.localhost:3001` → `localhost:3002`. Super admin does the same from `admin.…`. Any other host keeps the server's link. (findings F5; `apps/portal/src/lib/referral-site-link.ts`, `apps/admin/lib/referral-site-link.ts`)
- **01.20** Switching referrals off for one operator, or for the whole programme, takes its reward off on the next engine run. (findings F12)
- **01.21** A referral that is the reverse of a live one (A referred B, so "B referred A") is refused: super admin's attach and claim approval say so in a sentence, and no other path creates it. (findings F3)
- **01.23** Custom reward levels set by super admin for one operator are used instead of the default; resetting goes back to the default.
- **01.24** Super admin giving an operator a new code makes the old code refused and the new one work.
- **01.25** A custom new-company discount for one operator is what its code gives.
- **01.26** A referral code works only while its owner is a customer: active, in its free trial, or payment due inside the grace window. Once the owner's subscription has ended (cancelled, never completed) the code is refused with `owner_not_subscribed`; the new company sees "That referral code isn't active right now." and signs up at the normal price. Nothing is deleted: when the owner subscribes again, the same code and link work again. Super admin's Referral Links shows such a code as "Paused · not subscribed". (Decided 30 Nov 2026, findings F14; `checkCodeUsable` in `_shared/platform-promo.ts`.)
- **01.27** A referred company that changes plan still counts.
- **01.28** When a visitor opens two referral links, the last one is remembered and credited. *(Ghulam to confirm, findings F15.)*
- **01.22** A claim is refused when it names the claiming company itself, a company that is already its referral, or a company it has already claimed and is still waiting on. Approving a company that is already this referrer's referral says exactly that. (findings F10)

## Worked examples

| # | Case | Working | Result |
|---|---|---|---|
| 1 | Growth, level 1 (10%) | $229.00 × 0.10 = $22.90 off | $206.10 |
| 2 | Growth, level 2 (20%) | $229.00 × 0.20 = $45.80 off | $183.20 |
| 3 | Growth, level 3 (30%) | $229.00 × 0.30 = $68.70 off | $160.30 |
| 4 | Starter, level 1 | $129.00 × 0.10 = $12.90 off | $116.10 |
| 5 | Scale, level 3 | $349.00 × 0.30 = $104.70 off | $244.30 |
| 6 | Saved so far: 2 Growth bills at 10%, then 1 at 20% | $22.90 + $22.90 + $45.80 | $91.60 |

## Database

`referral_savings` (feat-002): one row per paid invoice, `amount_off_cents` integer. No change.

## Functions

`referral-engine` (cron every 15 min, or super admin "Run now"): `reconcileTierOnSubscription` and `ensureTierCoupon` in `_shared/platform-promo.ts`, `planTierDiscounts` in `_shared/platform-promo-rules.ts`, savings in `recordSavings` (engine). No change in this slice.

## Screens

Portal, Billing → Referrals: level, the reward, "saved so far" (feat-002). No change.

## Money and safety

Puts a forever discount on a paying company's subscription. Guarded by: one deterministic coupon per level and plan, the list rebuilt from a fresh read on every run, other discounts kept by id.

## Proof

| Statement | Proved by |
|---|---|
| 01.1 | feat-002 `evals/03-referrals.mjs` (03.8) |
| 01.2–01.10, 01.12 | `evals/01-referral-reward.mjs` (real Stripe test subscription, through the staging proxy) |
| 01.11 | `evals/02-stacking-stripe.mjs` (an invoice with an add-on line) |
| 01.13 | `evals/01-referral-reward.mjs` (test clock: a paid invoice) |
| 01.16, 01.18, 01.20 | `evals/01-referral-reward-on-the-bill.mjs` |
| 01.17 | `evals/01-referral-reward-on-the-bill.mjs` (01.20) and feat-002 `evals/01-code-rules.mjs` (a switched-off code is refused) |
| 01.19 | `evals/01-referral-link-host.test.ts` and the QA report (seen on ray2 once pushed) |
| 01.21, 01.22 | `evals/01-referral-claims-and-links.mjs` |
| 01.14 | QA report (the page) |
| 01.15 | QA report (Ghulam's note; the cron is a project setting) |
| Worked examples | `evals/02-stacking.test.ts` (Vitest) and the QA report |

## Not in this spec

Who counts (feat-002 spec 03). The order with other discounts (spec 02). The emails and notices when a level changes (later slice: billing emails).
