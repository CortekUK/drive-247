# QA report · feat-021 · "Skip for now" on the card step

**Checked by:** Haris (run by Claude in a real browser on ray1, 3 Dec 2026; screenshots on the Desktop, folder "feat-021 QA proof") · **Status:** 10 of 20 checked · **Evals:** 46/46 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://ray1.drive-247.com (staging database, Stripe test mode) | 10 of 18 |
| 2. Staging look | https://staging.drive-247.com | 0 of 1 |
| 3. Production check | https://drive-247.com, switch still OFF | 0 of 1 |

Every signup on the test sites is in Stripe test mode: card `4242 4242 4242 4242`, any future date, any CVC. A declined card: `4000 0000 0000 0002`. 3-D Secure that fails: `4000 0084 0000 1629`. Use a new email for each signup (`hariszahid432+cs1@gmail.com`, `+cs2`, ...). Meta: Events Manager → Test events, with the test code set on staging.

Super admin switch: **Settings → Signup → Card step → "Let new signups Skip for now"**.

## Part 1 · Full check (Neema's "How to test before switching it on")

### 1. Switch off: signup is exactly as today

- **Why by hand:** spec 01.2.
- **Do:** Switch OFF. Open `https://ray1.drive-247.com/?signup=start`, sign up (`+cs1`) to the card step.
- **You should see:** The card page as today: no "Skip for now", no "Your trial is free until" line. Add the test card: the portal is built as before.
- [x] Checked · 3 Dec: switch off, `+qa21off` card page had no "Skip for now" and no "free until" line; the 4242 card built the portal as before (screenshots 01, 04, 05, 06).

### 2. Switch on, iPhone Safari: Skip lands in the portal with the banner, no StartTrial

- **Why by hand:** specs 01.3–01.6, 02, 03.1, 06.1, 06.3; a real phone and Meta.
- **Do:**
  1. Switch ON. On an iPhone in Safari, open `https://ray1.drive-247.com/?signup=start&utm_source=meta&utm_campaign=qa_cardskip`.
  2. Sign up (`+cs2`) to the card step. Check the line above the form and the link under the button.
  3. Press "Skip for now, I'll add it later".
- **You should see:** "No charge today. Your trial is free until [date 14 days on]." above the form; the link under "Start my 14-day free trial". After pressing: no leave popup; the build screen starts with "Starting your free trial · No card needed today."; then the portal home with the banner "Your free trial ends on [date] (14 days left). Add a card…". In Meta's test events: **TrialNoCard, no StartTrial**. In PostHog: `signup_card_skipped` with `utm_source = meta`.
- **How to be sure:** In Stripe test, the subscription is `trialing`, no default payment method, metadata `d247_card_skipped: true`.
- [x] Checked (desktop Chrome, not an iPhone) · 3 Dec: `+qa21skip` card page showed "No charge today. Your trial is free until 17 December." and the link; Skip opened no leave popup; build screen "Starting your free trial · No card needed today"; portal banner "Your free trial ends on 17 December (14 days left)…" with Add card, no close. Stripe: trialing, no card, NEWYEAR20, `d247_card_skipped: true`; UTMs saved. Meta pixel: TrialNoCard sent, StartTrial not (pixel's own record). Server-side Meta can't send from staging (no CAPI token there). (07–14, 28–29)

### 3. The booking site is "Opening soon"; the owner can preview

- **Why by hand:** spec 04.1, 04.2.
- **Do:** Open the `+cs2` company's booking site in a private window. Then open the "Preview your booking site" link from the welcome email.
- **You should see:** "Opening soon" with the company name. The preview link shows the real site, and clicking around stays on it.
- [x] Checked · 3 Dec: public `/` and `/fleet` showed "QA Skip Rentals · Opening soon"; the welcome email's preview token showed the real site and it stayed on it; a wrong token showed Opening soon. (15–19)

### 4. Add a card from the banner: default card set, trial end unchanged, NEWYEAR20, StartTrial once

- **Why by hand:** specs 03.3–03.5, 04.4, 06.2, 06.5, 06.6; Stripe and Meta.
- **Do:** In the `+cs2` portal press **Add card** on the banner, add the test card.
- **You should see:** "Card added." The banner goes. In Stripe test: the card is the default on the **customer** and on the **subscription**; the trial end date is the same as before; the NEWYEAR20 coupon (while it runs) is still the only discount; metadata `d247_card_added_at`. In Meta: **StartTrial once**. In PostHog: `card_added_later` with `source = banner`. The booking site shows the real pages within a minute.
- [x] Checked · 3 Dec: card added from the banner, "Card added. You're all set."; Stripe: Visa 4242 default on the subscription, trial end unchanged (16 Dec 21:12:44 UTC), NEWYEAR20 the only discount, `d247_card_added_at` + source banner, next invoice $103.20; public site live again. (25–27) Found: the trial banner showed the list price $129 until reload; fixed.

### 5. Apple Pay on iPhone Safari and Google Pay on Android Chrome; neither in the Facebook app

- **Why by hand:** specs 01.5, 03.3; real devices.
- **Do:** A new skipper each (`+cs3` iPhone, `+cs4` Android). On the signup card step and on the portal's Add card form, check the wallet; complete one with it. Then open the signup link inside the Facebook app.
- **You should see:** Apple Pay (iPhone Safari) and Google Pay (Android Chrome) both complete. Inside the Facebook app neither shows, and the "Email me a link to finish in Safari or on your computer" option is there.
- [ ] Checked

### 6. Declined card and failed 3-D Secure keep the no-card trial

- **Why by hand:** spec 03.6.
- **Do:** In a skipper's portal, Add card with `4000 0000 0000 0002`, then with `4000 0084 0000 1629` (fail the challenge).
- **You should see:** Stripe's message on the form each time; the banner stays; in Stripe the subscription is still `trialing`, nothing cancelled.
- [x] Checked · 3 Dec: 4000 0000 0000 0002 → "Your card has been declined."; 4000 0084 0000 1629 with Fail → "We are unable to authenticate your payment method…"; Stripe still trialing, no card. (20–24)

### 7. Emails on days 1, 7, 12 and 13, and they stop once a card is added

- **Why by hand:** spec 05; real inboxes.
- **Do:** Ask Haris to run `card-reminder-run` with the test clock (`now`) for a `+cs5` skipper at day 1, 7, 12 and 13 (or a short trial). Press "Add card" in one of them on a phone. Then add the card and run day 13 again.
- **You should see:** Each email's subject and words as Neema wrote them, with the New Year line while NEWYEAR20 applies; the button signs you in and opens the card form; after the card, no more emails. In PostHog: `card_reminder_email_sent`.
- [x] Checked · 3 Dec: `+qa21mail` got all 4 with Neema's words and the New Year line; a repeat run sent nothing; the day-13 button signed in and opened the card form; after the card, the run found nobody (`checked: 0`); Stripe source `email_day13`. Found: sender was the company's address; fixed to support@drive-247.com (verified on `+qa21last`). (38–43) Found: on landing from the email the "Your free trial is on… nothing else to do" window also showed; fixed for no-card trials.

### 8. Publish without a card shows the card form, and publishes straight after

- **Why by hand:** spec 04.3.
- **Do:** In a new skipper's portal (`+cs6`), open Website and press "Publish your site".
- **You should see:** The card form: "Add a card to go live. No charge until [date]." Add the test card: the site is published in the same click and the public site shows the real pages. Closing the form instead publishes nothing.
- [x] Checked · 3 Dec: `+qa21pub` editor button "Publish your site" opened "Add a card to go live · No charge until 17 December"; closing it left the site on hold; adding 4242 published it and the public site went live. (30–37)

### 9. A test account with BF30 adds a card later: BF30 stays, NEWYEAR20 isn't added

- **Why by hand:** spec 02.8, 03.5; money.
- **Do:** Ask Haris for a staging skipper whose subscription carries BF30 (made during a stand-in Black Friday). Add the card from the banner.
- **You should see:** In Stripe test, one coupon only, BF30 (30%); the first 3 invoices are $160.30 on Growth (229 × 0.7, on a calculator).
- [ ] Checked

### 10. Admin shows the "No card" badge and days left; then cancel every test subscription

- **Why by hand:** spec 07; and the brief: "Cancel every test subscription in Stripe afterwards."
- **Do:** Super admin → Retention → Signups. Find `+cs2` before its card and `+cs6`; press "No card, trial ends in the next 3 days". Then in Stripe test, cancel the subscriptions of `+cs1` to `+cs6`.
- **You should see:** "No card" and "[n] days left in the trial", "Skipped the card, portal live", and "Left at the card page" for someone who left without pressing Skip.
- [x] Checked (cancelling not done yet) · 3 Dec: "Skipped the card, portal live", "No card", "14 days left in the trial", "Left at the card page"; the 3-day filter showed the one account due (trial end moved for the test, then put back). (45–46) Test subscriptions `+qa21off`, `+qa21skip`, `+qa21pub`, `+qa21mail`, `+qa21last`, `+qa21left`, `+qa21off2` still to cancel.

### 13. The "Add a card" window's new look (Ghulam's video, 22 Dec 2026)

- **Where:** a portal on `ray2` whose trial has no card
- **Why by hand:** spec 03, a screen
- **Do:** Press **Add card** on the banner. Look on a computer.
- **You should see:** A wide window: the Drive247 logo and "Add a card" on a soft purple panel, the card form beside it. Nothing is cut off; on a short screen it scrolls.
- **How to be sure:** The words, the logo and the card fields can all be read without zooming.
- [x] Checked · Hamza · 22 Dec 2026 · on https://after-main-two.portal.ray2.drive-247.com
- **They said:** "Yes, looks right"

### 14. After adding a card, only one message (split from item 13, 22 Dec 2026)

- **Where:** a portal on `ray2` whose trial has no card
- **Why by hand:** spec 03.9, a screen
- **Do:** Press **Add card** on the banner and add the test card.
- **You should see:** "Card added. You're all set." No other window opens.
- **How to be sure:** The banner now says when the card will be charged, and the trial end date is the same as before.
- [x] Checked · Hamza · 22 Dec 2026 · on https://after-main-two.portal.ray2.drive-247.com
- **They said:** "Only "Card added""

### 15. The "Add a card" window on a phone (split from item 13, 22 Dec 2026)

- **Where:** a portal on `ray2` whose trial has no card, on a real phone
- **Why by hand:** spec 03, a screen
- **Do:** Press **Add card** on the banner, then **Pay with card**.
- **You should see:** The soft purple panel with the logo on top and the card form under it. Nothing is cut off, and the window scrolls if it is taller than the screen.
- **How to be sure:** Tap a card field: with the keyboard open you can still reach the **Add card** button.
- [ ] Checked

### 16. "Add a card" starts with a choice, on a computer (Ghulam's video, 24 Dec 2026)

- **Where:** a portal on `ray2` whose trial has no card, in Chrome
- **Why by hand:** spec 03.13, a screen; the wallet buttons are Stripe's
- **Do:** Press **Add card** on the banner. Press **Pay with card**, then **Other ways to pay**.
- **You should see:** "Choose how to pay", with Google Pay, Apple Pay and **Pay with card** under each other. **Pay with card** opens the card fields alone, and **Other ways to pay** brings the three buttons back.
- **How to be sure:** The date in "No charge until" is the day the trial ends.
- [ ] Checked

### 17. The choice on an iPhone, and Apple Pay

- **Where:** the same, in Safari on a real iPhone
- **Why by hand:** spec 03.13, a real device
- **Do:** Press **Add card**, then the Apple Pay button.
- **You should see:** Apple's own sheet opens. If it shows a price, it is in dollars, not AED. Close it: the three buttons are still there.
- **How to be sure:** Finish it with a card in Apple Wallet: "Card added. You're all set." Test mode charges nothing.
- [ ] Checked

### 18. The choice on an Android phone, and Google Pay

- **Where:** the same, in Chrome on a real Android phone
- **Why by hand:** spec 03.14, a real device
- **Do:** Press **Add card**, then the Google Pay button.
- **You should see:** Google Pay and **Pay with card** only, no Apple Pay. Google's own sheet opens.
- **How to be sure:** Finish it: "Card added. You're all set." Test mode charges nothing.
- [ ] Checked

### 19. The tour's booking site step, with no card

- **Where:** the portal of a test company with no card yet
- **Why by hand:** spec 04.8, a screen
- **Do:** Start the tour again from Help and press **Next** until "Booking site".
- **You should see:** "Your booking site is ready to set up", and that visitors see "Opening soon" until you add a card.
- **How to be sure:** On northwind, which is live, the same step still says "Your booking site is already live".
- [ ] Checked

### 20. The home page says one thing about the card

- **Where:** the landing page
- **Why by hand:** spec 01.8, a screen
- **Do:** Read the small line under **Start your free trial**, then the line at the prices.
- **You should see:** "No credit card required" at the top and "No card needed to start" at the prices.
- **How to be sure:** "Card required" is nowhere on the page, and a new signup is never asked for a card.
- [ ] Checked

## Part 2 · Staging look

### 11. Staging, switch off

- **Do:** During the relay, open `https://staging.drive-247.com`, sign up to the card step with the switch OFF.
- **You should see:** The card page as today.
- [ ] Checked

## Part 3 · Production check (switch stays OFF until Neema turns it on, Wed 9 Dec)

### 12. drive-247.com is unchanged with the switch off

- **Do:** Right after the relay, open drive-247.com and reach the card step (a team address).
- **You should see:** No "Skip for now". Send Neema by Tue 8 Dec: screenshots of the card page with the switch on (ray1), the portal banner, and Meta's test events showing TrialNoCard and no StartTrial on a skip.
- [ ] Checked
