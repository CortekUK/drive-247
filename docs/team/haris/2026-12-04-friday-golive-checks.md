# Go-live checks · "Skip for now" and the New Year offer

For Haris. Written Friday 4 Dec 2026. From Neema's go-live checks PDF (items 1 to 6).

## What changed

| # | Item | What was done |
|---|---|---|
| 1 | Prove skip creates the free trial on the real site | ray2 runs on Stripe **test** keys. Both ray2 skip tests on 3 Dec (14:47 and 17:34 UTC) made a 14-day trialing subscription in test mode, `cardSkipped: true` (`skip-test-62`, `ray2-skip-test-64` on staging). That is why live Stripe showed nothing. The phone test on www.drive-247.com is separate. |
| 2 | Offer bar: one button only | The bar's own "Start free trial" button is gone. The whole bar is the link and opens signup with NEWYEAR20. Text: "New Year offer: 20% off your first 3 months. Ends 31 Dec →"; on a phone the second line is "Ends 31 Dec →" (the arrow never sits alone). `bf_banner_clicked` now also carries `offer: "NEWYEAR20"`. The header is unchanged. |
| 2 | End of offer | The site offer `New Year 2026` ends `2027-01-01 04:59:59 UTC` = 31 Dec 11:59:59pm ET = 5am UK on 1 Jan. The landing page reads the running offer on every request (no cache), so the bar, the discounted prices and NEWYEAR20 at signup stop by themselves. |
| 3 | Pricing text follows the skip switch | `card_skip_enabled` on: every trial line says "14-day free trial. No card needed to start." Off: each spot keeps its old words. Read on the server with the page, so there is no flash. No new setting. |
| 4 | Test sites out of the live Meta pixel and PostHog | Browser pixel: loaded only on `drive-247.com` and `www.drive-247.com` (Meta's browser pixel has no test code). Conversions API: an event counts as live only from the production project and a signup made on those two hosts; anything else is sent with `META_CAPI_TEST_EVENT_CODE`, or not at all when no code is set. A card added later (from the portal) is judged by the signup page, not the portal. PostHog: every event carries `environment: "live"` or `"test"`. |
| 5 | Cancel test subscriptions in live Stripe | Done 4 Dec, cancelled immediately, nothing charged (no paid invoices): `sub_1UiIetQxk7lWkIyih8NbJwoR` (rayyanharis415, 2 Dec), `sub_1UfzqfQxk7lWkIyiEXMoBs65` (zharis606, 26 Nov), `sub_1Ufi2fQxk7lWkIyiKcQYokIq` (raxa3888, 25 Nov), `sub_1UezDnQxk7lWkIyiDWUTAITe` (ilyasghulam35+t1, 23 Nov). None was in our database. Done with a temporary function (dry run, then apply), deleted straight after. The NEWYEAR20 redemption the first one used is not given back by cancelling. |
| 6 | Skip event: where the visitor came from | `signup_card_skipped` already sent `utm_*`; it now also sends `fbclid` (from the saved ad click). |

Code: `apps/web/src/components/sections/black-friday-banner.tsx`, `lib/card-skip.ts` (`trialLine`), `components/pricing/plan-card.tsx`, `pricing-breakdown.tsx`, `sections/pricing.tsx`, `app/(marketing)/page.tsx`, `app/layout.tsx`, `lib/analytics.ts` (`LIVE_SITE_CHECK`), `lib/meta-tracking.ts` (`readFbclid`), `components/onboarding/onboarding-provider.tsx`, `supabase/functions/_shared/meta-conversions.ts` (`isLiveMetaSource`).

Edge functions redeployed (they share `meta-conversions.ts`): `signup-begin`, `signup-begin-oauth`, `signup-verify-otp`, `signup-provision`, `platform-card`. Before the deploy, production and staging were checked to run exactly `main` for all five.

## Checked

| Check | Result |
|---|---|
| Offer bar at 390px, 320px and desktop | One line on desktop; two lines on a phone, "Ends 31 Dec →" together |
| Tap the bar | Signup opens |
| Trial line, switch on and off, all three spots | Words as above |
| Live-site test for the pixel and PostHog | `drive-247.com`, `www.drive-247.com` live; `ray1.`, `staging.`, look-alike hosts test |
| `isLiveMetaSource` | Production + live host or no page: live. Production + ray1: test. Staging: always test |
| www.drive-247.com after the release (`800c3378`) | New bar on phone and desktop, old bar button gone, pixel loads, PostHog `environment: live`, trial line "card required" (switch is off) |
| The new staging build (`drive247-gh6ozcust-cortek.vercel.app`) | No pixel, no Facebook requests, PostHog `environment: test` |
| The five functions in production | Each bundle has the new code; each answers its normal validation error |

## Still to do

- `staging.drive-247.com` is pinned to an older deployment (moved last around 24 Nov) and does not follow `staging` builds, so it still shows the old pixel code. Not changed here.

- Staging needs `META_CAPI_TEST_EVENT_CODE` (Events Manager → Test events). Until then test sites send nothing to Meta.
- Item 1's phone test on www.drive-247.com: "Skip for now" only shows while `card_skip_enabled` is on, and it is off in production, so it cannot be pressed there yet. Needs the switch on for the test (Neema's call), a real iPhone and a real card for step 4.
