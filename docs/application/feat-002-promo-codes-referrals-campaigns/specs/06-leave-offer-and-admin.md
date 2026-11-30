# Spec 06 · The leave offer, and the super admin changes

**Feature:** feat-002 · **PRD stories:** 1, 20, 29 · **Status:** Built (not deployed)

## What this covers

The code the leave offer gives, where it comes from, and the two super admin changes outside the Campaigns tab: the plan pick-list and the leave offer setting.

## Behaviour

- **06.1** The leave offer's code is `referral_program_settings.leave_offer_code` (default `WELCOME20`), set in Super admin → Promo codes → Settings. Empty means no code.
- **06.2** While a campaign runs, its own `leave_offer_code` wins when set.
- **06.3** `current_offer` returns the leave offer code only when that code is usable; otherwise `null`.
- **06.4** The leave offer panel's words come from the code ("Start your free trial today and get 20% off for your first 3 months", "Apply 20% off and continue").
- **06.5** "Email me a link to finish later" carries the campaign's code during a campaign, otherwise the leave offer code.
- **06.6** Saving a leave offer code that is not an active code is refused.
- **06.7** A code's plan limit is picked from the plans on sale (`list_signup_plans`), each shown with its name and price. A stored key that is no longer a plan is shown in red as "(not a plan)" and can be removed.
- **06.8** A sales agent can read campaigns and the plan list, but every action that changes money is refused with "Only a super admin can do that".
- **06.9** The leave offer's other rules are unchanged: once per person, never with a code applied, never while paying or after signup.

## Worked examples

None.

## Database

`referral_program_settings.leave_offer_code` (text, default `WELCOME20`, same pattern as a code).

## Functions

`admin-promo-codes`: `get_program_settings` (adds `leave_offer_code`), `update_program_settings` (`leaveOfferCode`), `list_signup_plans`.

## Screens

Super admin → Promo codes → Settings ("Leave offer code") and → Codes → the code dialog ("Only for these signup plans"). The card step's leave offer panel.

## Money and safety

A sales agent cannot change any discount.

## Proof

| Statement | Proved by |
|---|---|
| 06.1, 06.3, 06.6, 06.7 (list), 06.8 | `evals/06-leave-offer-and-admin.mjs` |
| 06.2, 06.4, 06.5, 06.7 (screen), 06.9 | QA report |

## Not in this spec

None.
