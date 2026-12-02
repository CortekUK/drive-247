# Drive247 PRD

What every feature of Drive247 does, in plain language. One section per feature.

This file is the source for `PRD.pdf`. It is edited only through the `prd` skill, and the PDF is
rebuilt from it with `node scripts/build-prd.mjs`. How a feature is built is in its specs, in the
feature's folder.

## Features

| No. | Feature | Status | In one line |
|---|---|---|---|
| 001 | Account creation and the account | Being built | A new operator signs up in three steps, then confirms their email and picks a password inside their portal. |
| 002 | Promo codes, referrals and campaigns | Being built | Money off a new company's subscription by a code, a referral or a campaign such as Black Friday. |
| 003 | Driver verification, part 1 | Being built | Staff press Verify on a customer, the customer checks their licence and face on their phone, and premium record checks go on the next bill. |
| 004 | Onboarding call with Bryan, and his Call Calendar | Being built | A new company books, moves and cancels its free call with Bryan inside the portal, and Bryan runs all his calls from super admin. |
| 009 | Companies by stage: customer health in three groups | Being built | Super admin shows each company as fully operational, incomplete or on trial with a six-item checklist, an at-risk list, and an email to the team for every new signup. |
| 010 | Trial-ending reminder | Being built | A company on its free trial is emailed 3, 2 and 1 days before its first payment, with the date, plan, price and how to change plan or cancel. |
| 011 | Portal activity | Being built | Each company's milestones (first login, first car, site published, Stripe, Bonzah, first booking) are recorded and shown to the team. |
| 012 | Exit offer on every signup step and the website | Being built | The one-time 20% leave offer also shows on the steps before the card and, in a softer form, on the website's pages, once per visitor, tracked by page. |
| 013 | Booking-site SEO | Being built | Each car's page gets its own search fields (automatic or written), operators make local pages for the places they serve, and the site carries structured data and a full sitemap. |
| 014 | Review requests after each rental | Being built | After a rental is returned, the renter is asked once, by email (and text), for a review on the company's Google Business Profile. |
| 015 | Own web domains for every company | Being built | Every company on the new portal can put its booking site on its own domain, and onboarding points them to it. |
| 016 | Team test mode | Being built | A signup from a team address runs on Stripe test mode, becomes a test company, and is left out of reports. |
| 017 | Monthly "your results" email | Being built | On the 1st of each month every live company is emailed its bookings, money kept against what a marketplace would have taken, and one suggestion. |
| 018 | Drive247 vehicle finder | Being built | Renters search cars by zip code on drive-247.com and book on the rental company's own website; we count the renters we send. |
| 019 | New Year offer: NEWYEAR20 | Live | 20% off the first 3 monthly payments for every new signup until 31 Dec, with the same price on the ad, the banner and the card step. |
| 020 | New accounts connect Square live | Built | A company on the new portal presses Connect Square and gets Square's real login, and its payments then go to its real Square account. |
| 021 | "Skip for now" on the card step | Being built | A new signup can skip the card page and go straight into their portal; the portal and four emails ask for the card before the 14-day trial ends. Behind one switch, off until Neema turns it on. |

## feat-001 · Account creation and the account

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-001-account-creation`

### In one line

A new rental operator signs up for Drive247 in three short steps on their phone, lands in their own portal straight away, and then confirms their email and picks a password from inside the portal.

### Why we have it

Most operators find Drive247 through an ad and sign up on their phone. On 22 Nov 2026 signup grew to five steps: about you, business, an email code, a password, then the card. Since then about half as many visitors from ads finish signing up. Moving the email code and the password to after the card takes two steps out of the way of the card, which is where a signup turns into a customer. We expect more visitors from ads to finish.

The same work also makes sure everything a person does with their account afterwards works well, on a phone first: confirming the email, passwords, their profile, and signing in with Google or with an email and password.

### Who it is for

- **A new operator**: someone who runs a rental business and is signing up, usually on a phone, often from an ad on Instagram or Facebook.
- **A staff member**: someone an operator invites into their company's portal.
- **Our team**: who watch how many people start and finish signup, and where they stop.

### What happens

**Signing up**

1. **A new operator signs up with their email.** They tap "Start free trial" on drive-247.com, a plan card, or a link from an ad. They fill in about them, then their business (name, web address, city and state, colours), then their card. They do not type a code or choose a password during signup. After the card they watch their site being built, see the offer of a call with Bryan, and land in their portal already signed in.
2. **A new operator signs up with Google.** They tap "Continue with Google" and pick their Google account. Google has already confirmed the email, so they are never asked for a code or a password. They fill in the business and card steps and land in their portal.
3. **A new operator brings a promo code.** They open a link that carries a code, such as BF30, or type one on the card step. The card step shows the plan price, the discount, and what they pay and when. A code that does not exist or has ended is refused with a clear message, and they can carry on without it or remove a code they added.
4. **A new operator leaves part way through.** They close the page or leave for their mail app. When they come back, in the same browser or through the "finish later" email, they return to the step they left with what they typed still there. The first time they try to leave, they see one offer to stay; after that, they are left to go.
5. **Someone signs up with an email that already has an account.** They are told they already have a portal and are offered a way to sign in, instead of a second account.
6. **The card does not go through.** The card is declined or the bank check fails. They stay on the card step, see why, and can try another card. Nothing is set up until a card is accepted.

**Confirming the email and choosing a password in the portal**

7. **The new operator arrives in their portal for the first time.** The quick tour shows first. Straight after it, one window asks them to enter the 6-digit code we emailed them, then choose a password. When they finish, they can sign in from any device.
8. **They type the wrong code.** They are told it is wrong and how many tries are left. After 5 wrong tries the code stops working and they ask for a new one.
9. **The code has expired or never arrived.** They tap "Send a new code". The new code replaces the old one.
10. **They typed their email wrong at signup.** The code went nowhere. In the same window they tap "Wrong email?", correct the address, and a new code goes to the right one. The account now uses the corrected email.
11. **They try to close the window without finishing.** The email code can't be skipped: until they enter it, the window has no "Not now" and no close button (Haris, 2 December 2026). Once the email is proved they can put off choosing a password and use the portal; every time they come back, a reminder asks them to finish. Three days after signing up, the portal asks for the password before letting them do anything else.
12. **They closed the browser before choosing a password.** They come back on another day, or on another device, and have no password. On the sign-in page they tap "Email me a sign-in code", enter the code from their email, and are in. The window from story 7 then asks them to choose a password.

**Their profile**

13. **An operator changes their photo.** From the menu they open their profile, take a photo or pick one from their gallery, crop it with their fingers, and save. They can replace or remove it later. A file that is too large or is not a picture is refused with a message.
14. **An operator changes their name.** The new name shows everywhere in the portal.
15. **An operator changes their email.** A code goes to the new address. Once they enter it, they sign in with the new email from then on. An email that already belongs to another account is refused.
16. **An operator changes their password.** A code goes to their email first, then they choose the new password. The old password stops working straight away.
17. **An operator forgets their password.** On the sign-in page they tap "Forgot password?", get a code by email, and choose a new one.

**Google and email sign-in together**

18. **An operator who signed up with Google adds a password.** From their profile they set a password. From then on they can sign in either with Google or with their email and password.
19. **An operator who signed up with Google stops using Google.** From their profile they tap "Disconnect Google". This only works once they have a password; until then they are told to set one first.
20. **An operator who signed up with their email adds Google.** From their profile they tap "Connect Google" and pick a Google account with the same email. From then on they can sign in either way.
21. **They pick a Google account with a different email.** It is refused: "This Google account uses a different email from your Drive247 account." Nothing is connected. This keeps two people from ending up in the same account.
22. **They try to remove their only way of signing in.** It is refused with a message saying they need another way in first.
23. **An operator with Google connected changes their email.** Google is disconnected, because it no longer matches, and they are told so. They sign in with the new email and their password, and can connect a Google account with the new email if they want.

**Staff members**

24. **An operator invites a staff member.** The staff member is given a temporary password. The first time they sign in, they are asked to choose their own password, with a code sent to their email first. They do not see the window from story 7.

### The rules

- Signup has three steps: about you, business, card. The about you, business and card screens look the same as before.
- A password has at least 8 characters, with at least one letter and one number.
- An email code has 6 digits, lasts 30 minutes, and allows 5 tries. A new one can be sent; it replaces the old one.
- Confirming the email and choosing a password are required for everyone who signs up with an email. The reminder shows on every visit. Three days after signup, the portal is blocked until it is done.
- Someone who signed up with Google never needs a code or a password, unless they choose to add one.
- An account always keeps at least one way to sign in.
- A Google account can only be connected if its email is the same as the account's email.
- Changing the email disconnects Google.
- Prices, trial lengths and promo codes come from the signup plans our team sets. With a free trial, nothing is charged at signup and the first charge is the plan price, on the day the trial ends.
- BF30 takes 30% off the first 3 paid bills. With a free trial, the trial is not counted as one of the three, so the 4th paid bill is full price.
- A discount is always rounded to whole cents.
- If the operator changes plan on the card step after adding a promo code, the discount follows the new plan's price.
- The offer to stay shows at most once per signup.
- Every signup attempt is recorded, with the step where it stopped.

### What it does not do

- It does not change how the about you, business and card screens look.
- It does not change the quick tour, the call with Bryan, or the way renters prove who they are.
- It does not let one person sign in to two companies with one account.
- It does not show Google sign-in inside the Instagram and Facebook apps, where Google does not allow it. People there use their email.
- It does not charge anything during a free trial.

### How we know it is working

- On Super admin → Customer management → Signups, the share of visitors from ads who finish signup goes back up. The list shows each attempt and the step where it stopped, using the three new step names.
- On the same list, our team can see how many new operators have confirmed their email and chosen a password, and how many are past the three days without doing it.
- In the Stripe test dashboard, every price, trial and discount matches what the card step showed.

## feat-002 · Promo codes, referrals and campaigns

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-002-promo-codes-referrals-campaigns`

### In one line

Drive247 takes money off a new rental company's subscription in three ways: a promo code it types or gets from a link, a referral from a company that already uses Drive247, and a campaign such as Black Friday that applies itself.

### Why we have it

Rental companies find Drive247 through ads, through other rental companies and through seasonal offers. Each of these needs a discount that is easy to give, ends by itself, and lands on the real bill exactly as the screen promised. Ghulam needs to run all of it from super admin without asking a developer, and a company that brings us another company should save money for as long as that company stays with us.

### Who it is for

- **A new company**: a rental company signing up for Drive247.
- **A referrer**: a rental company already subscribed, who shares its own code or link.
- **Ghulam and our team**: who create codes and campaigns in super admin and watch how they are used.
- **A sales agent**: who can read codes and copy links, but cannot change anything that costs money.

### What happens

**Promo codes**

1. **Ghulam creates a code.** In super admin, under Promo codes, he creates WELCOME20: 20% off for 3 months, no limit. He can also set a fixed dollar amount instead of a percent, how long it lasts (the first paid bill, a number of months, or every bill), a limit on uses, an end date, and which plans it works on, picked from a list of the plans on sale.
2. **A new company types the code.** On the card step they open "Have a promo code?" and type `welcome20`. Capitals and spaces around it do not matter. The step shows the plan price crossed out, the lower price, how many months it lasts, and the price afterwards.
3. **A new company arrives by an ad link.** The link carries the code. The landing page shows the lower prices, and the card step has the code already applied. The code is remembered if they leave and come back.
4. **The company finishes signing up.** Stripe puts the discount on the subscription. The first paid bill after the 14-day free trial is the lower price. After the code's months the next bill is the full price, by itself.
5. **The code is refused.** The company sees one plain sentence saying why: we don't recognise it, it has expired, it has been used as many times as it allows, it is no longer active, it does not work on this plan, it is for new subscriptions only, only one code can be used, or too many tries. The price stays the full price and they can carry on.
6. **The last allowed use.** A code limited to 1 use is used by one company. A second company that tries it, even at the same moment, is refused before it pays.
7. **Ghulam changes a code that has been used.** Companies that already used it keep the terms they got. Companies who use it from now on get the new terms. The count of uses carries on from where it was.
8. **A company changes plan while its discount runs.** The discount moves with it to the new plan for the months that are left.
9. **A company leaves without entering a card.** Nothing is counted as a use.

**Referrals**

10. **A subscribed company shares its link.** In its portal, under Billing, Referrals, it sees its own code (for example SUNSET-4821), its link, share buttons, what a new company gets, its own reward level, how many more companies reach the next level, every company it referred and whether each one counts yet, and how much it has saved so far.
11. **A new company opens the link.** The landing page opens at the prices with a line: "Sunset Rentals invited you: 20% off for your first 3 months." The prices shown are the discounted ones. The link is remembered for 90 days, through Google sign-in and the return from the card step. On the card step the code is already applied.
12. **The new company is in its free trial.** On the referrer's page it shows as "In free trial, not counted yet". The referrer's bill does not change.
13. **The new company pays its first bill.** From that moment it counts. From the referrer's next bill the reward is applied: 10% off every bill for 1 company, 20% for 3, 30% for 5. The referrer gets a notice in the portal and an email.
14. **The new company ends its trial without paying.** It never counts. The referrer's bill does not change.
15. **A referred company cancels or stops paying.** It stops counting. If that drops the referrer to a lower level, the next bill uses the lower level. If no company counts any more, the reward pauses and the notice says so.
16. **A referred company comes back.** If it comes back within 3 months of its subscription ending, it is not new: it keeps its first referral, counts again for that referrer from its next paid bill, and does not get a second new-company discount. If it comes back 3 months or more after its subscription ended, it counts as a new company: a referral link or code works for it again, and it then counts only for the company that referred it this time.
17. **A referrer already has another discount.** Both stay on its bill. The referral reward is applied after the other one.
18. **Someone joined without the link.** The referrer sends a claim from its Referrals page: "this company joined because of us". Ghulam approves it, and the referral is made, or rejects it. The referrer sees the answer on its page.
19. **The link is wrong or switched off.** The landing page opens normally at full price, with no banner. Typing it on the card step gives the reason: not recognised, referral codes are off, that company's code is not active, you cannot use your own code, or this account is already linked to a referral.
20. **Ghulam looks after referrals.** Per company he can switch referrals off, give it its own reward levels and its own new-company discount, give it a new code (the old link then stops working), attach a referral by hand with or without the discount, or void one with a reason. He sees a leaderboard of who has referred the most.

**Campaigns**

21. **Ghulam creates a campaign.** In super admin, under Promo codes, Campaigns, he gives it a name ("Black Friday 2026"), picks one of his promo codes, sets the start and end date and time (the time zone is shown), and writes the banner line, the headline and the small print. He can also pick the code the leave offer uses while it runs. He saves it as a draft or schedules it.
22. **Two campaigns would overlap.** Saving is refused with a sentence that names the other campaign. Only one campaign runs at a time.
23. **A campaign starts.** At the start time the banner appears on the landing page and the card step, the prices show the campaign price, the months, and the price afterwards. Every new company gets the campaign's code without typing anything.
24. **A campaign ends, or Ghulam stops it early.** The banner goes within a minute, on open pages too. The code stops working at the same moment, so nobody can get it late from an old tab. The site looks and works exactly as it does with no offer.
25. **A campaign ends while someone is on the card step.** They carry on at the full price. The price on the screen is the price charged.
26. **Ghulam checks a campaign before it starts.** On staging and test sites he can open the site with a pretend date and see it as it will be. drive-247.com never does this.
27. **Ghulam sees how it went.** The campaign shows how many companies signed up with it.
28. **Black Friday 2026 is the first campaign.** It moves out of the site's code into a campaign: BF30, 30% off the first 3 monthly payments, until Monday 30 November 2026, 11:59pm Eastern, with the same banner and wording as today. A company signing up gets exactly what it got before.

**The leave offer, and which code wins**

29. **A company tries to leave the card step.** On a laptop the mouse leaves through the top of the window; on a phone they tap the X or the back button. Once, they are offered a code to stay. The code comes from super admin. While a campaign runs, it is the campaign's leave-offer code. Accepting it changes the price at once.
30. **A campaign is running and nothing else is in play.** The company gets the campaign's code.
31. **A campaign is running and the company came by a referral link.** The company gets the campaign's discount, not the referral's. The referrer still gets the referral, and it counts once the company pays its first bill.
32. **A campaign is running and the company types another code.** It is refused: "The campaign offer is already applied to your account."
33. **No campaign, a referral link, then a typed code.** The referral code is already filled in on the card step and cannot be changed or removed, so another code cannot replace it. The referrer always keeps the credit.

### The rules

- One discount per new company. Two codes are never added together at signup.
- Promo codes are for companies that have never had a subscription. A declined card does not count as one.
- A discount applies to the plan price only. It never touches the $1 card check or e-signature usage.
- "3 months" means 3 paid bills, however long the free trial is.
- A code for "the first bill" lands on the first paid bill, never on the free trial.
- A fixed amount larger than the plan price makes that bill $0. Nothing carries over to the next bill.
- Amounts are rounded to the nearest cent, and the landing page, the card step, the bill and the invoice always show the same cents.
- A code's limit on uses counts every company that has started paying with it, including one that started a minute ago.
- Looking a code up is limited to 30 tries in 10 minutes for one visitor.
- A referral counts once the new company has paid its first bill. It keeps counting while that company is active or its payment is due. It stops when the company cancels or goes unpaid.
- Reward levels are levels, not totals: 2 companies in the 10% level is 10%, not 20%. Default levels: 1 company 10%, 3 companies 20%, 5 companies 30%, off every bill.
- A new company that came by a referral gets 20% off for its first 3 months, unless Ghulam set something different for that referrer.
- A reward change starts from the referrer's next bill, never part way through one.
- Two percentage discounts on one bill are applied one after the other, each on what is left. 30% then 30% on $229 is $112.21, not 40% off.
- A company with its own reward levels uses only its own. The default levels never mix in.
- A company cannot use its own code, and is linked to one referrer only.
- One campaign at a time. A campaign's end and its code's end are always the same moment.
- Which code wins:

| Situation | Result |
|---|---|
| Campaign running, nothing else | The campaign's code. |
| Campaign running, came by a referral link | The campaign's discount. The referrer still gets the referral. |
| Campaign running, types another code | Refused: the campaign offer is already applied. |
| No campaign, referral link, then a typed code | The referral code is read only; another code cannot replace it. |
| Campaign ends while on the card step | Signup carries on. The price shown is the price charged. |

- A sales agent can read codes, copy links and put a code on a payment link. Nothing that changes money.

### What it does not do

- It does not cover the codes a rental company gives its own renters. That is a separate system.
- It does not change payment links sent by sales, though those use the same code rules.
- It does not change retention offers, creator rewards or long-standing company rewards. They can sit on the same bill, and the math holds when they do.
- It does not change the default reward levels or the default new-company discount. Ghulam sets those.
- It does not give a returning company a second new-company discount.
- It does not run two campaigns at once.

### How we know it is working

- Super admin shows, per code and per campaign, how many companies signed up with it, and the number matches Stripe.
- A referrer's page, super admin's leaderboard and the referrer's Stripe bill agree on how many companies count and what the reward is.
- A test company on staging is moved month by month with Stripe's test clock, and every bill matches the worked examples in the specs to the cent.
- After Black Friday moves into a campaign, a signup during it gets 30% off 3 paid bills, the same as before.

### Not decided yet (for Ghulam)

- Black Friday's end date has passed by the time this is relayed (30 November 2026). Ghulam to give the dates if it should run again as a campaign.

## feat-003 · Driver verification, part 1

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-003-driver-verification`

### In one line

Staff at a rental company press Verify on a customer, the customer checks their licence and face on their own phone, and the company gets one clear result, with optional paid record checks added to its next Drive247 bill.

### Why we have it

Today the ID check is part of adding a customer, and about one in three people who start it never finish (189 of 537 in the 90 days to 27 Nov 2026). It also does not catch a fake licence, a photo held up to the camera, a renter who is too young, a learner's permit, or a licence that runs out during the rental.

Ghulam decided on 28 Nov 2026 to rebuild it as its own module: a free standard check for every company, done by Drive247 with Didit, and premium record checks done by RentID that a company can add and pay for. Drive247 holds one account with each provider and every company uses it, so a company has nothing to set up. We expect more people to finish the check, fewer bad renters to get a car, and a small new income from the premium checks.

This is part 1. It covers the portal's Customers tab, the customer's phone, the result, the bill, and a warning when a rental is created. The later parts are listed under "What it does not do".

### Who it is for

- **Staff at a rental company**: they add customers and decide what to check before handing over a car.
- **A renter**: the person being checked, on their own phone.
- **The rental company's owner**: pays for premium checks on the monthly Drive247 bill.
- **Our team**: pays Didit and RentID, and wants to see what each company costs and brings in.

### What happens

1. **Staff add a customer.** The add-customer dialog asks for the name, email, phone, status, whether they drive for Uber or Lyft, and an emergency contact. It no longer asks for the date of birth or anything printed on the licence, and it no longer ends with an ID check. The customer is saved as **Not verified**. Nothing else happens.

2. **Staff type the licence details by hand.** A company that does not use the check can still type the date of birth and licence details on the customer's page. They are shown as **Typed, not verified**.

3. **Staff press Verify.** The button is on the customer's row in the list and on the customer's page. Both open the same dialog. The first screen is a short table of checks, one line each, with what it does and its price:
   - the **standard check**, free, always ticked and cannot be unticked;
   - **licence active with the state**, premium, ticked as the company had it last time (only the standard check is ticked the very first time);
   - **driving record** and **criminal record**, premium, shown greyed until our team switches them on;
   - **licence watch during the rental** and **rideshare driver proof**, greyed and marked "Coming soon".

   Under the table it says premium checks are added to the next subscription bill, and the company is only charged for a check the customer finishes. Above the button it shows the total for this customer, for example "For Marcus: $3.49". If a state fee may apply and the state is not known yet, it says "from $3.49" rather than an amount that may be wrong.

4. **Staff choose how the customer gets the link.** Email it (the address is shown and can be corrected first), text it (only if the company can send texts), show a code to scan when the customer is at the desk, or copy it. All four are the same link. A customer with no email and no phone gets only the code and the copy options.

5. **Staff watch it happen.** The dialog's last screen lists what has happened so far, each with a time: link emailed, link opened, agreed, check started, result. Staff can send the link again, cancel the check, or close the dialog. The customer's row and page show the same progress. Pressing Verify again on that customer goes straight back to this screen.

6. **The renter verifies on their phone.** They open the link. They see the rental company's name and logo, what will be checked, and they agree. They photograph the front and back of their licence and take a short selfie. They see "Thank you, you are done". If premium record checks were ticked, they see one more agreement for each before anything starts, and they can say no to any of them.

7. **The renter opens the link on a laptop.** The page shows the link as a code to scan and says to open it on a phone.

8. **The renter stops half way.** Opening the same link again, within 24 hours, carries on where they stopped.

9. **Nobody finishes within 24 hours.** The link ends and says "This link has ended. Ask the company for a new one." The customer shows **Expired**, with a Verify button to start again.

10. **Staff start a new check while one is still open.** The old one ends. Its link says it was replaced and to use the newest link.

11. **The standard check passes.** The customer shows **Verified**. The result has one line per check: real licence, live person, face match, details saved, not expired, old enough, name matches, right type of licence, not blocked and not a repeat, and the kind of document (for a passport or a foreign licence). The details read from the licence are saved on the customer and marked as verified, replacing anything typed by hand.

12. **The standard check fails.** The customer shows **Failed**, and the line that failed says why in plain words. For example: "Under your minimum age of 21", "This is a learner's permit", "The selfie is not the person on the licence", or "On your blocked list". A customer on the blocked list is marked blocked, as today. A check that could not be made (a field could not be read) says "Could not check", never Pass.

13. **Didit asks for a person to look.** The customer shows **Needs a look**, with the line that was unsure. Staff decide what to do: verify again, or go ahead where their settings allow.

14. **Premium checks run.** They start by themselves, only after the standard check passes. Each comes back with its own line, for example "Licence active: valid" or "Driving record: 1 DUI in 2024". If the standard check fails, the premium checks never run and nothing is charged.

15. **A premium check comes back bad.** For example, the licence is suspended. The customer stays Verified, with a red warning and the reason on their row and page. When a rental is created for them, the same warning shows there.

16. **A premium check cannot run.** The state is not covered yet, RentID is down, Drive247's balance with RentID is empty, or the renter said no to that check. The line says so in plain words, and the company is not charged. Staff can run a premium check again later without a new standard check.

17. **The company is billed.** Each finished premium check is added to the company's next Drive247 subscription bill. The Billing tab shows them as part of the next bill, by check, with a count and an amount, and a line "Standard check, 12 checks, Free". A list shows each check of the month: the customer, the check, the day, and the amount, the free ones marked Free. A paid bill's receipt shows the same lines.

18. **Staff create a rental for a customer who is not verified.** The rental screen says so and offers Verify right there. Whether the rental may go ahead without it is still decided by the company's existing setting. Where it may, a customer with only typed details can rent, and the rental shows "Not verified". If the customer is verified but their licence runs out before the return date, the rental screen says so. The same is checked again when a rental is extended, with no new check and no new charge.

19. **A viewer opens a customer.** They see the status and the result, but no Verify button.

20. **Someone in ops presses Verify.** They can send the standard check. The premium checks are greyed for them.

21. **A company with no active or trial subscription presses Verify.** The standard check works as usual. The premium checks are greyed with "Subscribe to use premium checks".

22. **A renter books online and checks their licence on the booking site.** After paying, the renter lands on the documents page. For Northwind, step 1 is now "Check my licence": one button takes them to the same check page (company, consent, Didit) and back to the booking with "Back to your booking". The step shows as done once the check comes back Verified or Needs a look; a failed check shows "Check my licence again". Only the standard check runs here; premium checks are a staff decision. Every other company keeps today's photo step.

23. **The licence details are kept on the customer.** When a check reads the licence, the customer keeps the name as printed on it, the licence number, the issue date and the expiry date, and they show under Licence & driving. A detail the check could not read is left as it was; a failed check saves nothing.

24. **A customer verified once does not check again.** When staff create a rental on the portal, or the renter books on the booking site, a customer who is Verified with a licence still valid today goes straight to the next step: the portal shows "Verified. The licence is valid until …", the booking site shows step 1 as Verified. Anyone not verified checks first: the portal shows why and Verify right there, and the rental cannot be created until then (the company's manual verification and waiver still work as before).

25. **An expired licence means checking again.** If the licence on file has expired, or no expiry date is on file, the customer counts as not verified for a new booking and checks again with fresh photos of their current licence. The booking site says "The licence I have on file for you has expired. Please check your current licence."

### The rules

- **Statuses**, the same everywhere in the portal: Not verified, Link sent, In progress, Verified, Needs a look, Failed, Expired. A customer's status is the status of their latest check.
- **Verified** needs these to pass: real licence, live person, face match, not expired, old enough, name matches, right type of licence, not blocked and not a repeat.
- **Old enough** uses the company's own minimum rental age. If the company has not set one, that line says "Not set" and where to set it.
- **Not expired** is checked against today when the renter verifies, and against the return date when a rental is created or extended.
- **A link lasts 24 hours.** It stops working once it is finished, replaced or cancelled. One open check per customer at a time.
- **At most 10 checks per customer per hour**, and a limit on reminders, so a renter cannot be flooded.
- **The standard check is free** for every company. Drive247 pays Didit about $0.33 for it.
- **A premium check costs the company what it costs Drive247, plus $0.50.** What it costs Drive247 is RentID's charge plus any state fee RentID passes on. The $0.50 is per premium check, not per customer.
- **Prices today:** licence active with the state $3.49, plus the state's record fee where that state charges one, if RentID confirms one credit for it. The driving record and criminal record get their prices from RentID before they are switched on; RentID bills the criminal record at a separate rate, not in credits.
- **A premium check is charged only when RentID returns a result**, whatever the result says. A suspended licence is still a finished check. Not charged: the link was never opened, the renter stopped, the check expired or was cancelled, the standard check failed, the renter said no, RentID failed or does not cover the state.
- **The price is fixed when the check is sent.** A price change afterwards does not change it.
- **A check is charged once**, however many times anything is retried.
- **Verifying the same customer twice is charged twice.** The first screen shows "Verified on 2 Dec" so staff see it before paying again.
- **Same person, two companies:** being checked at one Drive247 company is never flagged as a repeat at another.
- **Only Drive247's own team** changes the price list.
- **Northwind first.** Part 1 is switched on for the Northwind company on the new portal only, until Ghulam says otherwise.
- **Needs a look.** When Didit says a person should look at a check, the customer shows **Needs a look**, not Verified or Failed.
- **A bad premium result does not undo Verified.** The customer stays Verified with a red warning and the reason (for example "Licence suspended"). The same warning shows when a rental is created for them.
- **Premium checks need an active or trial subscription.** Without one they are greyed with "Subscribe to use premium checks".
- **Licence active with the state goes live first.** The driving record and criminal record are built behind a switch that our team turns on later, once a lawyer has approved their consent words and the refusal process.
- **Who may tick premium checks:** head admins, admins, and managers with edit access to Customers. Ops and viewers can send the standard check only.
- **Licence photos and the selfie** are kept in private storage while the customer exists, and removed when the customer is deleted. A lawyer confirms the period before real customers use it.
- **Typed details only.** Where the company's settings already allow a rental without verification, a rental may go ahead on details typed by hand. The rental shows "Not verified".

### What it does not do

- It does not change the ID check on the invite registration, a customer's own portal, or secondary drivers. They keep today's check. (The booking site's documents page does use the new check for Northwind: story 22.)
- It does not change any company other than Northwind in part 1.
- It does not ask a company to sign up with Didit or RentID, connect an account or enter a key. Ever.
- It does not run the driving record or criminal record for real customers until our team switches them on.
- It does not refund a premium check. If one is wrong, our team fixes it in Stripe.
- It does not change the renter's own car insurance check (Modives).
- It does not watch the licence during a rental, prove rideshare driving, open the lockbox only for the verified face, build a dispute or police pack, set the deposit by risk, use the licence in a phone wallet, or share a verified renter between companies. These are later parts.
- It does not show the renter their licence number or photos back on any page.

### How we know it is working

- The share of customers who finish the check, against today's one in three who never finish. Recorded on staging before and after.
- On the Billing tab, each finished premium check is a line on the next bill, and the amount matches the Stripe invoice to the cent.
- Our team can see, for each company and each month, what Didit and RentID cost us and what the company paid.
- No customer stays on "In progress" after their check has finished.

## feat-004 · Onboarding call with Bryan, and his Call Calendar

**Status:** Being built · **Built by:** Hamna · **Folder:** `feat-004-call-booking`

### In one line

Every new company can book one free 30-minute call with Bryan, our onboarding specialist, from inside its portal, and Bryan runs all of these calls, and his own hours, from one page in super admin.

### Why we have it

A new company that talks to a person in its first days gets set up faster and is more likely to stay. Bryan gives that call. Before this, the company booked through an outside calendar, nobody was emailed, and Bryan had a plain list with no way to move a call, book one for someone, or see what time it was for the customer. Our companies are all over the world and Bryan is in New York, so a wrong hour means a missed call. This feature makes the call something a company can book in under a minute on its phone, and something Bryan can run his day from.

### Who it is for

- **A company owner**: the person who signed the company up and runs its portal. Only owners are offered the call.
- **A team member**: someone else on the company's portal. They are not offered the call.
- **Bryan**: our onboarding specialist, in New York. He runs the calls and sets his hours.
- **Our team (Ghulam)**: who want to see that calls are booked and held.

### What happens

**The company's side**

1. **A new company owner sees the offer.** At the bottom of the portal's sidebar is a small card with Bryan's photo: "Free onboarding call, with Bryan, 30 minutes". It is shown in the company's first 30 days or while it is on a free trial. A team member who is not an owner never sees it.
2. **The owner opens the calendar.** From the card, from the quick tour's "Book onboarding call" button, or from a link in one of our emails. They see a month with the free days marked. Every time is shown in their own time, with the name of the zone written beside it, for example "7:00 PM, Karachi time".
3. **The owner is travelling.** They tap "change" beside the time zone and pick another one. Every time on the page changes to match.
4. **The owner picks a time.** They choose a day, then a time, then fill in their name, email, phone and a note for Bryan. They press Book.
5. **The call is booked.** They see the time in their zone, the link to join the call, and "Add to calendar", which works for Google, Apple and Outlook calendars on an iPhone, an Android phone and a laptop. If Bryan has not set a call link yet, the screen says the link will follow by email.
6. **The owner gets a confirmation email.** It shows the date and time in their zone, a Join button, an Add to calendar button and one line to move or cancel. It carries a calendar invite, so Gmail and Outlook add the call to their calendar by themselves.
7. **Bryan gets an email too.** It says which company, who is coming, how to reach them, their note, and the time in Bryan's zone and in theirs, with a button to open his Call Calendar. His Outlook calendar gets the call by itself.
8. **The owner comes back to the portal.** The card now says "Onboarding call booked" with the time in their zone, a short checklist to get ready (add a vehicle, upload a logo, preview the website), and two buttons: Move the call and Cancel it.
9. **The owner moves the call.** The calendar opens again. They pick a new time. The old time is freed. They and Bryan both get an email with the old time crossed out and the new one, and the calendar invite updates to the new time.
10. **The owner cancels the call.** They are asked once if they are sure, and may give a reason. The time is freed. They and Bryan both get an email saying who cancelled and why, and the call leaves both calendars. The card offers the call again.
11. **The owner opens "Move or cancel" from the email.** The portal opens straight on their booked call. If they are signed out, they sign in first and then land on it.
12. **A day before the call, and an hour before**, the owner gets a short reminder with the time and the Join link. A call booked less than a day ahead only gets the one-hour reminder. A cancelled call gets no reminder. A moved call's reminders follow the new time.
13. **Two companies pick the same time at the same moment.** One gets it. The other is told "Someone has just taken that time. Please pick another." and picks again. Two companies can never hold the same time.
14. **The call's time has passed and Bryan has not marked it yet.** The card no longer says the call is booked for a time in the past. It says "Waiting for Bryan to confirm your call". It clears as soon as Bryan marks it.
15. **Bryan marks the call done.** The card goes away for good.
16. **Bryan marks the call missed.** The owner gets one email, "Sorry we missed you", with a button to book again, and the card offers the call again.
17. **There are no free times this month.** The calendar says so and lets the owner look at the next month.
18. **Bryan is not taking calls right now.** The calendar says so in a plain sentence instead of showing an empty month.
19. **The calendar could not load.** It says so and offers to try again.

**Bryan's side**

20. **Bryan opens his Call Calendar in super admin.** At the top he sees four counts: calls today, calls this week, calls waiting to be marked, and missed this month. Below is the list of calls, the soonest first. The page always says which time zone it is showing.
21. **Bryan reads a row.** Each call shows the company, the person, the time in his zone, the time in the company's zone with the zone's name, its state, and who cancelled it if it was cancelled.
22. **Bryan filters and searches.** He can show Upcoming (the default), Today, Needs marking, Done, Missed, Cancelled or All, pick a date range, and search by company, person, email or phone. His choice stays when he refreshes the page. A long list loads in pages, so it stays fast.
23. **A company books, moves or cancels while Bryan has the page open.** The list and the counts change by themselves. He does not reload.
24. **Bryan opens one call.** He sees the company (with a link to its page in super admin), the person, their email, phone and note, both times, the call link, his own note, and the history: booked, moved, cancelled, by whom and when.
25. **Bryan marks a call done or missed.** Missed sends the company the "Sorry we missed you" email.
26. **Bryan marks one by mistake.** He can put it back. Putting a cancelled call back is refused if that time now belongs to someone else.
27. **Bryan cancels a call.** He gives a reason. The company is emailed and the time is free again.
28. **Bryan moves a call.** He picks a new free time from his own calendar. The same rules apply as for a company, except that Bryan may move a call to less than 12 hours away. The company is emailed the new time in its own zone.
29. **A company asks Bryan for a call by phone or WhatsApp.** Bryan books it for them: he picks the company, a time, and the person's details. The company is emailed, and the call shows on its portal card as if they had booked it.
30. **Bryan looks at his week.** A week view shows his hours, the booked calls and his days off. He can go back and forward a week, or jump to today, and click a call to open it.
31. **Bryan sets his hours.** He sets his weekly hours (more than one block a day if he likes), his time zone, the call length, a gap between calls, how much notice he needs, how far ahead companies can book, and his name, title, email and call link. A switch turns the whole calendar off.
32. **Bryan has the dentist.** He blocks part of a day, for example 2 to 4 PM. Those times are no longer offered to companies.
33. **Bryan takes a day off, shortens his hours or blocks time where calls are already booked.** Before saving, the page lists those calls and asks what to do with each. Nothing is left in place or cancelled without him choosing.
34. **Bryan has not set a call link.** The page shows a warning until he does.
35. **Bryan changes his own time zone.** No booked call moves. A call is one fixed moment; only how it is written changes.
36. **Bryan opens the older tracker** (Customer management, Onboarding calls). Its "Open calendar" button takes him to the Call Calendar.

### The rules

**Who and when**

- The call is offered to a company on the new portal in its first 30 days or on a free trial. The Northwind demo company always has it, so our team can see it.
- Only an owner can book, move or cancel. This is checked by our system, not only hidden on the screen.
- One live call per company. Booking again moves the call.
- One company per time. The second company to pick a time is told "Someone has just taken that time. Please pick another."
- The card goes away when Bryan marks the call done, or when the owner hides it.

**Bryan's calendar**

| Rule | Today's value |
|---|---|
| Call length | 30 minutes |
| Bryan's hours | Monday to Friday, 9:00 AM to 5:00 PM, New York time |
| Notice | At least 12 hours ahead |
| How far ahead | Up to 30 days |
| Days off and blocked hours | Set by Bryan |
| Gap between calls | None (Bryan can set one) |
| Taking calls | On (Bryan can switch it off) |

- Only the times the calendar offers can be booked. A time such as 9:07 is refused.
- A company sees what it is told when it is refused: too soon, too far ahead, Bryan is not available then, someone has just taken that time, Bryan is not taking calls right now.
- Changing the call length does not change calls already booked.

**Time**

- A call is one fixed moment. Each person sees it in their own zone.
- Bryan's hours and days off are in his zone.
- A time is never shown without the name of its zone.
- The same call reads the same time everywhere for the same person: the calendar, the booked screen, the card, the emails and the invite.
- The company's date and Bryan's date can be different. Bryan's 4:30 PM on a Monday is 2:30 AM on Tuesday in Karachi.
- When the clocks change in one place, a booked call does not move for the person whose clock did not change.

Bryan's 9:00 AM in New York, in winter:

| The company is in | Its time | Its date |
|---|---|---|
| Los Angeles | 6:00 AM | Same day |
| London | 2:00 PM | Same day |
| Dubai | 6:00 PM | Same day |
| Karachi | 7:00 PM | Same day |
| Sydney | 1:00 AM | The next day |

New York moves its clocks forward on 14 March 2027 and London on 28 March 2027. For those two weeks Bryan's 9:00 AM is 1:00 PM in London, not 2:00 PM.

**Emails**

| Email | To | When |
|---|---|---|
| Call booked | Company, and Bryan | At once |
| Call moved | Company and Bryan | On a move, by either side |
| Call cancelled | Company and Bryan | On a cancel, by either side |
| Reminder | Company | A day before, and an hour before |
| Sorry we missed you | Company | When Bryan marks a call missed |

- Every email gives times in the reader's zone with the zone's name.
- The booked, moved and cancelled emails carry a calendar invite with Bryan as the organiser. A move updates the same event and a cancel removes it.
- The same email is never sent twice, even if a button is pressed twice.
- The emails are short and plain, with no emojis.

**Not decided yet (to confirm with Ghulam)**

- A company can move or cancel its call at any time before it starts. A move must still give 12 hours' notice for the new time.
- "Owner" means the head admin and the admins of the company, as the card does today.
- A company that has a call booked keeps the card until the call is done, even if its 30 days or its trial end in between.
- When the call's time has passed and Bryan has not marked it, the owner can book a new time from the card. The old call is then recorded as missed.
- When a change of hours hits booked calls, Bryan chooses for each one: keep it, or cancel it and email the company to book again.
- Bryan must give a reason to cancel. A company may give one.
- After a cancel, the three "book your call" emails do not start again. The cancel email carries its own button to book again.
- A company can book again after a missed call as many times as it likes while the call is offered to it.
- Bryan gets no reminder emails. His Outlook calendar reminds him.

### What it does not do

- It is not the call step at the end of signup on drive-247.com. That is a separate feature.
- It is not the call offered when a company cancels its subscription. That is a different call.
- It does not read Bryan's Outlook or Google diary. His other meetings do not block times by themselves; he blocks them by hand.
- It does not send text messages, only emails.
- It does not let a team member who is not an owner book.
- It does not change the three "book your call" emails, only checks that they stop once a call is booked.
- It does not offer more than one host. Every call is with Bryan.

### How we know it is working

- Bryan's counts: calls today, this week, waiting to be marked, missed this month.
- Bryan's list filtered to Done shows how many calls were held, and Missed how many were not.
- The older tracker shows, for every new company, whether it has booked.
- Ghulam can open the Call Calendar at any time and see the same numbers Bryan sees.

## feat-009 · Companies by stage: customer health in three groups

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-009-customer-health-groups` · **From:** Bryan's document, item 1

### In one line

Super admin shows every rental company in one of three groups (fully operational, incomplete, on trial) with a six-item health checklist, an at-risk list, 30/60/90-day numbers, and an email to the team for every new signup.

### Why we have it

Active customers, half-finished setups and trials were all mixed in one list, and the health colour could say green for a company with no bookings. Bryan follows up with companies by phone: he needs to see who is fully running, who is stuck and on what, and who is on a trial, without opening Stripe.

### Who it is for

- **Bryan**, our onboarding specialist, who calls companies.
- **Our team (Ghulam, Neema)**, who watch who might cancel.

### What happens

1. **The team opens Customer Management → Health.** At the top, three cards show bookings across paying companies in the last 30, 60 and 90 days, and how many companies had one. Under them are four tabs. The old 0–100 score stays further down the page.
2. **Fully operational.** Paying companies with the website published, at least one car, Stripe connected and the Bonzah form sent. Each row shows its checklist ("6/6" with a tick or cross for each item), days since the last rental, the longest and average gap between rentals, days since the last login, and rentals in the last 30, 60 and 90 days.
3. **Incomplete.** Paying companies missing any setup item. Each row says exactly what is missing in plain words, for example "Stripe not connected" or "Bonzah form not sent", so Bryan knows what to help with on the call.
4. **Trial stage.** Everyone on a free trial, plus everyone who made an account but stopped at the card step. Each row shows name, email, phone, business, city and state, fleet size, how they heard about us, plan, whether a card was added, the trial end date, days left, whether the onboarding call is booked, and whether they saw the exit offer. Trials are kept out of the health numbers.
5. **At risk.** Paying companies likely to cancel, each with its reason: due to pay within 7 days with no booking in 30 days, no login for 14 days, a failed payment, or a scheduled cancellation.
6. **A new company signs up.** The team gets an email straight away with the person's name, email, phone, business, city and state, fleet size, how they heard about us, plan and portal link. It goes to the same list as Bryan's onboarding-call emails.

### Health checklist

Site published · at least one car · Stripe connected · Bonzah form sent · a booking in the last 30 days · a login in the last 14 days. The first four decide Fully operational or Incomplete; the last two show how active the company is.

### What it does not do

It does not change the 0–100 score, contact anyone by itself, or count test companies.

## feat-010 · Trial-ending reminder

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-010-trial-ending-reminder` · **From:** Bryan's document, item 8

### In one line

A company on its free trial is emailed 3, 2 and 1 days before its first payment, with the date, the plan, the price, and how to change plan or cancel.

### Why we have it

The signup card step promises "We'll email you 3 days before your trial ends". Until now trials got the payment reminder ("left to pay your subscription"), which does not say the trial is ending or how to change plan or cancel, and Bryan was sending some of these by hand.

### What happens

1. **Three days before the trial ends** the owner gets "Your Drive247 free trial ends in 3 days" from support@drive-247.com: the end date, the plan, the price, that the card is charged automatically that day, and a link to Subscription in their portal to change plan or cancel. Replies reach Bryan.
2. **Two days and one day before**, the same email again with the days left. A company that signs up with less than three days of trial gets only the latest one.
3. **A paying company** keeps getting the payment reminder, never the trial email.
4. **The team** sees the trial emails in Customer Management → Automation, and can edit their words there.

### What it does not do

It does not change when anyone is charged, and does not email companies on a paused or cancelled subscription.

## feat-011 · Portal activity

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-011-portal-activity` · **From:** Bryan's document, item 10

### In one line

Each company's first login, first car, published site, connected Stripe, sent Bonzah form and first booking are recorded with their date, and the team sees them in Health.

### Why we have it

Once someone starts a trial, our tracking stopped. What they do in their first days is the best sign of who will pay, and the health view needs it.

### What happens

1. **A company reaches a milestone** (its first car, its site published, and so on). It is recorded with the date, once, however it happened.
2. **The team opens Health.** The Incomplete and Trial stage tabs show the six milestones for each company, green when done with the date, grey when not yet.
3. **Companies that existed before** show what they had already done, dated from our records.

### What it does not do

It does not track renters, send anything, or slow down the portal.

## feat-012 · Exit offer on every signup step and the website

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-012-exit-offer` · **From:** Bryan's document, item 5

### In one line

The one-time "20% off your first 3 months" offer, until now only on the card step, also shows on the earlier signup steps and, in a softer form, on the website's pages, once per visitor, tracked by page.

### What happens

1. **Someone leaves the signup before the card** (closes it, presses Escape or Back). The offer shows once. If they take it, they carry on and the code is already applied at the card step.
2. **A visitor is about to leave a website page** (on a laptop, after a few seconds). A softer box says "Start your free trial" with 20% off your first 3 months; "Start my free trial" opens the signup with the code applied.
3. **Nobody sees it twice**, whichever page they saw it on, and it never shows to someone who already has a code, is signed in, or during a campaign such as Black Friday.
4. **The team sees where it works**: every shown, taken and dismissed offer records the page.

## feat-013 · Booking-site SEO

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-013-booking-seo` · **From:** Bryan's document, item 2 · v2 sites only

### In one line

Operators get found on Google: every car's page has its own title, description and keywords, they can make a page for each city, zip code or airport they serve, and every booking site carries structured data and a full sitemap.

### Why we have it

Operators keep asking why they get no bookings, and many do not know how to do SEO. Local pages and properly set-up car pages are what show up when renters search locally ("Toyota Corolla rental in Philadelphia", "car rental Tampa airport").

### What happens

1. **Every car already has good search text.** Its page is titled from its year, make, model, city and price, for example "2022 Toyota Corolla rental in Philadelphia, PA | Northwind Rentals", without the operator doing anything.
2. **The operator can change it** in the car's Listing tab, under Search (Google), with a preview of how it shows on Google, or press "Fill in automatically" to start from the automatic text.
3. **The operator adds a local page** in Website → Settings → Local pages: they pick City, Zip code or Airport, type the place, and press "Draft from my details". The draft is written from their own cars, prices, pickup places, delivery and age rule, so it is unique to them. They edit it and switch it live.
4. **A page that is too alike** another of theirs (only the city swapped) is flagged, because Google ranks those pages lower.
5. **Renters find the page** at /car-rental/tampa: the operator's text, their cars with prices, and a button to book. It is linked from the site's footer under "Areas we serve".
6. **Google understands the site**: each car page and local page describes itself in structured data, and the sitemap lists every page, car and local page, on the operator's own domain when they have one.

### What it does not do

It does not buy ads, submit the site to Google for the operator, or change the original (v1) booking sites.

## feat-014 · Review requests after each rental

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-014-review-requests` · **From:** Bryan's document, item 12

### In one line

After a rental is returned, the renter is asked once, by email and by text when the company has texts, for a review on the company's Google Business Profile.

### Why we have it

Real Google reviews are one of the biggest signals in local search, and they build trust on the booking site. It goes hand in hand with the SEO work (feat-013).

### What happens

1. **The company adds its review link** in Website → Settings → Google reviews (Google Business Profile → "Ask for reviews" → copy the link). Only a Google link is accepted.
2. **A rental is returned.** Within 15 minutes the renter gets "How was your trip with <company>?" with a "Leave a review" button that opens the company's Google review page, and a short text when the company sends texts.
3. **Each renter is asked once per rental.** Nothing is sent for rentals that ended before the link was added, still open, or cancelled.
4. **Nothing is pre-written.** The renter writes their own review on Google.
5. **The company sees** how many requests have gone out.

## feat-015 · Own web domains for every company

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-015-own-domains` · **From:** Bryan's document, item 13

### In one line

Every company on the new portal can put its booking site on its own domain (name.com) by itself, with HTTPS done for them, and onboarding points them to it.

### Why we have it

Search rankings build up on whichever domain a site lives on. On a drive-247.com address the operator's SEO effort is not fully theirs; their own domain is better for them, and "the rankings you build are yours" is a strong selling point.

### What happens

1. **A new company sees "Use your own web domain"** in its setup checklist, with a short reason, and opens the domain screen from it.
2. **They type their domain** and get the DNS records to set; the screen checks by itself and says when it is live. HTTPS is set up for them.
3. **Their drive-247.com address keeps working**, so nothing breaks while the domain is being set up.

## feat-016 · Team test mode

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-016-team-test-mode` · **From:** Bryan's document, item 9

### In one line

When someone from the team signs up on the live website to test it, the signup runs on Stripe's test mode, the company is a test company, and it stays out of the numbers.

### Why we have it

Team members testing the signup were creating live trials on real cards, which would be charged unless cancelled, and the real signup numbers in Stripe and PostHog were harder to read.

### What happens

1. **A team member signs up** with a team address (anyone @cortek.uk, @cortek.io or @drive-247.com, or an address added to the list). The card step is in test mode: a test card works and no real card is charged.
2. **Their company is a test company**, so Health, the newsletter and other reports leave it out.
3. **In Signups** their rows are hidden unless "Show team signups" is ticked.
4. **The team manages the list** in Signups → Team accounts.

For testing without touching the live site at all, the staging and ray sites remain the place to go.

## feat-017 · Monthly "your results" email

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-017-monthly-results` · **From:** Bryan's document, item 11

### In one line

At the start of each month every live company gets an email with last month's bookings, the money they kept against what a marketplace would have taken, and one thing to try.

### Why we have it

Bryan's main point about cancellations: companies do not want to pay for a platform when they cannot see what it is earning them. Showing the value every month helps prevent that.

### What happens

1. **On the 1st of the month**, each live company's owner gets "Your November: 12 bookings, $4,310 kept" from support@drive-247.com.
2. **The email shows** the bookings, the money that came in, the money they kept (the same figure as the "Money you kept" card in Insights), and what a marketplace taking 25% would have kept.
3. **One suggestion**, the most useful for them, with a button: connect Stripe, add photos to the cars without them, publish the website, add a local page, or add the Google review link.
4. **A company with no bookings** gets a short, kind version offering a free call with Bryan instead.
5. **Replies go to support@**, so they reach Bryan.

### What it does not do

It does not email test companies, paused companies, or anyone twice for the same month.

## feat-018 · Drive247 vehicle finder

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-018-vehicle-finder` · **From:** Bryan's document, item 3 · Version 1

### In one line

A renter types a zip code on drive-247.com and sees cars from our rental companies nearby; "Book" sends them to that car on the company's own booking website, which keeps the customer and the payment.

### Why we have it

It answers operators' biggest question, "how do I get bookings?", and it is a strong point in demos: "we also list your cars for you".

### What happens

1. **A renter opens "Find a rental car"** (in the drive-247.com footer) and types their zip code.
2. **They see cars within 50 miles**, nearest first: a photo, the car, the company, how far away, and the price a day.
3. **They press Book** and land on that car on the rental company's own website, where they book and pay as usual.
4. **Only companies that are fully up and running are listed**: paying, website published, cars added, Stripe and Bonzah done.
5. **We count every renter we send**, per company, so we can show operators the visits we sent them (Health → Fully operational).

### What it does not do

Version 1 has no renter accounts, payments or reviews on Drive247, and is not a marketplace: the booking and the money stay with the company.


## feat-019 · New Year offer: NEWYEAR20

**Status:** Live since 2 December 2026 · **Built by:** Haris · **Folder:** `feat-019-new-year-offer`

### In one line

Black Friday is over, and the New Year offer follows it: 20% off the first 3 monthly payments for every new signup, from go-live until Thursday 31 December, 11:59pm Eastern.

### Why we have it

The Meta ad for the New Year is ready ("My New Year deal. Twenty percent off Drive247. Three whole months!", "Ends December thirty-first."). Someone who taps the ad must see the same 20%, the same prices and the same end date on the banner and at the card step, or they stop trusting the offer. It must be live on drive-247.com by Thursday 3 December, 12pm UK, so the ad can be switched on.

### Who it is for

- **A new company owner** who taps the ad or visits drive-247.com in December.
- **Someone who started during Black Friday** and has not added a card yet.
- **Someone on a free trial with no card**, whom Bryan sends his link.
- **Neema**, who runs the ads and needs the numbers.

### What happens

1. **A visitor opens drive-247.com.** A bar at the top says "New Year offer: 20% off your first 3 months. Ends 31 Dec." with a "Start free trial" button. It replaces the Black Friday bar.
2. **They look at the prices.** Each plan shows its price for the first 3 months: Starter $103.20 (was $129), Growth $183.20 (was $229), Scale $279.20 (was $349). Under each price: "20% off for your first 3 months. New accounts only. Ends 31 Dec, 11:59pm ET." (added 2 Dec at Neema's request).
3. **They sign up.** They don't type a code: NEWYEAR20 is applied to every new signup by itself.
4. **They reach the card step.** It says "$0 today", then "~~$229~~ $183.20/mo for 3 months, then $229", and "No charge today. Your first payment is on [the day their trial ends]." Under it: "New Year offer: 20% off your first 3 months" and the fine print "20% off your first 3 monthly payments after the 14-day free trial. New accounts only. Ends 31 Dec 2026, 11:59pm ET."
5. **They try to leave.** The popup says "Your New Year price is saved until Thu 31 Dec", "20% off your first 3 months, plus 14 days free", and offers "Email me a link to finish later".
6. **They add their card.** The 14-day trial starts. Their first 3 payments are 20% off; the 4th is the full price.
7. **Stripe shows the code.** The customer and the subscription both say `promo: NEWYEAR20`, and the customer's phone number is there.
8. **The offer ends.** At midnight Eastern on 1 January the bar disappears and the prices and the card step go back to normal by themselves. Nobody has to switch it off. People who signed up before then keep their 20% for their 3 payments.
9. **A Black Friday signup comes back.** The five people who stopped at the card step after Black Friday (Rene Castro, Robert Whitmore, Rodney Brown, Abdelbari Messaoui, Sandro Neris) already have 30% off on their unfinished signup. They keep the 30% if they add a card before their trial ends, even through Bryan's New Year link.
10. **Someone with an earlier, smaller discount comes back.** They get the New Year 20% instead. Never both.
11. **Bryan sends his link** `drive-247.com/?signup=start&promo=NEWYEAR20` to someone on a free trial with no card. They sign in and get NEWYEAR20 at the card step.
12. **Someone who already has a card on file** does not get NEWYEAR20 by themselves. As with Black Friday, Neema decides and the team adds it by hand.
13. **Neema reads the numbers.** PostHog's `signup_opened`, `signup_account_created` and `signup_trial_started` carry `promo_code: NEWYEAR20` (BF30 for someone keeping it).
14. **The ad's link keeps its tracking.** `utm_campaign=newyear26` and `utm_content` (`ny_sal_offerfirst` for the Big Sal video, `ny_static_zero` for the image ad) go through the signup as they do today, and `?promo=NEWYEAR20` on the link applies the same offer.
15. **Someone opens the ad inside the Facebook app.** At the card step they can also press "Email me a link to finish in Safari or on your computer". The email's link opens the signup on the New Year price. (Sandro and LeQuint both stopped at this step after Black Friday.)

### The rules

- 20% off the first 3 monthly payments after the 14-day free trial, on every plan. New accounts only.
- Applied by our server to every new signup while the offer runs. Another code typed during the offer is refused, as during Black Friday. A referral link still credits the referrer.
- Runs from go-live to Thursday 31 December 2026, 11:59pm Eastern (Friday 1 January, 4:59am UK). It switches off by itself.
- Someone still at the card step keeps the better of the discount they were given earlier and the New Year one, until their trial ends. Never both.
- People with a card already on file are not changed automatically.

### What it does not do

- It does not change anyone who is already paying.
- It does not add a timer or a countdown to the site.
- It does not change the Black Friday signups who already added a card: they keep BF30 as Stripe holds it.

### How we know it is working

- Super admin → Promo codes → Campaigns shows "New Year 2026" as Running and how many companies redeemed NEWYEAR20.
- Stripe: new subscriptions carry `promo: NEWYEAR20`, with 3 discounted invoices.
- PostHog: `signup_trial_started` with `promo_code = NEWYEAR20`, split by `utm_content`.
- When it goes live, Neema gets a message "NEWYEAR20 live" with the time and a screenshot of the card step showing the 20% price.

## feat-020 · New accounts connect Square live

**Status:** Built 3 December 2026 · **Built by:** Haris · **Folder:** `feat-020-square-connect-live`

### In one line

A company on the new portal presses "Connect Square" and gets Square's real sign-in page, and once connected its card payments go to its real Square account.

### Why we have it

On 3 December Dunn Tranportaion pressed "Connect Square" and got Square's test page: "To start the OAuth flow for a sandbox account, first launch the seller test account from the Developer Console." Every new account starts in Square's test mode, and the new portal has no test/live switch, so no new company on the new portal could connect its real Square account. Proven Rentals would have hit the same.

### Who it is for

- **A company owner on the new portal** who takes payments with Square.
- **Bryan**, who sets them up.

### What happens

1. **The owner presses "Connect Square"** under Integrations. Square's normal sign-in page opens.
2. **They sign in and allow access.** They come back to the portal, connected.
3. **Their account switches to live by itself** once the connection can take cards (an active card location in the account's currency). Their booking site's card payments go to their Square account.
4. **If their Square account can't take cards yet** (no active location, or a different currency), they are told, and nothing is switched.

### The rules

- Only accounts on the new portal change. Accounts on the old portal keep their own Test / Go live switch.
- An account is never switched to live without a Square connection that can take cards.

### What it does not do

- It does not move Rental Kingdom's existing test connection; that is settled with the owner.
- It does not change the old portal's Payments page.

### How we know it is working

- Dunn's portal shows Square connected, `square_connections` has a live, active row for Dunn, and `tenants.square_mode` is `live`.
- Dunn's first booking payment shows in their Square dashboard.

## feat-021 · "Skip for now" on the card step

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-021-card-skip` · **Brief:** Neema, "Build spec: Skip for now on the card step", 2 December 2026

### In one line

A new signup can press "Skip for now, I'll add it later" on the card page and go straight into their portal; the portal and four emails then ask for the card, and with no card by the end of the 14-day trial the account closes, exactly as today.

### Why we have it

Many people make an account and stop at the card page. Letting them in first lets them set up their cars and booking site and see what they get before they are asked for a card. Everything sits behind one switch, so it can be turned off without a release.

### Who it is for

- **A new company owner** who is not ready to give a card on day one.
- **Neema**, who switches it on and compares card-first trials with skippers.
- **Bryan**, who follows up with people who have no card.

### What happens

1. **The card page.** The main button still says "Start my free trial" with the card form. Under it, a smaller link: "Skip for now, I'll add it later". Above the form: "No charge today. Your trial is free until [trial end date]." The New Year price shows exactly as now. Apple Pay and Google Pay show where the device supports them.
2. **They press Skip.** Their portal is built, they are signed in and land on the portal home with the welcome state. The leave popup is not shown to someone who pressed Skip.
3. **A banner on every portal page** while there is no card: "Your free trial ends on [date] ([n] days left). Add a card to keep your account and booking site." with an "Add card" button. It can't be dismissed. In the last 3 days it turns amber and says "Your account closes on [date]".
4. **Add card** opens the same card form as the signup (with Apple Pay and Google Pay). The card becomes the default for their Drive247 subscription. The trial end date stays the same; the trial never restarts.
5. **Their discount.** If they signed up while NEWYEAR20 was running, they get NEWYEAR20 when they add the card, even after 31 December. If they already have BF30, they keep BF30. Never both.
6. **Publishing needs a card.** They can set up everything (cars, Stripe connection, branding) and preview their booking site, but publishing it to take real bookings needs a card. On "Publish" they see the card form: "Add a card to go live. No charge until [date]." After the card is added, publishing goes ahead in the same click.
7. **Four emails** while there is still no card, each with one button "Add card" that signs them in to the portal with the card form open. Day 1 "Welcome to Drive247: 3 things to set up first", day 7 "You're halfway through your free trial", day 12 "Your free trial ends in 2 days", day 13 "Your Drive247 account closes tomorrow". They stop the moment a card is added. When NEWYEAR20 or BF30 applies, each email says so.
8. **The trial ends with no card.** The account closes, exactly as today.

### The rules

- One switch, `card_skip_enabled`, in super admin. It starts **off**: off means today's signup exactly, card page included.
- Turning it off while people are mid-trial: existing skippers keep their banner and emails; only new signups lose the Skip link.
- Meta's StartTrial is sent only when a card is added (through the pixel and the Conversions API), never on a skip, so the ad campaigns keep optimising for real trials. A skip sends a report-only custom event, TrialNoCard.
- A card that is declined or fails 3-D Secure shows the error on the card form and leaves them on their no-card trial. Nothing is cancelled.
- A card added on the last day works, as long as it is before the trial end time.
- Several accounts from one person: today's behaviour, and the reminder emails go once per email address.
- Inside the Facebook app Apple Pay can't show; the "email me a link to finish in Safari" option stays next to the card form.

### What it does not do

- It does not change the trial length or charge anyone earlier.
- It does not change people who already added a card.

### How we know it is working

- PostHog: `signup_card_skipped`, `card_added_later` (with where they added it: banner, an email, publish, Bryan), `card_reminder_email_sent`.
- Stripe: the subscription carries `d247_card_skipped: true` and `d247_card_added_at`, so on Wednesday 23 December Neema can compare card-first trials with skippers.
- Super admin → Retention → Signups shows a "No card" badge, days left, "skipped" or "left at card page", and a filter "No card, trial ends in the next 3 days".
- By Tuesday 8 December Neema gets a screenshot of the card page, the portal banner, and the Meta test events showing no StartTrial on a skip. She switches it on on Wednesday 9 December.
