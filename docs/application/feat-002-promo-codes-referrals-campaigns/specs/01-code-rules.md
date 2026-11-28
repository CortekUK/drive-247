# Spec 01 · Code rules and refusals

**Feature:** feat-002 · Promo codes, referrals and campaigns · **PRD stories:** 1, 2, 3, 5, 6, 7, 9, 19 · **Status:** Built (not deployed)

## What this covers

Whether a promo or referral code can be used, the words shown when it cannot, and the use limit. The discount's length is spec 02; which code wins when two meet is spec 05.

## Behaviour

- **01.1** A code is capital letters and digits with single dashes, up to 64 characters. Typed input is trimmed and uppercased first, so ` welcome20 ` is `WELCOME20`.
- **01.2** An unknown code is refused with `not_found`: "We don't recognise that code."
- **01.3** A code whose `expires_at` has passed is refused with `expired`: "That code has expired."
- **01.4** A switched-off code is refused with `inactive`: "That code is no longer active."
- **01.5** A code limited to plans is refused on any other plan with `plan_not_eligible`: "That code can't be used with this plan."
- **01.6** A code whose uses are all taken is refused with `maxed_out`: "That code has already been used as many times as it allows."
- **01.7** Uses are counted across every version of the code, so editing a code does not reset its count.
- **01.8** A limited code's use is **held** when the card step creates the subscription, under a per-code database lock (`hold_platform_promo_use`). Two card steps at the same moment on a 1-use code: one is held, the other is refused with `maxed_out`.
- **01.9** A hold counts toward the limit until that subscription's redemption is recorded, or for 120 minutes. A card step that is abandoned stops counting after 120 minutes and is never recorded as a use.
- **01.10** The same person asking again (a reload, a plan change) renews their own hold and is not counted twice.
- **01.11** A code with no limit takes no hold.
- **01.12** The public lookup allows 30 tries per visitor in 10 minutes; the 31st is refused with `rate_limited`.
- **01.13** Every refusal reason has its own sentence on the card step and the landing page (`promoRejectionText`), and an unknown reason reads "That code can't be used here."

## Worked examples

None (no money here; see spec 02).

## Database

- `platform_promo_holds` (`code`, `kind`, `auth_user_id`, `stripe_subscription_id`, `held_until`), unique on (`code`, `kind`, `auth_user_id`). RLS on, no policies: service role only.
- `hold_platform_promo_use(p_code, p_kind, p_user, p_max, p_hold_minutes)` returns boolean. `SECURITY DEFINER`, execute granted to `service_role` only. Takes `pg_advisory_xact_lock` on the code.
- Migration: `supabase/migrations/20261128120000_feat002_campaigns_and_code_holds.sql`.

## Functions

- `promo-code-lookup` (public): `{ code, planKey? }` → `{ valid: true, ...offer }` or `{ valid: false, reason }`.
- `signup-payment-intent-v2` (JWT): refuses with `PROMO_INVALID` and the reason; holds the use before creating the subscription and ties the hold to it after.
- `_shared/platform-promo.ts`: `findCode`, `checkCodeUsable`, `holdLimitedCodeUse`, `attachHoldSubscription`.

## Screens

The card step's "Promo or referral code" field shows the refusal sentence under the box.

## Money and safety

The hold stops a limited code being used more often than allowed. The lookup is rate-limited because it reveals which codes exist.

## Proof

| Statement | Proved by |
|---|---|
| 01.1–01.7, 01.12 | `evals/01-code-rules.mjs` |
| 01.8–01.11 | `evals/01-code-rules.mjs` (calls the database function directly) |
| 01.13 | QA report |

## Not in this spec

How long the discount lasts (02). A code typed during a campaign (05).
