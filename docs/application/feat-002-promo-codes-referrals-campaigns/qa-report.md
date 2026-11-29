# QA report · feat-002 · Promo codes, referrals and campaigns

**Checked by:** Hamza · **Status:** 0 of 36 checked · **Evals:** 51/53 statements proved on staging (`evals/RESULTS.md`, 30 Nov). The Stripe ones run through `eval-stripe-test-proxy` on staging, which uses the test key kept in Supabase. The 2 left (05.2, 05.4) wait for Black Friday to end (1 Dec, 04:59 UTC): the eval will not fake a campaign over a real one.

🎥 **Walkthrough video (Hamza):** https://supercut.ai/share/hamza-8/WjL0WJ3PViVF3fbNMpaCXn

| Part | Where | Checked |
|---|---|---|
| 1. Full check | `ray2.drive-247.com`, `admin.ray2.drive-247.com`, `northwind.portal.ray2.drive-247.com` | 0 of 32 |
| 2. Staging look | the staging sites, after the relay reaches staging | 0 of 2 |
| 3. Production check | northwind, live | 0 of 2 |

**Before part 1 (done 29 Nov):** the migration `20261128120000_feat002_campaigns_and_code_holds.sql` and `staging-seed.sql` are on staging; 13 functions are deployed to staging one at a time and checked (round 2's six, plus every function that carries the shared promo code: `apply-subscription-discount-v2`, `subscription-link-v2`, `signup-finish-later`, `accept-retention-offer`, `creator-reward-review`, `tenure-rewards-run`); round 1 and round 2 are on ray2 together (`e3aa7d04`). Logins are in `.staging-credentials.local`. Test card `4242 4242 4242 4242`. Signup emails `hamza.shafique12123+N@gmail.com`. Check each screen on an iPhone and an Android phone first, then a laptop.

## Where it stands (29 Nov)

| | Items | What it means |
|---|---|---|
| ✅ Checked by Hamza | none yet | |
| 🟡 Run by Claude on ray2, waiting for Hamza | 12, 15, 19, 23, 33, 36 (17 ran on localhost only) | Claude did it and it passed (12 failed first and was fixed); notes under each item. Not a tick: Hamza does it once and says what he saw. |
| ⏳ Waits for Black Friday to end (1 Dec, 04:59 UTC) | 1, 2, 17 on ray2 | While BF30 runs every signup gets BF30, so typed codes and the locked referral code cannot be seen. |
| ⏳ Needs a real paid bill | 8, 13, 14, and the bill side of 5–7 | The evals now prove the math on Stripe's test clock (02.2, 02.3, 02.6); these items are the person's look at a real invoice. |
| ⬜ Still to do | every other item in part 1, and all of parts 2 and 3 | |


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
- **Claude ran it (not a tick):** 29 Nov on ray2: `+34` "Hamza Referred Company" signed up through `?ref=HAMZABOTHR-2436` (BF30 applied, campaign running). After "Run the referral engine now" the referral was made (Hamza Both Rounds: 1 in total, 0 subscribed, level unchanged). **Failed first:** Billing → View details labelled it "Not subscribed" instead of "In free trial, not counted yet"; the v2 dialog ignored `standing`. Fixed (same labels as admin); not yet on ray2.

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
- **Note:** on staging the engine's 15-minute job is **switched off** (cron `referral-engine`, `active: false`), so nothing is recorded until someone presses Settings → "Run the referral engine now". The Settings page says it "also runs by itself every 15 minutes", which is not true on staging. "Sync now" on the referrer is not enough here: it scans only the referrer, and the credit is found on the new company's subscription.
- **Claude ran it (not a tick):** 29 Nov on ray2 with `+33` through `?ref=NORTHWIND-7928`, Black Friday running: the card step gave BF30 ($0 today, 13 Dec / 13 Jan / 13 Feb at $90.30). After Settings → "Run the referral engine now": Northwind's view showed "Referred in total 1, Subscribed referrals 0" and "Hamza Referral Campaign · Self-serve signup · In free trial, not counted yet"; the referral row says "Joined during a campaign: the campaign's discount, referral credited.", referee discount not applied; the code use is BF30.
- [ ] Checked

### 16. A typed code during a campaign is refused

- **Why by hand:** spec 05.3, 05.8.
- **Do:** With a campaign running, reach the card step.
- **You should see:** No code field. On the landing page, `?promo=WELCOME20` still shows the campaign price.
- [ ] Checked

### 17. A referral link's code is locked (Ghulam, 29 Nov)

- **Why by hand:** spec 05.5, rewritten after Ghulam's answer: "when somebody comes in through a referral link the referral code is already there and it is read only." (Before: the card step asked "Use WELCOME20 instead?".)
- **When:** only with **no campaign running**, so after Black Friday ends (1 Dec, 04:59 UTC). While a campaign runs, the campaign's code wins and this field is not shown.
- **Do:** Open `https://ray2.drive-247.com/?ref=NORTHWIND-7928`, sign up with a new `+N` address, reach the card step. Try to type WELCOME20 over the code.
- **You should see:** "Promo or referral code" showing NORTHWIND-7928, with **no Apply or Remove**, and under it "Northwind Rentals invited you: 20% off for your first 3 months. This code can't be changed." Typing changes nothing. The timeline shows 3 payments at $103.20 (20% off $129), then $129.
- **How to be sure:** 129 × 0.8 = 103.20 on a calculator.
- **Claude ran it (not a tick):** 28 Nov on localhost:4003 with round 2's code: exactly that, the field read-only, WELCOME20 could not be typed in.
- [ ] Checked

### 18. Create a campaign

- **Why by hand:** spec 04, a screen.
- **Do:** Super admin → Promo codes → Campaigns → New campaign. Fill it with a code, a start in 10 minutes and an end in 30, words. Schedule. Try saving with each field empty, and with the end before the start.
- **You should see:** Each refusal in words. Once saved: Scheduled, the time zone named next to the times. A dialog, no side sheet, no browser pop-up, no shadows.
- [ ] Checked

### 19. Overlapping campaigns are refused

- **Do:** Schedule a second campaign overlapping the first.
- **You should see:** "It overlaps "<name>". Only one campaign can run at a time."
- **Claude ran it (not a tick):** 28 Nov in local super admin (round 2's code, staging data): a campaign on BF30 from 29 to 30 Nov was refused with "It overlaps "Black Friday 2026". Only one campaign can run at a time." Nothing saved.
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
- **Claude ran it (not a tick):** 29 Nov on ray2: the banner, $90.30 on the pricing cards, the card step's "Black Friday: 30% off your first 3 months" box with its small print, and admin.ray2 → Campaigns listing "Black Friday 2026 · BF30 · Running".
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

### 31. A company back after 3 months counts as new (Ghulam, 29 Nov)

- **Why by hand:** spec 03.10, PRD story 16, decided by Ghulam: "if somebody comes after 3 months then they will be considered new, hence the referral code will be applied."
- **Set up:** a test company whose subscription ended **more than 3 months ago**. Staging has none, so ask Claude to make one: a test company, its subscription set to cancelled with `ended_at` 100 days ago, and an old referral from another company on record.
- **Do:** Sign that company in and re-subscribe from the portal using NORTHWIND-7928 (or arrive by its link).
- **You should see:** The referral code is **accepted** (20% off for 3 months). In super admin, the company now shows under Northwind's referrals, and its **old referral is voided** with "Came back 3 months or more after its subscription ended…". It counts for Northwind only.
- **How to be sure:** admin → Referral links → the old referrer's View no longer lists it as active.
- [ ] Checked

### 32. A company back within 3 months is not new

- **Why by hand:** spec 03.10 (the other side of item 31).
- **Set up:** as item 31, but `ended_at` 30 days ago.
- **Do:** Re-subscribe with NORTHWIND-7928.
- **You should see:** Refused with "Promo codes are for new Drive247 subscriptions only." Its first referral stays active, and it counts again for that referrer from its next paid bill.
- [ ] Checked

### 33. Round 1's signup still works on ray2 with round 2 underneath (found while testing)

- **Why by hand:** both rounds are on ray2 together since 29 Nov; round 2 replaced Black Friday's code with a campaign and changed the card step's server.
- **Do:** A fresh signup on ray2 with a new `+N` address during Black Friday, to the card step, pay with `4242 4242 4242 4242`, land in the portal.
- **You should see:** $0 today, 14-day trial, three rows (13 Dec, 13 Jan, 13 Feb) at $90.30, then $129; lands signed in on `<slug>.portal.ray2.drive-247.com`; the banner says "charged $90.30 on 13 Dec".
- **Claude ran it (not a tick):** 29 Nov with `+32` ("Hamza Both Rounds"): all of that, on ray2 after the push.
- [ ] Checked

### 34. The card step and the bill agree to the cent (found while testing)

- **Why by hand:** money; round 1 and round 2 used to round half a cent differently (spec 02.2, feat-001 08.6).
- **Do:** In super admin make a test code of 12.5% for 3 months. Sign up on Growth with it (after Black Friday ends, or with no campaign running).
- **You should see:** The card step shows **$200.37** a month for 3 months. After paying, the Stripe test invoice for the first paid bill is also $200.37.
- **How to be sure:** 229 × 0.125 = 28.625 → $28.63 off (half up) → 229 − 28.63 = 200.37. Write down three numbers: yours, the card step's, the invoice's.
- [ ] Checked

### 35. A campaign's signups count updates after the referral engine runs (found while testing)

- **Why by hand:** a screen that is not live.
- **Do:** Right after a BF30 signup, open admin → Campaigns; then press "Sync now" (or wait for the engine's next run) and look again.
- **You should see:** The count does not change at once (it showed 0 right after `+32`'s signup on 29 Nov); after the engine runs it goes up by one.
- [ ] Checked

### 36. A referral claim, approved (found while testing)

- **Why by hand:** spec 03 claims; no eval sends one through the screens.
- **Do:** In a referrer's portal, Billing → Claim: type a company that joined without the code, Send claim. In super admin → Promo Codes → Claims, Approve, pick that company.
- **You should see:** The claim in the Claims list with the note; after Approve it leaves the list, and the referrer's View details lists the company.
- [ ] Checked
- **Claude ran it (not a tick):** 29 Nov on ray2: Hamza Both Rounds claimed "Hamza Final Check" (note "QA test claim, Claude"); it showed in admin Claims; approved without the discount box. The claim is `approved` and a `manual` referral Hamza Final Check → Hamza Both Rounds now exists.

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
