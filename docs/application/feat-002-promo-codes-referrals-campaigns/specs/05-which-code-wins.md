# Spec 05 · Which code wins

**Feature:** feat-002 · **PRD stories:** 30–33, 25 · **Status:** Built (not deployed)

## What this covers

The rule Ghulam decided on 27 Nov 2026, built in one place (`chooseSignupCode` in `_shared/platform-promo-money.ts`) and enforced by the server.

## Behaviour

- **05.1** A campaign is running and nothing else is in play: the signup gets the campaign's code.
- **05.2** A campaign is running and a referral is carried: the signup gets the campaign's code, and the subscription carries `d247_credit_referral_code_id`. The engine then records a referral for the referrer with `referee_discount_applied = false`.
- **05.3** A campaign is running and another (non-referral) code is typed or sent: refused with `campaign_applied`, "The campaign offer is already applied to your account." Typing the campaign's own code is not refused.
- **05.4** The public lookup refuses a typed non-referral code during a campaign with `campaign_applied`.
- **05.5** *(Decided by Ghulam, 29 Nov 2026: "when somebody comes in through a referral link the referral code is already there and it is read only.")* No campaign, a referral that came by link: the card step shows its code filled in and **read only**, with no Apply or Remove, and the line "<Referrer> invited you: <discount>. This code can't be changed." Another code is refused by the server too (`referral_locked`: "You came through a referral link, so its code is already applied and can't be changed."), so the referrer always keeps the credit. A referral code someone typed themselves (no link) is not locked. (Before: the card step asked "Use X instead?" and a typed code could replace the referral.)
- **05.6** The server makes the choice: the page sends the carried code as it is, and never decides a campaign itself.
- **05.7** A campaign ending while someone is on the card step: the next request has no campaign, and the price shown is the price the new subscription is created with.
- **05.8** During a campaign the card step shows no code field.

## Worked examples

| Campaign | Referral carried | Typed | Gets | Referrer credited |
|---|---|---|---|---|
| BF30 | none | none | BF30 | no |
| BF30 | SUNSET-4821 | none | BF30 | yes |
| BF30 | none | WELCOME20 | refused | no |
| BF30 | none | bf30 | BF30 | no |
| none | SUNSET-4821 | WELCOME20 | asks first | after yes: no |
| none | SUNSET-4821 | none | SUNSET-4821 | yes |

## Database

None.

## Functions

`signup-payment-intent-v2` (accepts `promoCode` and `referralCode`), `referral-engine` (credits from the subscription metadata), `promo-code-lookup`.

## Screens

The card step's code field, read only for a referral that came by link.

## Money and safety

One discount per new account, decided on the server.

## Proof

| Statement | Proved by |
|---|---|
| 05.1–05.3 (the rule) | `evals/02-money.test.ts` |
| 05.2, 05.3, 05.4, 05.6 on staging | `evals/05-which-code-wins.mjs` |
| 05.5 (the rule) | `evals/02-money.test.ts` ("referral link, typed another -> refused") |
| 05.5 on screen, 05.7, 05.8 | QA report |

## Not in this spec

Campaign set-up (04).
