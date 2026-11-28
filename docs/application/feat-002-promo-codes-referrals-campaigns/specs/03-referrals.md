# Spec 03 · Referrals: when one counts, and the reward

**Feature:** feat-002 · **PRD stories:** 10–20 · **Status:** Built (not deployed)

## What this covers

When a referred company counts toward its referrer's level, what the referrer's page and super admin show for each one, and the staging change that lets referrals be tested at all. The reward math is spec 02, rows 19–20.

## Behaviour

- **03.1** A referred company counts only when its subscription is `active` or `past_due` **and** that subscription has a paid bill after the trial: an invoice with status `paid` and either `amount_paid > 0` or `billing_reason = 'subscription_cycle'` (decided 27 Nov 2026).
- **03.2** A company in its free trial (`trialing`) never counts, and shows as "In free trial, not counted yet" on the portal's Referrals page and in super admin.
- **03.3** A company that ends its trial without paying (`past_due`, nothing paid) does not count.
- **03.4** A company that has paid and then has a payment due (`past_due`) still counts.
- **03.5** A cancelled or unpaid company does not count, and shows "Not counted".
- **03.6** A company on a 100% code counts once its first renewal bill is paid, even though that bill is $0.
- **03.7** The referrer's level is the highest tier whose minimum is met by the counted companies. Levels are never added.
- **03.8** The engine works the level out again on every run, so the level goes up from the run after the first paid bill and down from the run after a cancellation. The reward changes from the referrer's next bill.
- **03.9** On the staging project only, test companies are in the engine's scope and see the Referrals page. This is decided from the project's own address (`includesTestTenants`), so production can never switch it on.
- **03.10** *(Decided by Ghulam, 29 Nov 2026: "if somebody comes after 3 months then they will be considered new, hence the referral code will be applied.")* A company that cancels and comes back **3 calendar months or more** after its last subscription ended counts as a **new company**: a referral or new-companies-only code works for it again. If it comes in by a referral link, that referral is recorded and its old one is voided ("came back 3 months or more after its subscription ended"), so it only ever counts for one referrer. A company back **sooner** is not new: such codes are refused ("for new Drive247 subscriptions only"), and it keeps its first referral, counting again from its next paid bill. The 3 months run from `ended_at`, else `canceled_at`, else the end of its last paid period (`newCompanyStatus` in `_shared/platform-promo-money.ts`).
- **03.11** The portal, super admin and the engine use the same count (`refereeStandings` / `countedReferees`).

## Worked examples

| Referrals | Their state | Counted | Level |
|---|---|---|---|
| 3 | paid, paid, in trial | 2 | 10% |
| 3 | paid, paid, paid | 3 | 20% |
| 3 | paid, paid, cancelled | 2 | 10% |
| 1 | trial ended, unpaid | 0 | none |

## Database

Reads `tenant_subscriptions` and `tenant_subscription_invoices` (`status`, `amount_paid`, `billing_reason`). No change.

## Functions

`referral-engine`, `tenant-referrals` (adds `standing` per referral), `admin-promo-codes` (`get_tenant_referral`, `list_referrals` add `standing`).

## Screens

Portal → Billing → Referrals: the badge per referral reads "Counts", "In free trial, not counted yet" or "Not counted". Super admin → Referral Links → an operator: the same badges.

## Money and safety

A referrer is no longer rewarded for a company that has paid nothing. Staging scope cannot leak to production.

## Proof

| Statement | Proved by |
|---|---|
| 03.1–03.7 (the rule) | `evals/02-money.test.ts` (Vitest rows) |
| 03.1–03.5, 03.8, 03.9, 03.11 on staging | `evals/03-referrals.mjs` |
| 03.2 on screen | QA report |
| 03.10 (the rule, the 3-month edges) | `evals/02-money.test.ts` ("a returning company is new again after 3 months") |
| 03.10 on staging (old referral voided, new one recorded) | QA report |

## Not in this spec

Credit during a campaign (05).
