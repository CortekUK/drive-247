# Spec 03 · The portal's Add card window says the offer

**Feature:** feat-048 · January offer: JAN20 · **PRD stories:** 6, 7, 8 · **Status:** Built

## What this covers

Someone who presses "Skip for now" on the signup's card step (spec 04) adds the card later in the
portal's "Add card" window (feat-021 spec 03). From 21 Dec 2026 to 2 Jan 2027 the signup had no
card step, so this window was the only place a card was asked for. This spec adds the discount
wording to that window. How the card is saved and what it does to the subscription are
feat-021's and unchanged.

## Behaviour

- **03.1** `savedPercentOff(row, now)` (`apps/portal/src/lib/card-skip.ts`) is the percent-off discount saved on the company at signup (its newest `promo_code_redemptions` row): `{ percent, months }`. It is null with no row, for a fixed-amount discount, for a zero value, and once `discount_ends_at` has passed.
- **03.2** `addCardOfferLine({ percent: 20, months: 3 })` is "Add a card during your trial to get 20% off your first 3 months."; with no months it is "Add a card during your trial to get 20% off."; with no saved discount it is null.
- **03.3** The Add card window shows that line under its heading and description, on both screens ("Choose how to pay" and "Add a card"), in `data-testid="add-card-offer"`, while the company is on a live trial with no card (`needsCard`) and has a saved percent-off discount. It is not shown once a card is on file, after the trial has ended, or with no saved discount.
- **03.4** The no-card strip and the window read the saved discount through one reader (`useSignupDiscount`), so they cannot say different numbers. The strip's own words are unchanged: "Your 20% off for your first 3 months is saved." and, on a phone, "Trial ends Jan 16 · 20% off saved".
- **03.5** The window's other words are unchanged (feat-021 03.13): "Choose how to pay", "Save a way to pay to keep your account and booking site. No charge until January 16." and "Add a card", "Keep your account and booking site. No charge until January 16; your trial still ends then."
- **03.6** Saving the card is unchanged: `platform-card finish` sets the card and leaves the discount and the trial end as they are (spec 01.8).

## Worked examples

None (no money: the 20 and the 3 shown are the saved discount's own numbers, spec 01).

## Database

None. Read only: `promo_code_redemptions` (`discount_snapshot`, `discount_ends_at`), as the strip already did.

## Functions

None.

## Screens

`apps/portal`: `components/card-skip/add-card-host.tsx` (the line), `hooks/use-signup-discount.ts` (the one reader), `components/banners/sources/no-card-trial-banner.tsx` (now reads through it), `lib/card-skip.ts` (the words).

## Money and safety

Words only. The line promises a discount, so it is shown only from the discount actually saved on that company, and only while the card can still be added in the trial.

## Proof

| Statement | Proved by |
|---|---|
| 03.1, 03.2, 03.4 (the strip's words), 03.5 | `evals/03-add-card-window.test.ts` (Vitest) |
| 03.3, 03.4 (one reader), 03.6 | `evals/03-add-card-window.mjs` (source), QA report (the window on a phone and a computer, a real card on a test account) |

## Not in this spec

The offer (01). The website's sentence and the emails (02).
