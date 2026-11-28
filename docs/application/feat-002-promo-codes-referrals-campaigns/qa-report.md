# QA report · feat-002 · Promo codes, referrals and campaigns

**Checked by:** Hamza · **Status:** 0 of 30 checked · **Evals:** money 78/78 in Vitest; the staging evals are written and not run yet (the migration and functions are not on staging)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | `ray2.drive-247.com`, `admin.ray2.drive-247.com`, `northwind.portal.ray2.drive-247.com` | 0 of 26 |
| 2. Staging look | the staging sites, after the relay reaches staging | 0 of 2 |
| 3. Production check | northwind, live | 0 of 2 |

**Before part 1:** the migration `20261128120000_feat002_campaigns_and_code_holds.sql` and `staging-seed.sql` are applied to staging, these functions are deployed to staging one at a time (`promo-code-lookup`, `signup-payment-intent-v2`, `referral-engine`, `tenant-referrals`, `admin-promo-codes`, `change-subscription-plan-v2`), and ray2 is pushed. Logins are in `.staging-credentials.local`. Test card `4242 4242 4242 4242`. Signup emails `hamza.shafique12123+N@gmail.com`. Check each screen on an iPhone and an Android phone first, then a laptop.

## Part 1 · Full check

### 1. A typed code, lower case with spaces

- **Why by hand:** PRD story 2; spec 01.1 on screen.
- **Do:** 1. Start a signup on ray2, pick Growth, reach the card step. 2. Open "Have a code?" and type `  welcome20 `. 3. Apply.
- **You should see:** WELCOME20 in the box with Remove, and the timeline showing $183.20 for 3 months, then $229.
- **How to be sure:** On a calculator: 229 × 0.8 = 183.20.
- [ ] Checked

### 2. Every refusal has its own sentence

- **Why by hand:** spec 01.13.
- **Do:** On the card step, try in turn: `NOPE123`, an expired code, a switched-off code, a Starter-only code on Growth, DRIVE20 after it has been used once.
- **You should see:** "We don't recognise that code.", "That code has expired.", "That code is no longer active.", "That code can't be used with this plan.", "That code has already been used as many times as it allows." The price stays $229.
- **How to be sure:** You can still finish signup at full price after each one.
- [ ] Checked

### 3. Two people at once on a 1-use code

- **Why by hand:** suspicion 1, spec 01.8, real browsers.
- **Do:** 1. In super admin create a code `ONEUSE-T` with Maximum uses 1. 2. On two phones, two different signups, reach the card step and apply it within a few seconds of each other.
- **You should see:** One gets the discount; the other sees "That code has already been used as many times as it allows."
- **How to be sure:** Super admin → Codes shows ONEUSE-T used at most 1 after Sync now.
- [ ] Checked

### 4. An abandoned card step does not use a code

- **Why by hand:** brief §8.
- **Do:** Apply ONEUSE-T, close the tab without entering a card. Wait 2 hours (or ask for the hold to be expired), then use it on another signup.
- **You should see:** The second signup gets it.
- [ ] Checked

### 5. The money by hand: one percent code (spec 02, rows 1–6)

- **Why by hand:** money math, spec 02.
- **Do:** Redo rows 5 (BF30 on all three plans) and 4 (20% on Starter) on a calculator. Compare with the landing page prices, the card step and the first invoice in Stripe's test dashboard.
- **You should see:** Starter $90.30, Growth $160.30, Scale $244.30; Starter $103.20.
- **How to be sure:** Write down three numbers per row: yours, the screen's, the bill's.
- [ ] Checked

### 6. The money by hand: two discounts (spec 02, row 10)

- **Why by hand:** money math, stacking.
- **Do:** Work out $229 × 0.70 × 0.70 by hand. Find a referrer on Growth with a BF30 discount and the 30% tier on staging (or set one up with Sync now), and read its next invoice.
- **You should see:** $112.21, not $91.60.
- [ ] Checked

### 7. The money by hand: rounding (spec 02, row 11)

- **Why by hand:** money math, a half cent.
- **Do:** Create a code `HALF125` for 12.5% once. Apply on Growth. Work out 229 × 0.875.
- **You should see:** $200.375 by hand, $200.37 on the card step and on the invoice.
- **How to be sure:** All three agree to the cent; if Stripe shows $200.38, this item fails.
- [ ] Checked

### 8. The bills over time with a test clock (spec 02, row 14)

- **Why by hand:** not covered until `evals/02-money-stripe.mjs` runs with a Stripe key.
- **Do:** Run `npm run eval -- feat-002 02` with `STRIPE_SUBSCRIPTION_TEST_SECRET_KEY` set.
- **You should see:** 02.2, 02.3 and 02.6 proved: $200.37; $0 then $129; three bills at $160.30 then $229.
- [ ] Checked

### 9. A fixed code bigger than the plan

- **Why by hand:** suspicion 8.
- **Do:** Create `BIG150`, $150 off once. Sign up on Starter with it.
- **You should see:** The card step says $0.00 for the first bill. The next bill in Stripe is $129.
- [ ] Checked

### 10. A plan change keeps the discount

- **Why by hand:** suspicion 3, spec 02.10; Stripe's hosted confirm page.
- **Do:** 1. A company that joined with WELCOME20 on Starter. 2. In the portal Billing, switch to Growth and confirm on Stripe's page. 3. Come back to Billing.
- **You should see:** In Stripe, the subscription has a WELCOME20 discount for the Growth product, for the months that were left. The next bill is $183.20.
- **How to be sure:** The discount on the subscription names WELCOME20 and its end date is after the last discounted bill.
- [ ] Checked

### 11. A referral link opens with the banner

- **Why by hand:** PRD story 11, a screen.
- **Do:** Open `ray2.drive-247.com/r/<a staging referral code>` on a phone, inside Instagram's browser if you can.
- **You should see:** The pricing section with "<Company> invited you: 20% off for your first 3 months." and discounted prices. It fits a 360-wide screen.
- [ ] Checked

### 12. A referred company in its trial is not counted yet

- **Why by hand:** spec 03.2 on screen.
- **Do:** Sign up by a referral link. In super admin press Sync now. Open the referrer's Referrals page in the portal.
- **You should see:** The new company with "In free trial, not counted yet". The referrer's level has not changed.
- [ ] Checked

### 13. It counts after its first paid bill

- **Why by hand:** spec 03.1, 03.8; needs a test clock or a 0-day trial plan.
- **Do:** Move that company past its trial (Stripe test clock, or give the email a 0-day trial before signing up). Pay the first bill. Sync now.
- **You should see:** "Counts", the referrer's level goes to 10%, a portal notice and an email, once.
- [ ] Checked

### 14. A referred company cancels

- **Why by hand:** PRD story 15.
- **Do:** Cancel the referred company. Sync now.
- **You should see:** "Not counted"; the referrer's reward pauses and the notice says so.
- [ ] Checked

### 15. Referral during a campaign still credits the referrer

- **Why by hand:** spec 05.2.
- **Do:** With Black Friday running (or a test campaign), sign up through a referral link.
- **You should see:** The card step shows the campaign price, not the referral's. After Sync now, the referrer lists the new company.
- [ ] Checked

### 16. A typed code during a campaign is refused

- **Why by hand:** spec 05.3, 05.8.
- **Do:** With a campaign running, reach the card step.
- **You should see:** No code field. On the landing page, `?promo=WELCOME20` still shows the campaign price.
- [ ] Checked

### 17. Replacing a referral asks first

- **Why by hand:** spec 05.5.
- **Do:** No campaign. Arrive by a referral link, reach the card step, type WELCOME20, Apply.
- **You should see:** "<Company> invited you: 20% off for your first 3 months. Use WELCOME20 instead? Only one code can be used, and the referral would no longer count." with "Use WELCOME20" and "Keep the referral". Keep changes nothing; Use applies WELCOME20.
- [ ] Checked

### 18. Create a campaign

- **Why by hand:** spec 04, a screen.
- **Do:** Super admin → Promo codes → Campaigns → New campaign. Fill it with a code, a start in 10 minutes and an end in 30, words. Schedule. Try saving with each field empty, and with the end before the start.
- **You should see:** Each refusal in words. Once saved: Scheduled, the time zone named next to the times. A dialog, no side sheet, no browser pop-up, no shadows.
- [ ] Checked

### 19. Overlapping campaigns are refused

- **Do:** Schedule a second campaign overlapping the first.
- **You should see:** "It overlaps "<name>". Only one campaign can run at a time."
- [ ] Checked

### 20. Before, during, after

- **Why by hand:** spec 04.10.
- **Do:** Open `ray2.drive-247.com/?offer_now=<one minute before the start>`, then during, then one minute after the end.
- **You should see:** No banner; the banner and the campaign prices; no banner again. On the card step, the campaign box only during.
- [ ] Checked

### 21. Stopped early

- **Do:** With a page open during the campaign, press Stop in super admin.
- **You should see:** The banner goes from the open page within a minute. Its code is refused from that moment.
- [ ] Checked

### 22. The campaign ends on the card step

- **Do:** Reach the card step one minute before the end. Wait past it. Enter the card.
- **You should see:** The signup carries on; the price shown is the price on the Stripe invoice.
- [ ] Checked

### 23. Black Friday as a campaign

- **Why by hand:** brief §4.
- **Do:** Compare the landing page and the card step with production today.
- **You should see:** The same banner, headline, small print and prices as today, now coming from the campaign row.
- [ ] Checked

### 24. The banner on a phone

- **Do:** 360 and 430 wide.
- **You should see:** One or two lines; it does not cover the menu or the signup button.
- [ ] Checked

### 25. The leave offer from super admin

- **Do:** Set Settings → Leave offer code to DRIVE20. On the card step, move the mouse out of the top of the window (laptop) or tap X (phone).
- **You should see:** "Start your free trial today and get 20% off for your first 3 months…" and it applies DRIVE20 at once. Once only, also on a second device. During a campaign: the campaign's leave code.
- [ ] Checked

### 26. The plan pick-list on a code

- **Do:** Edit a code in super admin → Codes.
- **You should see:** The plans as buttons with names and prices. A stored key that is not a plan shows in red, "(not a plan)", and can be removed. A sales agent cannot save.
- [ ] Checked

## Part 2 · Staging look

### 27. The Campaigns tab loads on staging

- [ ] Checked

### 28. A signup on staging gets the running campaign's price

- [ ] Checked

## Part 3 · Production check

### 29. Black Friday still shows on drive-247.com until Mon 30 Nov, 11:59pm ET

- [ ] Checked

### 30. Super admin → Campaigns lists Black Friday 2026 with its signups

- [ ] Checked
