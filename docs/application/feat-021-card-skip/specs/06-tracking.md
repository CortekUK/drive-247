# Spec 06 · Tracking and the Meta signal

**Feature:** feat-021 · **PRD:** the rules, "How we know it is working" · **Status:** Built (not deployed)

## Behaviour

- **06.1** Meta `StartTrial` fires only when a card is added: on a card-first signup as today, and for a skipper when they add the card later. Never on a skip.
- **06.2** A skipper's later `StartTrial` goes from the server (Conversions API) under the account's one trial id `<user>_trial`, so Meta never counts one account twice, with the fbc/fbp saved at signup and the UTMs as custom data.
- **06.3** A skip sends the custom event `TrialNoCard` (report only), from the pixel and the Conversions API under one id `<user>_trialnocard`.
- **06.4** The website keeps the ad's `utm_*` values for 90 days (cookie `d247_utm`) and sends them with the signup.
- **06.5** PostHog: `signup_card_skipped` (step, promo_code, UTMs, device) from the website; `card_added_later` (source: banner / email_day1 / email_day7 / email_day12 / email_day13 / publish / bryan, days since signup, promo_code, UTMs) and `card_reminder_email_sent` (day) from the server, on the person's account id. Server events go from production only.
- **06.6** Stripe: the subscription carries `d247_card_skipped: "true"` (spec 02) and `d247_card_added_at` (and where from) when the card is added.

## Worked examples

None (no money).

## Functions

`_shared/meta-conversions.ts` (`sendTrialNoCard`, `sendStartTrialLater`), `_shared/posthog-server.ts`, `signup-provision`, `platform-card`, `card-reminder-run`.

## Proof

| Statement | Proved by |
|---|---|
| 06.1–06.6 | `evals/06-tracking.test.ts` (source); QA report (Meta Events Manager test events, PostHog) |
