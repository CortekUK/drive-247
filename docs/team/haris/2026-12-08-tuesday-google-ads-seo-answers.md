# Google Ads and SEO · answers to Haris's list

For Haris, from Ghulam. Written Tuesday 8 Dec 2026, as the reply to his message "The Google Ads and SEO task list is built on our side". There is one answer per item, in his order. Every answer was checked on 8 Dec against production, the code on `main`, DNS and Google's own pages.

## First: none of this work is on GitHub yet

On 8 Dec no branch on GitHub had this work. `ray1` is at `30300944` (7 Dec) and is behind `main`. Production still lists the bare domain in robots.txt and sitemap.xml.

1. **Bring `main` into `ray1` first.** `main` has the Turo page and `apps/web/src/lib/google-ads.ts` (8 Dec). That file already has the Google tag, the variables `NEXT_PUBLIC_GOOGLE_ADS_ID` and `NEXT_PUBLIC_GOOGLE_ADS_TRIAL_LABEL`, and `trackGoogleTrialStarted`. It fires at both trial starts with the same event id as Meta's StartTrial. Add "Signup started" and enhanced conversions to this file. Do not add a second Google tag.
2. **Push to `ray1`**, so that I can see the work on ray1.drive-247.com before the relay.
3. **Check the dates in code too.** Two lines in `apps/web/src/lib/campaign.ts` on `main` still put the day first. They show on production now as "Thu 31 Dec" (leave offer) and "Ends 31 Dec, 11:59pm ET." (plan cards). If your branch already changes them, fine.

## 1a. Offer date format: yes, and the fine print too

The New Year row on production (`platform_site_offers`, "New Year 2026") has the old date order in two fields, not one:

| Field | Now | Change to |
|---|---|---|
| Banner text | New Year offer: 20% off your first 3 months. Ends 31 Dec. | New Year offer: 20% off your first 3 months. Ends Dec 31. |
| Fine print | 20% off your first 3 monthly payments after the 14-day free trial. New accounts only. Ends 31 Dec 2026, 11:59pm ET. | 20% off your first 3 monthly payments after the 14-day free trial. New accounts only. Ends Dec 31, 2026, 11:59pm ET. |

I make the change myself in super admin (Promo codes → Campaigns → New Year 2026 → Edit), on production and on staging. Staging has the same text. No SQL is needed. The offer bar still breaks the line correctly: `offerBarWords` cuts at the last ". ", so a phone shows "Ends Dec 31 →" on the second line.

## 1b. Domain redirect: yes to 308, on the same day www goes live

On 8 Dec `drive-247.com` answered **307** to `https://www.drive-247.com/`. But on production, robots.txt, sitemap.xml and the canonical tags still point at `https://drive-247.com/...`. A permanent redirect to www while the canonicals point at the bare domain sends Google two opposite signals.

So I change it to 308 on the day your www change reaches production, not before. I make the change in Vercel myself.

The address is `https://www.drive-247.com`, with https, not http (your message had http in two places).

## 2. Google Search Console: a domain property, verified by DNS

| Step | Who | Note |
|---|---|---|
| Add a **Domain** property for `drive-247.com` | Ghulam | It covers www, the bare domain, http and https in one property. |
| Verify it | Ghulam | DNS for drive-247.com is on Vercel (ns1/ns2.vercel-dns.com). There is no `google-site-verification` record today. I copy the TXT value from Search Console and add it in Vercel DNS. **No HTML tag is needed.** |
| Submit `https://www.drive-247.com/sitemap.xml` | Ghulam | After your www change is live, so that the sitemap lists www addresses. |
| Request indexing for `https://www.drive-247.com/turo-alternative` | Ghulam | Same day as the sitemap. |
| Link Search Console to Google Ads | Ghulam | |

A domain property also includes the tenant sites on `*.drive-247.com` (for example northwind.drive-247.com). Filter the reports to www when you only want the landing site.

## 3. Google tag IDs

I get the IDs from Google Ads and set them on Vercel `drive247-web` myself:

| Value | Vercel variable |
|---|---|
| Google Ads tag ID (AW-…) | `NEXT_PUBLIC_GOOGLE_ADS_ID`, already read by the code on `main` |
| "Trial started" label, primary | `NEXT_PUBLIC_GOOGLE_ADS_TRIAL_LABEL`, already read by the code on `main` |
| "Signup started" label, secondary | Tell me the variable name your branch reads |

I turn on "Enhanced conversions for web" for both. After that, one redeploy and one test signup, which I check in Tag Assistant.

These IDs are not secret: they show in the page source of every page. Chat is fine for these. Only the item 4 keys are secret, and they stay with me (see item 4).

## 4. "Became paying" back to Google

Your reason is right. Since 15 Jun 2026 the Google Ads API refuses offline click imports from new users (error `CUSTOMER_NOT_ALLOWLISTED_FOR_THIS_FEATURE`). The Data Manager API is now the way in ([Google Ads developer blog](https://developers.google.com/ads/blog/posts/2026/05/changes-to-offline-click-conversion)).

I do the Google side:

- In Google Ads: a conversion action "Became paying". Import → other data sources or CRMs → track conversions from clicks. Count "One", because a business becomes paying once. Set it as secondary for now.
- In Google Cloud (the company project): turn on the Data Manager API.

Two changes to your plan:

1. **The keys do not travel.** I put them into Supabase secrets on production myself. They never go to a password manager, to you or to chat. Send me the **secret names** your code reads. You do not need the values. Staging gets no Google secrets, so staging never sends a conversion to the live Ads account. Your code must skip the send, without an error, when the secrets are missing.
2. **A service account instead of a personal login, if your code can take it.** The Data Manager API accepts service accounts ([Google's setup guide](https://developers.google.com/data-manager/api/devguides/quickstart/set-up-access)). Its email is added as a user on the Google Ads account. A refresh token belongs to one person's Google login. It stops working if that person leaves, changes their password or loses access to the account. It also expires after 7 days while the OAuth app is in "Testing". If you keep OAuth, I set the OAuth consent screen to "In production" first.

## 5. Bryan's daily PDF

It is not made in our code. Bryan builds it from Stripe. We already write the fields he reads:

- on the subscription: `d247_card_funding` (Neema, 6 Dec, so that the PDF can flag prepaid cards), set in `signup-provision`.
- on the customer: `heard_about`, `fleet_size`, `city_state`, `phone`, from `stripeAttributionMetadata` in `supabase/functions/_shared/signup-attribution.ts`.

So add the source in that same function, on the Stripe customer, beside the others:

| Key | Values |
|---|---|
| `d247_source` | `google_ads`, `meta_ads`, `tiktok_ads`, `organic_search`, `referral`, `direct` |
| `d247_campaign` | the campaign name |
| `d247_landing` | the page they signed up on (a path, not a full URL; Stripe allows 500 characters for a value) |

When the keys are live, I give Bryan the three names for his Source column. He builds nothing else.

## 6. Neema's review of the new pages

Yes, send her the links. Keep every page noindex **and** out of the sitemap until she approves it. When she approves a page, it goes live and gets its links (footer, home page, blog), as you wrote.

I checked the facts the pages depend on (8 Dec):

| Claim | Result |
|---|---|
| Getaround closed its US business in February 2025 | True. Announced 11 Feb 2025, stopped 12 Feb 2025. This covered US car sharing and HyreCar. Europe continued ([SEC filing](https://www.sec.gov/Archives/edgar/data/1839608/000095017025018225/getr-ex99_1.htm)). |
| Turo has three plans from January 2026; hosts keep 70%, 80% or 90% | True for US hosts, with the plans available from 7 Jan 2026 ([Turo help](https://help.turo.com/en_us/earnings-plans-in-brief-us-hosts-ryy_U4gE9.md)). **Two things to add to the calculator:** Turo renamed them "earnings plans" on 31 Mar 2026, so use that name. Since 31 Mar 2026 a variable host share also applies in 9 cities: Austin, Dallas, Detroit, Las Vegas, Maui, Philadelphia, Phoenix, San Diego and Seattle. The calculator must say that its numbers do not cover those cities. |
| Turo quality standards for 2027 | True. The 5-star target goes to 67.5% on 4 Jan 2027 and 70% on 26 Apr 2027. The maintenance rate goes to 60% on 4 Jan 2027. Turo announces the third phase in January 2027 ([Turo help](https://help.turo.com/en_us/quality-standards-SJ10p9JEJl.md)). The guide needs an update then. |

Neema's rules from the Turo page brief apply to every page that names another company:

- The name in plain text only. No logo, colors or screenshots.
- Turo's fees as "up to 30%".
- Example figures labeled "Illustrative".
- A "not affiliated" line.

For HQ Rental Software, Fleetwire and 1Now, put an "as of" date on every price or feature claim. Keep the source links in the pull request.

**The Google Ads build sheet:** yes, please send it to me and to Neema.

## Who does what next

| # | Who | What |
|---|---|---|
| 1 | Haris | Bring `main` into `ray1` and push. Send the Vercel variable name for "Signup started" and the Supabase secret names for item 4. |
| 2 | Ghulam | Change the New Year text (banner and fine print) on production and staging. |
| 3 | Ghulam | Add the Search Console domain property and its TXT record in Vercel DNS. |
| 4 | Ghulam | Get the AW- ID and both labels, turn on enhanced conversions, set the Vercel variables, redeploy, then run one test signup. |
| 5 | Ghulam | Create the "Became paying" action, turn on the Data Manager API, create the service account (or OAuth), put the secrets in Supabase production. |
| 6 | Haris | Add the three source keys to the Stripe customer. Ghulam then tells Bryan. |
| 7 | Neema | Approve the new pages one by one. |
| 8 | Relay | Haris's www change reaches production. The same day: 308 in Vercel, submit the sitemap, request indexing for /turo-alternative. |

Keys and tokens are never kept in this folder.
