# QA report · feat-048 · January offer: JAN20

**Checked by:** nobody yet · **Status:** 0 of 16 checked · **Evals:** 28/28 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://staging.drive-247.com (staging database, Stripe test mode) | 0 of 13 |
| 2. Staging look | https://staging.drive-247.com | 0 of 1 |
| 3. Production check | https://www.drive-247.com, live | 0 of 2 |

Ghulam said "relay to production" with the request on 2 Jan 2027 (Neema's January ads were waiting), so this went out before part 1 was done by a person. No ray branch was used: part 1 is done on the staging site. Nothing below is ticked by Claude. What a machine did look at on 2 Jan, on a local site with staging data: the bar, the hero line, the plan cards and the Turo page at 1440×900 and 390×844.

Every signup on the test site is in Stripe test mode: pay with `4242 4242 4242 4242`, any future date, any 3-digit code. Use a new email for each signup (`you+jan1@…`, `+jan2`, …).

**Before part 1:** production has "Skip for now" switched on, so a signup there has no card step: the card is added in the portal's Add card window. Staging has the switch off. In staging's super admin (https://admin.staging.drive-247.com) go to Settings → Signup → "Card step" and turn it on, so staging behaves like production. Item 11 turns it off again.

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

### 5. Signing up: two screens, no card

- **Why by hand:** PRD story 5; spec 01.13, a flow through several screens.
- **Do:** On `https://staging.drive-247.com` press "Start free trial", type a name and a new email (`+jan1`), press "Sign up", then type a business name and a city, tick the terms and press "Create my workspace".
- **You should see:** No card is asked for. After the build screen you are in the new portal. The strip at the top: "Your free trial ends on [date] (14 days left). Add a card to keep your account and booking site. Your 20% off for your first 3 months is saved." with "Add card".
- **How to be sure:** You typed no code anywhere, and no card.
- [ ] Checked

### 6. The card step: the Add card window says the offer, and the 20% is there after the card

- **Why by hand:** PRD stories 7, 8; spec 03.3, 03.6, 01.8. The evals prove this from the code, not with a real card.
- **Do:**
  1. In item 5's portal press "Add card". Read the window. Press "Pay with card" and read it again.
  2. Use the test card and save it.
  3. In Stripe's **test** dashboard (UAE account) open the new customer's subscription.
- **You should see:** "Choose how to pay", "Save a way to pay to keep your account and booking site. No charge until [date]." and under it "Add a card during your trial to get 20% off your first 3 months." The same line under "Add a card" on the card screen. After the card: "Card added. You're all set." In Stripe: status Trialing, the trial end unchanged (signup day + 14), one 20% coupon, metadata `promo: JAN20` and `d247_promo_code: JAN20`.
- **How to be sure:** The trial end in Stripe is the same date the strip showed before the card was added. On a phone the line is not cut off and the window still scrolls.
- [ ] Checked

### 7. The money, by hand

- **Why by hand:** Money. Spec 01, worked examples 1, 2, 3 and 4.
- **Do:**
  1. On a calculator: $129 × 0.8, $229 × 0.8, $349 × 0.8. Write the three answers down.
  2. Compare with the three prices on the homepage (item 1).
  3. On item 6's subscription in Stripe, open the upcoming invoice and read its total, and read the coupon's end date.
- **You should see:** $103.20, $183.20 and $279.20 on your calculator and on the page. The upcoming invoice: $183.20. The coupon ends after the 3rd payment and before the 4th (payments on signup day + 14, then one and two months later; the 4th is $229.00).
- **How to be sure:** Three numbers agree for Growth: yours, the page's, Stripe's.
- [ ] Checked

### 8. A reminder email, as received

- **Why by hand:** PRD story 9; spec 02.9. The evals build the words; nobody received the email.
- **Do:** Make a second signup (`+jan2`, a mailbox you can open), press Skip, and ask Claude to run the day 7 reminder for that test company on staging's clock. Open the email.
- **You should see:** Subject "You're halfway through your free trial". The last paragraph: "Add a card during your trial to get our January offer: 20% off your first 3 months." One "Add card" button, which signs you in to the portal with the card window open.
- [ ] Checked

### 9. The leave popup

- **Why by hand:** PRD story 11; spec 01.7, a screen.
- **Do:** Start a third signup (`+jan3`), type the name and email, and press the close cross at the top before finishing (on a phone, press Back).
- **You should see:** "Your January price is saved until Sun, Jan 31", "20% off your first 3 months, plus 14 days free", and "Email me a link to finish later".
- [ ] Checked

### 10. Past 31 Jan 11:59pm Eastern the offer and the sentence are gone

- **Why by hand:** PRD story 13; spec 01.9, 02.7, the pages.
- **Do:** In a new private window open `https://staging.drive-247.com/?offer_now=2027-02-01T05:00:00Z` and then `https://staging.drive-247.com/turo-alternative?offer_now=2027-02-01T05:00:00Z` (the test clock works on the test sites only).
- **You should see:** No bar. Prices $129 / $229 / $349. Homepage, under the button: "14 days free · No credit card required"; under each price: "14-day free trial. No card needed to start." Turo page: "No card needed." in its four places. Then `?offer_now=2027-02-01T04:59:00Z` in another private window: the bar and the sentence are back.
- [ ] Checked

### 11. With "Skip for now" switched off, the sentence is not shown

- **Why by hand:** Spec 02.3, 02.6: the promise needs the skip.
- **Do:** In staging's super admin turn Settings → Signup → "Card step" off again. Wait a minute and reload the homepage and the Turo page in a private window.
- **You should see:** The bar and the January prices still there. Homepage plan cards: "14-day free trial, card required". Turo page: no "No card needed" at all. Leave the switch off (as staging was).
- [ ] Checked

### 12. With the switch off, the signup's own card step shows the January price

- **Why by hand:** Spec 01.7: the signup's card step comes back whenever the switch is off.
- **Do:** With the switch still off from item 11, start a signup on Growth (`+jan4`) and go on to the card step. Open "See payment schedule".
- **You should see:** The plan line: Growth, $229 crossed out, $183.20/mo, "for 3 months", "JAN20 APPLIED". At the bottom: "JAN20: 20% off your first 3 monthly payments when you add a card during your 14-day free trial. New accounts only. Sign up by Jan 31, 2027, 11:59pm ET." The schedule: three payments of $183.20 a month apart, then $229.
- [ ] Checked

### 13. Cancel every test subscription made here

- **Why by hand:** Test accounts must not be left running.
- **Do:** In Stripe's test dashboard cancel the subscriptions of `+jan1` to `+jan4`.
- [ ] Checked

## Part 2 · Staging look

### 14. The bar and the January prices on staging

- **Do:** During the relay, open `https://staging.drive-247.com`.
- **You should see:** The January bar and $183.20 for Growth.
- [ ] Checked

## Part 3 · Production check

### 15. The two live pages

- **Why by hand:** Production is the only place the live switch and the live campaign meet.
- **Do:** Open `https://www.drive-247.com` and `https://www.drive-247.com/turo-alternative` on a laptop and on an iPhone.
- **You should see:** Items 1 to 4, word for word.
- [ ] Checked

### 16. One real signup with a team address, to the Add card window

- **Why by hand:** The live signup, the live code and the live card step.
- **Do:** On an iPhone open `https://www.drive-247.com/?signup=start`, sign up with a team address (`@cortek.uk`, so it runs in team test mode), and in the new portal press "Add card". Take a screenshot of the window. Remove the test company when Neema has seen it.
- **You should see:** The strip "Trial ends [date] · 20% off saved" and, in the window, "Add a card during your trial to get 20% off your first 3 months." Send Neema "JAN20 live", the time, and the screenshot.
- [ ] Checked
