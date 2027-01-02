# Spec 04 · The signup: the card step is back, and the first screen says who it is for

**Feature:** feat-048 · January offer: JAN20 · **PRD stories:** 5, 14, 15, 16 · **Status:** Built

## What this covers

Neema's two asks of 2 Jan 2027 on the signup form. One: the card step is the last step of signup
again, with the offer in words and "Skip for now" in sight. It had left signup on 21 Dec 2026
(Neema, 20 Dec, item 6), when the trial started with no card page. Two: the first screen's
heading says what Drive247 is, and a line under it sends someone looking to rent a car to the
Find a rental car page. How a card is saved and what a skip does on the server are feat-001's and
feat-021's and unchanged.

## Behaviour

- **04.1** `CARD_STEP_AT_SIGNUP` (`apps/web/src/lib/card-skip.ts`) is the one place that says whether the signup has a card step. It is `true`.
- **04.2** While it is true, after "Create my workspace" the signup shows the card step (`steps/payment-step.tsx`), not the "Starting your free trial…" loader, and it does not skip the card by itself: the person saves a card or presses "Skip for now".
- **04.3** While it is true the signup has three step lines, "You", "Your business" and "Card", and the card step is "Step 3 of 3: Card".
- **04.4** `cardStepOfferLine(offer)` (`apps/web/src/lib/card-skip.ts`) is the card step's offer sentence. For JAN20 (a campaign, 20 percent, repeating 3 months) it is "Add your card to get 20% off your first 3 months." One month, or a once-only discount, reads "your first month"; a discount with no end reads "Add your card to get 20% off." It is null with no offer, for a referral link's offer (not a campaign) and for a fixed-amount discount.
- **04.5** The sentence never says "now": the same 20% is there for someone who skips and adds a card later in the trial (spec 01.8, spec 03).
- **04.6** On a free-trial card step the sentence shows under "14 days free. $0 today." and above "Skip for now", in `data-testid="card-step-offer"`. It is not shown on a step that charges today (no trial). Inside the Facebook or Instagram app it shows on the choice screen, and not on the card form that opens from it.
- **04.7** "Skip for now, add a card later" (`data-testid="skip-card"`) shows above the card fields while the super-admin switch `card_skip_enabled` is on (feat-021 spec 01; on in production). Pressing it builds the portal with no card, with JAN20 saved on the subscription (spec 01.6).
- **04.8** Saving a card on the card step starts the 14-day trial with nothing charged. The subscription carries JAN20, so the first payment, on the day the trial ends, is the discounted one (Starter $103.20; worked examples in spec 01).
- **04.9** The first screen's heading is "Software to run your car rental business". It was "Let's get you on the road".
- **04.10** Under the heading: "Looking to rent a car? Find one here", where "Find one here" (`data-testid="signup-renter-link"`) is a link to `/find-a-car`, the Find a rental car page.
- **04.11** Pressing the link closes the signup before the page changes, so the signup does not open again by itself when that person next opens the home page in the same tab. It sends the PostHog event `signup_renter_link_clicked`.
- **04.12** The first screen still fits without scrolling on a phone and on a laptop, down to a 320×568 phone, where the heading is set smaller (20px) so it stays on two lines.
- **04.13** With `CARD_STEP_AT_SIGNUP` false the signup is as it was from 21 Dec 2026 to 2 Jan 2027: two step lines, the loader, and the card skipped by itself as soon as the trial subscription is made.

## Worked examples

None. The amounts on the card step are the server's (feat-001 spec 08, and spec 01's table here). The 20 and the 3 in the sentence are the running campaign's own numbers.

## Database

None.

## Functions

None changed. `signup-payment-intent-v2` makes the trial subscription with JAN20 (spec 01.6). `signup-provision` builds the portal after a card or a skip. It allows a skip whatever the switch says (since 21 Dec 2026), so the switch now only decides whether the button is shown.

## Screens

`apps/web`: `lib/card-skip.ts` (the switch and the sentence), `components/onboarding/onboarding-provider.tsx` (`isStartingTrial`, no automatic skip), `onboarding-screen.tsx` (the card step and its step lines), `steps/payment-step.tsx` (the sentence), `steps/account-step.tsx` (the heading and the link), `signup-ui.tsx` (`ScreenHead` takes a `titleClassName`), `lib/analytics.ts` (the event).

## Money and safety

The card step takes a card and charges nothing: a 14-day trial, first payment on the day it ends. What is charged then is decided by the server and Stripe, unchanged here. The sentence promises a discount, so it is built only from the offer the server put on this subscription.

## Proof

| Statement | Proved by |
|---|---|
| 04.1, 04.2, 04.3, 04.13 | `evals/04-signup-card-step.mjs` (source) |
| 04.4, 04.5 | `evals/04-signup-card-step.test.ts` (Vitest, the shipped words) |
| 04.6, 04.7 | `evals/04-signup-card-step.mjs` (source); QA report (the screen, on a phone and inside the Instagram app) |
| 04.8 | QA report (a real signup with the test card, and the Stripe dashboard). The server's part is spec 01.6's eval. An eval cannot type a card into Stripe's own form. |
| 04.9, 04.10, 04.11 | `evals/04-signup-card-step.mjs` (source); QA report (the link, pressed) |
| 04.12 | QA report (a person has to see it fit) |

## Not in this spec

The site's "no card needed" sentence (02). The portal's Add card window for someone who skipped (03). The offer itself (01).
