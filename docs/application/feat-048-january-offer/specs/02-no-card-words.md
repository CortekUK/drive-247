# Spec 02 · "No card needed to start. Add one during your trial to get 20% off."

**Feature:** feat-048 · January offer: JAN20 · **PRD stories:** 2, 3, 4, 9, 13 · **Status:** Built

## What this covers

The sentence Neema asked for on the homepage and the Turo alternative page wherever they said no
card is needed, when it shows and when it goes, and the offer line in the four "Add card" reminder
emails. The offer itself is spec 01.

## Behaviour

- **02.1** `campaignPercentOff(offer)` (`apps/web/src/lib/card-skip.ts`) is the running campaign's percent: the offer's `discountValue` when the offer is a campaign's and `discountType` is `percent`. It is null for no offer, for a referral link's offer (no campaign), for a fixed-amount offer, and for a value that is not above 0 and at most 100.
- **02.2** `noCardOfferLine(cardSkip, percent)` is "No card needed to start. Add one during your trial to get 20% off." with the campaign's percent in place of 20. It is null when "Skip for now" is off (`card_skip_enabled`) or there is no percent.
- **02.3** `trialLine(days, cardSkip, spot, percent)`: with card skip on and a percent, "14-day free trial. No card needed to start. Add one during your trial to get 20% off."; with card skip on and no percent, "14-day free trial. No card needed to start." as before; with card skip off, each spot's old "card required" words whatever the percent.
- **02.4** Homepage hero, under "Start your free trial": with card skip on and a campaign percent, "14 days free. No card needed to start. Add one during your trial to get 20% off." (two sentences, one line each on a phone). Otherwise "14 days free · No credit card required" as before.
- **02.5** Homepage plan cards: the trial line under each price is 02.3's, with the page's own offer.
- **02.6** Turo alternative page: with the sentence available, it replaces "No card needed." under the hero buttons, in step 1 and in the closing section, and it is the whole second line of the phone's sticky bar (in place of "No card needed. 0% commission."). Without it, all four read as before.
- **02.7** The percent and the switch are read on the server for each request, so the sentence goes by itself at the campaign's end (spec 01.9) and when card skip is switched off.
- **02.8** `offerLine("JAN20")` (`supabase/functions/_shared/card-skip.ts`) is "Add a card during your trial to get our January offer: 20% off your first 3 months."; any case and spacing of the code. NEWYEAR20 and BF30 keep their lines; any other code has none.
- **02.9** Each of the four reminder emails (day 1, 7, 12, 13) for a subscription whose `d247_promo_code` is JAN20 carries that line as its last paragraph; with no code there is no such paragraph.

## Worked examples

None (no money: the 20 shown is the campaign's own number, spec 01).

## Database

None.

## Functions

`card-reminder-run` (redeployed for `_shared/card-skip.ts`): unchanged inputs and outputs; the email's words gain 02.8's line.

## Screens

`apps/web`: `components/sections/hero.tsx` (`hero-offer-note`), `components/pricing/pricing-breakdown.tsx` and `plan-card.tsx` (`plan-trial-note`), `components/sections/pricing.tsx`, `app/(marketing)/page.tsx`, `app/(marketing)/turo-alternative/page.tsx`.

## Money and safety

Words only. The sentence promises a discount, so it is tied to the running campaign and the switch and cannot outlive either.

## Proof

| Statement | Proved by |
|---|---|
| 02.1, 02.2, 02.3, 02.8, 02.9 | `evals/02-no-card-words.test.ts` (Vitest) |
| 02.4, 02.5, 02.6, 02.7 | `evals/02-no-card-words.mjs` (source), QA report (the pages, a phone and a computer) |

## Not in this spec

The offer, its prices and its dates (01). The portal's no-card strip and the Add card window, which are feat-021's and unchanged.
