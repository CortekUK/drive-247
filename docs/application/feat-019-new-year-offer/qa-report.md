# QA report · feat-019 · New Year offer: NEWYEAR20

**Checked by:** Haris · **Status:** 1 of 10 checked · **Evals:** 22/22 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://ray1.drive-247.com (staging database, Stripe test mode) | 0 of 8 |
| 2. Staging look | https://staging.drive-247.com | 0 of 1 |
| 3. Production check | https://drive-247.com, live | 1 of 1 |

Every signup on the test sites is in Stripe test mode: pay with `4242 4242 4242 4242`, any future date, any 3-digit code. Use a new email for each signup (`hariszahid432+ny1@gmail.com`, `+ny2`, ...).

## Part 1 · Full check

### 1. The banner, the prices and the card step on an iPhone, in Safari

- **Why by hand:** PRD stories 1–4; spec 01.6, screens.
- **Do:**
  1. On an iPhone, open Safari in a private tab: `https://ray1.drive-247.com/?signup=start&promo=NEWYEAR20&utm_source=meta&utm_medium=paid_social&utm_campaign=newyear26&utm_content=ny_sal_offerfirst`.
  2. Close the signup and look at the top of the page and the pricing cards.
  3. Start the free trial on Growth, make the account, and stop at the card step.
- **You should see:** The bar "New Year offer: 20% off your first 3 months. Ends 31 Dec." No Black Friday anywhere. Pricing: $103.20 / $183.20 / $279.20 with $129 / $229 / $349 crossed out, and under each "20% off for your first 3 months. New accounts only. Ends 31 Dec, 11:59pm ET." (spec 01.10). Card step: "$0 today", "then ~~$229~~ $183.20/mo for 3 months, then $229", "No charge today. Your first payment is on [today + 14 days].", the headline and the fine print "… Ends 31 Dec 2026, 11:59pm ET."
- **How to be sure:** The words match the ad's fine print exactly.
- [ ] Checked

### 2. The same inside the Facebook app, with the email link

- **Why by hand:** PRD story 15; spec 03.5, a real app browser.
- **Do:**
  1. Send yourself the link from item 1 in Facebook Messenger and open it inside the Facebook app on the iPhone.
  2. Make a new account (`+ny2`) and reach the card step.
  3. Press "Email me a link to finish in Safari or on your computer".
  4. Open the email on your laptop and press its button.
- **You should see:** The banner and the 20% price as in item 1. After pressing: "Sent. Open the email in Safari or on your computer to finish." On the laptop the signup opens at the card step, signed in, with the $183.20 price.
- **How to be sure:** In PostHog, `finish_later_requested` with `surface = in_app_browser`.
- [ ] Checked

### 3. Stripe has NEWYEAR20 on the subscription and the customer, with the phone number

- **Why by hand:** PRD story 7; spec 01.9, Stripe's dashboard.
- **Do:** Finish item 1 with the test card. In Stripe's **test** dashboard (UAE account), open the new customer and its subscription.
- **You should see:** Customer metadata `promo: NEWYEAR20`, the phone number in the Phone field. Subscription metadata `promo: NEWYEAR20`, `d247_promo_code: NEWYEAR20`; a 20% coupon; status Trialing.
- [ ] Checked

### 4. The discount covers exactly 3 payments, then the full price (money, by hand)

- **Why by hand:** Money. Spec 01 worked example 4.
- **Do:**
  1. On a calculator: $229 × 0.8 = ? Write it down.
  2. On item 3's subscription, read the upcoming invoices / the coupon's "Duration" and end date.
- **You should see:** $183.20 on your calculator and on the first invoice. The coupon ends after the 3rd paid bill and before the 4th (signup today + 14 days, then two more months; the 4th bill is $229.00).
- [ ] Checked

### 5. Bryan's link for a no-card trial without BF30

- **Why by hand:** PRD story 11; spec 02.4.
- **Do:**
  1. Make an account (`+ny3`) through `https://ray1.drive-247.com/?signup=start`, reach the card step, close the tab without a card.
  2. Open `https://ray1.drive-247.com/?signup=start&promo=NEWYEAR20`, sign in as `+ny3`.
  3. Add the test card.
- **You should see:** The card step with $183.20 for 3 months; in Stripe test, the subscription carries NEWYEAR20.
- [ ] Checked

### 6. A Black Friday signup keeps BF30 (use a test copy)

- **Why by hand:** PRD story 9; spec 02.2. The eval proves it with a stand-in campaign; this checks it with BF30 itself.
- **Do:** Ask me (Haris) to make a test copy: a staging signup `+ny4` whose unfinished subscription carries BF30 (made during a 2-minute stand-in Black Friday on staging). Then open Bryan's link and sign in as `+ny4`.
- **You should see:** The card step keeps BF30: $160.30 for 3 months on Growth, not $183.20. NEWYEAR20 is not added. In Stripe test, one coupon only (30%).
- [ ] Checked

### 7. Past 31 Dec 11:59pm Eastern the offer is gone

- **Why by hand:** PRD story 8; spec 01.7, the page.
- **Do:** Open `https://ray1.drive-247.com/?offer_now=2027-01-01T05:00:00Z` (the test clock works on the test sites only) and start a signup to the card step (`+ny5`).
- **You should see:** No banner, normal prices, no 20% at the card step. Then `?offer_now=2027-01-01T04:59:00Z` in a new private tab: the banner is back.
- [ ] Checked

### 8. Cancel every test subscription made here

- **Why by hand:** The brief: "Cancel every test subscription in Stripe afterwards."
- **Do:** In Stripe's test dashboard, cancel the subscriptions of `+ny1` to `+ny5`.
- [ ] Checked

## Part 2 · Staging look

### 9. The banner and the card step on staging

- **Do:** During the relay, open `https://staging.drive-247.com`, start a signup to the card step.
- **You should see:** The New Year bar and $183.20 for Growth.
- [ ] Checked

## Part 3 · Production check

### 10. One real signup on drive-247.com with a team address

- **Why by hand:** The only place live Stripe and the real ad link meet.
- **Do:** Right after the relay, on an iPhone, open `https://drive-247.com/?signup=start&promo=NEWYEAR20&utm_source=meta&utm_medium=paid_social&utm_campaign=newyear26&utm_content=ny_static_zero` and sign up to the card step. Take a screenshot of the card step. If you add a card: with team test mode live (feat-016), a team address (`@cortek.uk`) and the 4242 card; without it, a real card is only saved, not charged, during the 14-day trial. Check the subscription in Stripe, then cancel it the same day.
- **You should see:** The New Year bar and "~~$229~~ $183.20/mo for 3 months, then $229". Send Neema: "NEWYEAR20 live", the time, and the screenshot.
- [x] Checked · Haris, 2 Dec 2026, on drive-247.com in Chrome on the laptop (not yet on an iPhone): the bar "New Year offer: 20% off your first 3 months. Ends 31 Dec."; the card step on Starter "$0 today", "then ~~$129~~ $103.20/mo for 3 months, then $129", first payment 16 December, the fine print "New accounts only. Ends 31 Dec 2026, 11:59pm ET.", and the timeline 16 Dec, 16 Jan, 16 Feb at $103.20 "with NEWYEAR20", 16 Mar $129. No card added. NEWYEAR20's live Stripe coupon `CTsVhnT4` now exists (made on first use).
