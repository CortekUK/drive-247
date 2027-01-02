# QA report · feat-048 · January offer: JAN20

**Checked by:** nobody yet · **Status:** 0 of 21 checked · **Evals:** 38/38 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://staging.drive-247.com (staging database, Stripe test mode) | 0 of 16 |
| 2. Staging look | https://staging.drive-247.com | 0 of 2 |
| 3. Production check | https://www.drive-247.com, live | 0 of 3 |

Ghulam said "relay to production" with the request on 2 Jan 2027 (Neema's January ads were waiting), so this went out before part 1 was done by a person. No ray branch was used: part 1 is done on the staging site. Nothing below is ticked by Claude. What a machine did look at on 2 Jan, on a local site with staging data: the bar, the hero line, the plan cards and the Turo page at 1440×900 and 390×844.

Later on 2 Jan Neema asked for two changes to the signup form (the heading with a line for renters, and the card step back as the last step). For those a machine looked at the first screen and the card step at seven sizes from 320×568 to 1440×900, and ran two real signups on the local site with staging data: one saved the test card at the card step, one pressed "Skip for now". That is what items 5 to 9 ask a person to do.

Every signup on the test site is in Stripe test mode: pay with `4242 4242 4242 4242`, any future date, any 3-digit code. Use a new email for each signup (`you+jan1@…`, `+jan2`, …).

**Before part 1:** production has "Skip for now" switched on, so the card step there has the "Skip for now" button. Staging has the switch off. In staging's super admin (https://admin.staging.drive-247.com) go to Settings → Signup → "Card step" and turn it on, so staging behaves like production. Item 14 turns it off again.

## Part 1 · Full check

### 1. The homepage on a computer

- **Why by hand:** PRD stories 1, 2, 3; spec 02.4, 02.5, screens.
- **Do:** Open `https://staging.drive-247.com` in a private window on a laptop. Read the top bar, the line under "Start your free trial", then scroll to the prices.
- **You should see:** The bar "January offer: 20% off your first 3 months. Ends Jan 31 →". Under the button, on one line: "14 days free. No card needed to start. Add one during your trial to get 20% off." Prices $103.20 / $183.20 / $279.20 with $129 / $229 / $349 crossed out. Under each price "20% off for your first 3 months. New accounts only. Ends Jan 31, 11:59pm ET." and then "14-day free trial. No card needed to start. Add one during your trial to get 20% off."
- **How to be sure:** Nowhere on the page says "No credit card required" or "No card needed" without the second sentence.
- [ ] Checked

### 2. The homepage on a phone

- **Why by hand:** Spec 02.4: two sentences, one line each, on a real phone.
- **Do:** Open the same address on an iPhone in Safari.
- **You should see:** Under the button, two centred lines: "14 days free. No card needed to start." and "Add one during your trial to get 20% off." Nothing cut off at the sides. The plan cards read as in item 1.
- [ ] Checked

### 3. The Turo alternative page on a computer

- **Why by hand:** PRD story 4; spec 02.6, screens.
- **Do:** Open `https://staging.drive-247.com/turo-alternative`. Read the line under the two main buttons, the first step under "Set up in a week, without stopping Turo.", and the small line at the very bottom, above the footer.
- **You should see:** The same January bar. Under the buttons: "14-day free trial. No card needed to start. Add one during your trial to get 20% off. Keep Turo running while you switch." Step 1: "Name your site and add your cars. No card needed to start. Add one during your trial to get 20% off." Bottom: "14-day free trial. No card needed to start. Add one during your trial to get 20% off. Turo fees: up to 30% per trip."
- [ ] Checked

### 4. The Turo page's bar that follows a phone's screen

- **Why by hand:** Spec 02.6: the sticky bar is small, and the sentence is long.
- **Do:** Open the Turo page on an iPhone and scroll down past the first screen.
- **You should see:** A white bar at the top: "14-day free trial" in bold, under it "No card needed to start. Add one during your trial to get 20% off." on two lines, and the "Start free trial" button beside it, not squeezed.
- [ ] Checked

### 5. The signup's first screen: the new heading and the line for renters

- **Why by hand:** PRD stories 5, 14; spec 04.9 to 04.12, a screen and a link.
- **Do:**
  1. On `https://staging.drive-247.com` press "Start free trial", on a laptop and on a phone.
  2. Read the heading and the line under it. Check nothing is cut off and the screen does not scroll.
  3. Press "Find one here".
  4. On the page that opens, press the Drive247 logo to go to the home page.
- **You should see:** The heading "Software to run your car rental business" (two lines on a phone). Under it: "Looking to rent a car? Find one here", with "Find one here" as a link. Three step lines at the bottom. The link opens "Find a rental car near you". Back on the home page the signup is closed.
- **How to be sure:** On the phone, the "Sign up" button and "Already have an account? Sign in" are on the screen without scrolling.
- [ ] Checked

### 6. Signing up and pressing "Skip for now" on the card step

- **Why by hand:** PRD stories 5, 16, 6; spec 04.2, 04.3, 04.6, 04.7. A flow through several screens; the evals read the code, they do not open a browser.
- **Do:** On a phone open `https://staging.drive-247.com`, press "Start free trial", type a name and a new email (`+jan1`), press "Sign up", then a business name, a city and a phone number, tick the terms and press "Create my workspace". On the card step read the screen from the top, then press "Skip for now, add a card later".
- **You should see:** The card step, with three step lines at the top and the third one lit. "Last step, [your first name]", "14 days free. $0 today.", then "Add your card to get 20% off your first 3 months.", then the button "Skip for now, add a card later", then the plan: Starter, $129 crossed out, $103.20/mo, "for 3 months", "JAN20 APPLIED". After Skip: the build screen, then the new portal. The strip at the top: "Trial ends [date] · 20% off saved", then "Add card".
- **How to be sure:** On the phone "Skip for now" is on the screen without scrolling, and so is "Start my 14-day free trial". You typed no code anywhere, and no card.
- [ ] Checked

### 7. Signing up and adding a card on the card step

- **Why by hand:** PRD stories 15, 8; spec 04.8. A card typed into Stripe's own form, which an eval cannot do.
- **Do:**
  1. Sign up again (`+jan2`) on Growth, as far as the card step.
  2. Type the test card and press "Start my 14-day free trial".
  3. In Stripe's **test** dashboard (UAE account) open the new customer's subscription.
- **You should see:** On the card step: Growth, $229 crossed out, $183.20/mo. Under the button: "No charge today. First payment on [signup day + 14]: $183.20." After the button: the build screen, then the portal, with no "Add card" strip. In Stripe: status Trialing, trial end on signup day + 14, a card as the default way to pay, one 20% coupon, no paid invoice.
- **How to be sure:** The date and the amount under the button are the same as the upcoming invoice in Stripe.
- [ ] Checked

### 8. The card step inside the Instagram or Facebook app

- **Why by hand:** Spec 04.6. Most people from a Meta ad open the signup inside the app, where the card step is a different screen. Only a real phone shows it.
- **Do:** Send yourself `https://staging.drive-247.com/?signup=start` in an Instagram or Facebook message, open it from the message on an iPhone, and sign up (`+jan3`) as far as the card step.
- **You should see:** "Last step, [name]", "14 days free. Cancel anytime.", "Add your card to get 20% off your first 3 months.", the plan with $103.20/mo, then "Pay with card", Apple Pay, and "Skip for now, add a card later". Nothing is cut off.
- [ ] Checked

### 9. The portal's Add card window says the offer, and the 20% is there after the card

- **Why by hand:** PRD stories 7, 8; spec 03.3, 03.6, 01.8. The evals prove this from the code, not with a real card.
- **Do:**
  1. In item 6's portal (the one that skipped) press "Add card". Read the window. Press "Pay with card" and read it again.
  2. Use the test card and save it.
  3. In Stripe's **test** dashboard (UAE account) open the new customer's subscription.
- **You should see:** "Choose how to pay", "Save a way to pay to keep your account and booking site. No charge until [date]." and under it "Add a card during your trial to get 20% off your first 3 months." The same line under "Add a card" on the card screen. After the card: "Card added. You're all set." In Stripe: status Trialing, the trial end unchanged (signup day + 14), one 20% coupon, metadata `promo: JAN20` and `d247_promo_code: JAN20`.
- **How to be sure:** The trial end in Stripe is the same date the strip showed before the card was added. On a phone the line is not cut off and the window still scrolls.
- [ ] Checked

### 10. The money, by hand

- **Why by hand:** Money. Spec 01, worked examples 1, 2, 3 and 4.
- **Do:**
  1. On a calculator: $129 × 0.8, $229 × 0.8, $349 × 0.8. Write the three answers down.
  2. Compare with the three prices on the homepage (item 1).
  3. On item 7's subscription in Stripe (Growth, with a card), open the upcoming invoice and read its total, and read the coupon's end date.
- **You should see:** $103.20, $183.20 and $279.20 on your calculator and on the page. The upcoming invoice: $183.20. The coupon ends after the 3rd payment and before the 4th (payments on signup day + 14, then one and two months later; the 4th is $229.00).
- **How to be sure:** Three numbers agree for Growth: yours, the page's, Stripe's.
- [ ] Checked

### 11. A reminder email, as received

- **Why by hand:** PRD story 9; spec 02.9. The evals build the words; nobody received the email.
- **Do:** Use item 6's signup (`+jan1`, a mailbox you can open, which skipped the card), and ask Claude to run the day 7 reminder for that test company on staging's clock. Open the email.
- **You should see:** Subject "You're halfway through your free trial". The last paragraph: "Add a card during your trial to get our January offer: 20% off your first 3 months." One "Add card" button, which signs you in to the portal with the card window open.
- [ ] Checked

### 12. The leave popup

- **Why by hand:** PRD story 11; spec 01.7, a screen.
- **Do:** Start another signup (`+jan4`), go as far as the card step, and press the close cross at the top (on a phone, press Back).
- **You should see:** "Your January price is saved until Sun, Jan 31", "20% off your first 3 months, plus 14 days free", "Email me a link to finish later" and "Continue now". "Continue now" goes back to the card step with nothing lost.
- [ ] Checked

### 13. Past 31 Jan 11:59pm Eastern the offer and the sentence are gone

- **Why by hand:** PRD story 13; spec 01.9, 02.7, the pages.
- **Do:** In a new private window open `https://staging.drive-247.com/?offer_now=2027-02-01T05:00:00Z` and then `https://staging.drive-247.com/turo-alternative?offer_now=2027-02-01T05:00:00Z` (the test clock works on the test sites only).
- **You should see:** No bar. Prices $129 / $229 / $349. Homepage, under the button: "14 days free · No credit card required"; under each price: "14-day free trial. No card needed to start." Turo page: "No card needed." in its four places. Then `?offer_now=2027-02-01T04:59:00Z` in another private window: the bar and the sentence are back.
- [ ] Checked

### 14. With "Skip for now" switched off, the sentence is not shown

- **Why by hand:** Spec 02.3, 02.6: the promise needs the skip.
- **Do:** In staging's super admin turn Settings → Signup → "Card step" off again. Wait a minute and reload the homepage and the Turo page in a private window.
- **You should see:** The bar and the January prices still there. Homepage plan cards: "14-day free trial, card required". Turo page: no "No card needed" at all. Leave the switch off (as staging was).
- [ ] Checked

### 15. With the switch off, the card step has no "Skip for now"

- **Why by hand:** Spec 04.7, 01.7: the button follows the switch; the price and the 20% line do not.
- **Do:** With the switch still off from item 14, start a signup on Growth (`+jan5`) and go on to the card step. Open "See payment schedule".
- **You should see:** No "Skip for now" button. "Add your card to get 20% off your first 3 months." is still there. The plan line: Growth, $229 crossed out, $183.20/mo, "for 3 months", "JAN20 APPLIED". At the bottom: "JAN20: 20% off your first 3 monthly payments when you add a card during your 14-day free trial. New accounts only. Sign up by Jan 31, 2027, 11:59pm ET." The schedule: three payments of $183.20 a month apart, then $229.
- [ ] Checked

### 16. Cancel every test subscription made here

- **Why by hand:** Test accounts must not be left running.
- **Do:** In Stripe's test dashboard cancel the subscriptions of `+jan1` to `+jan5`.
- [ ] Checked

## Part 2 · Staging look

### 17. The bar and the January prices on staging

- **Do:** During the relay, open `https://staging.drive-247.com`.
- **You should see:** The January bar and $183.20 for Growth.
- [ ] Checked

### 18. The signup's first screen on staging

- **Do:** During the relay of the signup changes, open `https://staging.drive-247.com/?signup=start`.
- **You should see:** "Software to run your car rental business", "Looking to rent a car? Find one here", and three step lines.
- [ ] Checked

## Part 3 · Production check

### 19. The two live pages

- **Why by hand:** Production is the only place the live switch and the live campaign meet.
- **Do:** Open `https://www.drive-247.com` and `https://www.drive-247.com/turo-alternative` on a laptop and on an iPhone.
- **You should see:** Items 1 to 4, word for word.
- [ ] Checked

### 20. One real signup with a team address that skips the card

- **Why by hand:** The live signup, the live code, the live card step and the live Add card window.
- **Do:** On an iPhone open `https://www.drive-247.com/?signup=start`. Take a screenshot of the first screen. Sign up with a team address (`@cortek.uk`, so it runs in team test mode) as far as the card step and take a screenshot. Press "Skip for now, add a card later", and in the new portal press "Add card". Take a screenshot of the window. Remove the test company when Neema has seen it.
- **You should see:** First screen: "Software to run your car rental business" and "Looking to rent a car? Find one here". Card step: "Add your card to get 20% off your first 3 months." and the "Skip for now, add a card later" button. Portal: the strip "Trial ends [date] · 20% off saved" and, in the window, "Add a card during your trial to get 20% off your first 3 months." Send Neema the time and the screenshots.
- [ ] Checked

### 21. One real signup with a team address that adds a card on the card step

- **Why by hand:** Saving a card at signup had not run on the live site since 21 December. Team test mode, so no real card and no real money.
- **Do:** Sign up again on `https://www.drive-247.com/?signup=start` with a second team address. On the card step type `4242 4242 4242 4242` and press "Start my 14-day free trial". Remove the test company when Neema has seen it.
- **You should see:** Under the button: "No charge today. First payment on [signup day + 14]: $103.20." Then the build screen and the portal, with no "Add card" strip.
- **How to be sure:** In Stripe's **test** dashboard the new subscription is Trialing with a card and a 20% coupon, and nothing was charged.
- [ ] Checked
