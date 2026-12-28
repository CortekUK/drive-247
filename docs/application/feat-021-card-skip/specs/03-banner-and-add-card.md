# Spec 03 · The banner and "Add card" in the portal

**Feature:** feat-021 · **PRD stories:** 3, 4, 5 · **Status:** Built (not deployed)

## What this covers

The banner on every portal page while there is no card, and the card form it opens.

## Behaviour

- **03.1** While the Drive247 subscription is `trialing` with no card and the trial has not ended (`needsCard`), every portal page shows: "Your free trial ends on [date] ([n] days left). Add a card to keep your account and booking site." with **Add card**. It cannot be dismissed. On v2 it is a strip across the very top of the page, end to end, above the sidebar and the search bar (Ghulam, 21 Dec 2026; `components/banners/trial-top-strip.tsx`); the trial countdown for someone with a card sits in the same place.
- **03.2** In the last 3 days it is amber and says "Your account closes on [date] ([n] days left). …". The usual trial countdown banner (which talks about charging the card) stands down while this one shows.
- **03.3** **Add card** opens a window with two screens: the choice (03.13), then Stripe's card fields for someone who picks a card. Both save to a setup intent from `platform-card` `start` (the subscription's own pending setup intent when still usable, else a new one for the same customer). The portal's address is registered with Stripe for Apple Pay on the way.
- **03.4** When Stripe says the card is saved, `platform-card` `finish` sets it as the default on **both** the Stripe customer and the subscription, writes the card to `tenant_subscriptions`, and never sends a trial end: the trial end date stays and the trial never restarts.
- **03.5** The discount on the subscription is left as it is: NEWYEAR20 for someone who signed up during the New Year offer (even after 31 Dec), BF30 for someone who kept it. Never both.
- **03.6** A card that is declined or fails 3-D Secure shows Stripe's message on the form; nothing is cancelled and the trial carries on with no card.
- **03.7** Only an admin of the company (or a super admin) can add the card; a setup intent from another customer is refused.
- **03.8** `?addCard=1&src=<source>` on any portal page opens the form (the emails' button lands there); the parameters are taken off the address first.
- **03.9** After the card is saved the window closes with "Card added. You're all set." (from Publish: "Card added. Your booking site is going live."). The "Your free trial is on" confirmation does not open for it as well.
- **03.10** On a phone (under 640px) the strip is one short line with no icon: "Trial ends [Jan 5] · [20]% off saved", then **Add card** as a small text link that always shows. In the last 3 days it starts "Account closes [Jan 5]". With no saved discount that part is left out (Ghulam, 22 Dec 2026; `noCardPhoneLine`). Computers keep 03.1's sentence and button.
- **03.11** Once a card is saved the strip is the trial countdown. On a phone (under 640px) it is one line too: "Trial ends [Jan 5], then [$103.20]", then **Manage** as a small text link, and the cross at the right end of the same line. On the last day it says "today"; until Stripe has answered, the amount is left out; a cancelled plan says "Cancelled · access ends [Jan 5]" (Hamza, 22 Dec 2026; `cardOnFilePhoneLine`). Computers keep the full sentence, the button and the cross.
- **03.12** iPhone Safari paints its status bar in the strip's colour, so on an iPhone only, the line's words sit higher in the strip, with about the same purple above and below them (Ghulam, 23 Dec 2026).
- **03.13** The window's first screen says "Choose how to pay" and "Save a way to pay to keep your account and booking site. No charge until [date]." (from Publish: "Save a way to pay and your booking site goes live. No charge until [date]."), with one button each, under each other: Google Pay, Apple Pay, **Pay with card**. A wallet opens its own sheet; **Pay with card** opens the card fields under the old heading, "Add a card", with **Other ways to pay** to go back (Ghulam, 24 Dec 2026).
- **03.14** A wallet the device can't run is left out (an Android phone has no Apple Pay). Someone whose wallet is still empty sees it too. **Pay with card** works from the start, with grey placeholders where the wallets will be. With no wallet at all, or if Stripe's buttons fail to load, the card fields open by themselves, with no way back to a choice of one.

## Worked examples

| # | Trial ends | Now | Banner |
|---|---|---|---|
| 1 | 17 Dec 12:00 | 3 Dec 12:00 | "ends on December 17 (14 days left)", blue |
| 2 | 17 Dec 12:00 | 14 Dec 12:01 | "closes on December 17 (3 days left)", amber |
| 3 | 17 Dec 12:00 | 16 Dec 13:00 | "closes on December 17 (1 day left)", amber |
| 4 | 17 Dec 12:00 | 17 Dec 12:01 | none (trial over) |
| 5 | card on file | any | none |

## Database

`tenant_subscriptions` card fields (existing).

## Functions

`platform-card` (`start`, `finish`, `preview`).

## Screens

`components/banners/sources/no-card-trial-banner.tsx`, `components/card-skip/add-card-host.tsx` (mounted in `(dashboard)/layout.tsx`; since 22 Dec 2026 a wider window with `components/shared/drive247-panel.tsx`, the panel of Bryan's call window, beside the form, and above it on a phone), `lib/card-skip.ts`.

## Money and safety

Saving a card charges nothing. The trial end date is never sent to Stripe, so it can't move. The discount is not touched.

## Proof

| Statement | Proved by |
|---|---|
| 03.1, 03.2 and every worked example | `evals/03-banner-and-add-card.test.ts` (Vitest: `needsCard`, `noCardBanner`) |
| 03.3–03.5, 03.7 | `evals/03-banner-and-add-card.test.ts` (source); `evals/staging.mjs` (a real card on staging: defaults, trial end, coupon) |
| 03.10, 03.11, 03.12 | `evals/03-banner-and-add-card.test.ts` (the words); QA report (how it looks on a phone) |
| 03.13, 03.14 | `evals/03-banner-and-add-card.test.ts` (words and rules); QA report (the buttons and the wallets' own sheets are Stripe's) |
| 03.6, 03.8, 03.9 | QA report (a declined test card; the emails' link; the messages after saving) |

## Not in this spec

Publish (04), emails (05), tracking (06).
