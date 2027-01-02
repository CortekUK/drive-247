# Spec 01 · The January offer: JAN20

**Feature:** feat-048 · January offer: JAN20 · **PRD stories:** 1, 3, 5, 6, 8, 10, 11, 12, 13 · **Status:** Built

## What this covers

The code, the campaign, the prices people see, when it starts and stops, the words on the banner,
the card step and the leave popup, and how "applied when a card is added during the trial" holds.
It runs on feat-002's campaign machinery (`platform_site_offers`, `promo-code-lookup current_offer`,
`signup-payment-intent-v2`) exactly as NEWYEAR20 (feat-019) and BF30 did, and on feat-021's card
skip; this feature adds the data. No function changes for this spec.

## Behaviour

- **01.1** `JAN20` is a campaign code (`platform_promo_codes.kind = 'campaign'`): percent, 20, repeating, 3 months, no use limit, every plan, active, `expires_at` 2027-02-01 04:59:59 UTC (Sun 31 Jan 2027, 11:59:59pm Eastern).
- **01.2** The campaign "January 2027" is scheduled with code and leave offer code `JAN20`, from the moment the migration runs (never before 2027-01-01 05:00 UTC, so it can't overlap New Year) to the same end. Banner: "January offer: 20% off your first 3 months. Ends Jan 31." Headline: "January offer: 20% off your first 3 months". Fine print: "20% off your first 3 monthly payments when you add a card during your 14-day free trial. New accounts only. Sign up by Jan 31, 2027, 11:59pm ET."
- **01.3** The first 3 monthly payments are Starter $103.20, Growth $183.20, Scale $279.20 (was $129, $229, $349). Money is whole cents; the discount is rounded to the cent once, on the bill (`afterDiscountsCents`, the one money module).
- **01.4** The Stripe coupon covers exactly the first 3 paid bills after the 14-day trial, for a signup on any day of the offer (`couponMonthsForPaidBills`, feat-002 02.6).
- **01.5** `current_offer` returns the campaign with code `JAN20`, its words and offer (20, repeating, 3), and `leaveOfferCode = JAN20`.
- **01.6** A new signup whose subscription is made while the offer runs (`signup-payment-intent-v2`, called for every signup whether or not a card step is shown) gets JAN20 without typing it: a 14-day trial, code `JAN20`, the discounted bill, and the campaign's headline and fine print with it.
- **01.7** The signup's card step (spec 04) shows the code it is given: the plan line "~~$229~~ $183.20/mo", "for 3 months", "JAN20 APPLIED", and at the bottom "JAN20: " followed by the campaign's fine print. The banner reads the campaign's `bannerText`. The leave popup says "Your January price is saved until Sun, Jan 31" and "20% off your first 3 months, plus 14 days free" (`campaignPopupWords`).
- **01.8** The discount counts only once a card is added in the trial. The code is saved on the subscription when the card step opens; "Skip for now" keeps it there; adding a card later (`platform-card finish`) sets the card and leaves the discount and the trial end as they are (feat-021 03.4, 03.5). A subscription with no card is never billed: at the trial's end the account closes (feat-021), so no discounted bill exists without a card.
- **01.9** At 2027-02-01 05:00 UTC (midnight Eastern) there is no campaign: the banner goes, prices go back to normal, and the code is expired, so an old tab can't get it late. One minute earlier it is still on.
- **01.10** The migration can run twice; it adds one code and one campaign.
- **01.11** While the campaign runs, each plan card's offer line ends with the small print "New accounts only. Ends Jan 31, 11:59pm ET." (`campaignCardSmallPrint`, from the campaign's end in Eastern time).
- **01.12** Someone whose unfinished signup already holds NEWYEAR20 keeps it: the two are worth the same, and a tie keeps what they have (feat-019 02.3). Never both.
- **01.13** ~~With "Skip for now" on (production since 20 Dec 2026) the signup has two screens, "You" and "Your business", and no card step: as soon as the trial subscription is made the portal is built with no card (`skipCard`), with the code saved on the subscription. The card is added in the portal (spec 03).~~ Removed 2 Jan 2027 (Neema): the card step is the last step of signup again, with "Skip for now" on it. See spec 04.

## Worked examples

Worked by hand.

| # | Case | Working | Result |
|---|---|---|---|
| 1 | Starter | 12900 × 0.20 = 2580; 12900 − 2580 | $103.20 |
| 2 | Growth | 22900 × 0.20 = 4580; 22900 − 4580 | $183.20 |
| 3 | Scale | 34900 × 0.20 = 6980; 34900 − 6980 | $279.20 |
| 4 | Growth, signup 2 Jan with a card, 14-day trial | trial ends 16 Jan; bills 16 Jan, 16 Feb, 16 Mar at $183.20; 16 Apr $229.00 | saved 3 × $45.80 = $137.40 |
| 5 | Growth, signup 31 Jan (last day) with a card | trial ends 14 Feb; bills 14 Feb, 14 Mar, 14 Apr at $183.20; 14 May $229.00 | 3 discounted bills |
| 6 | Growth, signup 10 Jan, skips, adds a card 20 Jan | trial end stays 24 Jan; bills 24 Jan, 24 Feb, 24 Mar at $183.20; 24 Apr $229.00 | 3 discounted bills |
| 7 | Growth, signup 10 Jan, skips, never adds a card | trial ends 24 Jan, account closes, 0 bills | $0 charged, no discount used |
| 8 | Last moment | 31 Jan 11:59pm ET = 1 Feb 04:59 UTC | on |
| 9 | First moment after | 1 Feb 12:00am ET = 1 Feb 05:00 UTC | off |
| 10 | NEWYEAR20 kept vs JAN20, Growth | 3 × $45.80 = $137.40 vs 3 × $45.80 = $137.40 | tie: NEWYEAR20 kept |

## Database

Migration `20270102120000_january_jan20.sql`: one row in `platform_promo_codes`, one in `platform_site_offers`. No schema change.

## Functions

None changed (feat-002's `promo-code-lookup` and `signup-payment-intent-v2`, and feat-021's `signup-provision` and `platform-card`, read the rows).

## Screens

drive-247.com and /turo-alternative banner (`black-friday-banner.tsx`, the Turo page's `.announce`); plan cards (`pricing-breakdown.tsx`, `ta5-pricing.tsx`); card step (`payment-step.tsx`); leave popup (`exit-offer-panel.tsx`, `campaignPopupWords` in `lib/campaign.ts`); the portal's no-card strip (`no-card-trial-banner.tsx`: "Your 20% off for your first 3 months is saved.").

## Money and safety

The server alone decides the code (feat-002 spec 05). The code and the campaign end at the same moment. The discount can only ever reduce a bill, and a bill only exists once a card is on the subscription.

## Proof

| Statement | Proved by |
|---|---|
| 01.1, 01.2, 01.5, 01.9, 01.10 | `evals/01-the-offer.mjs` (staging) |
| 01.6 | `evals/01-the-offer.mjs` (a real signup's subscription on staging, Stripe test mode) |
| 01.3, 01.4, 01.12 and worked examples 1 to 6, 8 to 10 | `evals/01-the-offer.test.ts` (Vitest) |
| 01.7, 01.11 | `evals/01-the-offer.test.ts` (popup words, card small print), `evals/01-the-offer.mjs` (source), QA report (screens) |
| 01.8 and worked examples 6, 7 | `evals/01-the-offer.mjs` (source: the card is added without touching the discount or the trial end), feat-021's evals, QA report (Stripe dashboard) |

## Not in this spec

The "no card needed" sentence on the site and the reminder emails' offer line (02). The portal's Add card window (03).
