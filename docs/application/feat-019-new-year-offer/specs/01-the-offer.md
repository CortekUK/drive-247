# Spec 01 · The New Year offer: NEWYEAR20

**Feature:** feat-019 · **PRD stories:** 1–8 · **Status:** Built (not deployed)

## What this covers

The code, the campaign, the prices people see, when it starts and stops, and the words on the
banner, the card step and the leave popup. It runs on feat-002's campaign machinery
(`platform_site_offers`, `promo-code-lookup current_offer`, `signup-payment-intent-v2`), the same
way BF30 did; this feature adds the data and removes the last Black Friday words from the site.

## Behaviour

- **01.1** `NEWYEAR20` is a campaign code (`platform_promo_codes.kind = 'campaign'`): percent, 20, repeating, 3 months, no use limit, every plan, active, `expires_at` 2027-01-01 04:59:59 UTC (Thu 31 Dec 2026, 11:59:59pm Eastern).
- **01.2** The campaign "New Year 2026" is scheduled with code and leave offer code `NEWYEAR20`, from the moment the migration runs (never before 2026-12-01 05:00 UTC, so it can't overlap Black Friday) to the same end. Banner: "New Year offer: 20% off your first 3 months. Ends 31 Dec." Headline: "New Year offer: 20% off your first 3 months". Fine print: "20% off your first 3 monthly payments after the 14-day free trial. New accounts only. Ends 31 Dec 2026, 11:59pm ET."
- **01.3** The first 3 monthly payments are Starter $103.20, Growth $183.20, Scale $279.20 (was $129, $229, $349).
- **01.4** The Stripe coupon covers exactly the first 3 paid bills after the 14-day trial, for a signup on any day of the offer (`couponMonthsForPaidBills`, feat-002 02.6).
- **01.5** `current_offer` returns the campaign with code `NEWYEAR20`, its words and offer, and `leaveOfferCode = NEWYEAR20`.
- **01.6** The site shows the campaign's own words: the banner reads `bannerText`; the card step shows "$0 today", then "~~$229~~ $183.20/mo for 3 months, then $229", "No charge today. Your first payment is on [trial end date].", the headline and the fine print; the leave popup says "Your New Year price is saved until Thu 31 Dec", "20% off your first 3 months, plus 14 days free", with "Email me a link to finish later" (`campaignPopupWords`). No Black Friday words are left in the popup.
- **01.7** At 2027-01-01 05:00 UTC (midnight Eastern) there is no campaign: the banner goes, prices go back to normal, and the code is expired, so an old tab can't get it late.
- **01.8** The migration can run twice; it adds one code and one campaign.
- **01.9** The code is saved on the Stripe customer (`promo: NEWYEAR20`) and subscription (`promo`, `d247_promo_code`, `d247_promo_code_id`), and the phone number keeps going to Stripe's Phone field.
- **01.10** While a campaign runs, each plan card's offer line ends with the small print: "20% off for your first 3 months. New accounts only. Ends 31 Dec, 11:59pm ET." (`campaignCardSmallPrint`, from the campaign's end in Eastern time).

## Worked examples

| # | Case | Working | Result |
|---|---|---|---|
| 1 | Starter | 12900 − 12900 × 0.20 = 12900 − 2580 | $103.20 |
| 2 | Growth | 22900 − 4580 | $183.20 |
| 3 | Scale | 34900 − 6980 | $279.20 |
| 4 | Growth, signup 3 Dec, 14-day trial | bills 17 Dec, 17 Jan, 17 Feb at $183.20; 17 Mar $229.00 | saved 3 × $45.80 = $137.40 |
| 5 | Last moment | 31 Dec 11:59pm ET = 1 Jan 04:59 UTC | on |
| 6 | First moment after | 1 Jan 12:00am ET = 1 Jan 05:00 UTC | off |

## Database

Migration `20261202120000_new_year_newyear20.sql`: one row in `platform_promo_codes`, one in `platform_site_offers`. No schema change.

## Functions

None changed for this spec (feat-002's `promo-code-lookup` and `signup-payment-intent-v2` read the rows).

## Screens

drive-247.com banner; card step price line (`payment-step.tsx`, `trial-offer-price`); leave popup (`exit-offer-panel.tsx`, `campaignPopupWords` in `lib/campaign.ts`).

## Money and safety

The server alone decides the code (feat-002 spec 05). The code and the campaign end at the same moment.

## Proof

| Statement | Proved by |
|---|---|
| 01.1, 01.2, 01.5, 01.7, 01.8 | `evals/01-offer.mjs` (staging) |
| 01.3, 01.4 and every worked example | `evals/01-offer.test.ts` (Vitest) |
| 01.10 | `evals/01-offer.test.ts` (card small print), QA report (screens) |
| 01.6 | `evals/01-offer.test.ts` (popup words), `evals/01-offer.mjs` (source), QA report (screens) |
| 01.9 | `evals/01-offer.mjs` (source), QA report (Stripe dashboard) |

## Not in this spec

Which code someone who already started a signup gets (02). Tracking and the Facebook app (03).
