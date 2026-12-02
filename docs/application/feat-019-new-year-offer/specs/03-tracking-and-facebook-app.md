# Spec 03 · Tracking, the ad link, and the card step inside the Facebook app

**Feature:** feat-019 · **PRD stories:** 13–15 · **Status:** Built (not deployed)

## What this covers

PostHog's `promo_code`, the ad's UTMs and `?promo=`, and the "email me a link" option on the card
step inside Facebook, Instagram, Messenger or TikTok's own browser.

## Behaviour

- **03.1** `signup_opened`, `signup_account_created` and `signup_trial_started` carry `promo_code`.
- **03.2** `promo_code` is the code the server applied, once the card step has asked (BF30 for someone keeping it); before that the running campaign's (NEWYEAR20); else a carried code.
- **03.3** `?signup=start` takes only its own marker off the address; the ad's `utm_source`, `utm_medium`, `utm_campaign=newyear26` and `utm_content` (`ny_sal_offerfirst`, `ny_static_zero`) stay, as today.
- **03.4** `?promo=NEWYEAR20` from the ad is read like any code and is the campaign's own code, so it is never refused during the offer.
- **03.5** Inside an app's browser the card step's "Want to pay with Apple Pay?" box also offers "Email me a link to finish in Safari or on your computer" (Chrome on Android). It sends the 7-day finish-later link (carrying NEWYEAR20), says "Sent. Open the email in Safari or on your computer to finish.", and is tracked as `finish_later_requested` with `surface: in_app_browser`.

## Worked examples

None (no money).

## Database

None.

## Functions

None new: the button uses `signup-finish-later` (`send`), as the leave popup does.

## Screens

The card step's in-app box (`open-in-browser-panel.tsx`).

## Money and safety

The link carries a code the server re-checks when the signup continues.

## Proof

| Statement | Proved by |
|---|---|
| 03.1–03.5 | `evals/03-tracking-and-facebook-app.mjs` (source and staging lookup) |
| 03.3, 03.5 on a real phone | QA report |

## Not in this spec

The offer (01), the code choice (02).
