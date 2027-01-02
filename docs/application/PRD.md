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
| 005 | Billing, subscriptions and add-ons | Being built | How a rental company pays Drive247: plan, changes, pause, cancel, failed cards, add-ons, discounts on the bill and billing emails. |
| 006 | Website editor and website numbers | Being built | A rental company edits every page of its booking website by clicking on the page itself, publishes when ready, and sees real numbers for who visits and who books. |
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
| 022 | Vehicles | Planned | How a company adds, prices, lists, changes, retires and removes its cars, and how cars tie into bookings. |
| 023 | Texts and calls through Telnyx | Planned | Every company texts and calls through its own Telnyx account. A company still on Twilio keeps it until it connects Telnyx; new connections are Telnyx only. |
| 024 | Customers | Being built | Staff keep a record of every renter, and each renter has an account to see rentals, pay, sign and manage their details; a full QA pass and its fixes. |
| 026 | Installments with Klarna | Being built | A renter splits the cost with Klarna, the company gets the full amount up front, and Drive247's own installment plans are removed. Northwind only for now. |
| 028 | Messages: in-app, SMS, email and calls | Being built | Staff talk to each customer in one place by in-app message, text, email or call, and nothing a customer sends is lost; a QA pass and its fixes. |
| 029 | Rentals fixes | Being built | Nine fixes from testing how rentals are made: promo codes, failed drafts, extras after pickup, live pages, cancelling, sign-up by invite. |
| 030 | New Rental takes payment three ways, with extras | Being built | Staff making a rental choose card on the screen, paid in person, or an emailed payment link, and can add extras. |
| 031 | Agreements QA | Being built | Rental agreements go out, get signed and show as signed on every screen, with the right wording and the total the renter paid. |
| 032 | Notifications and emails QA | Being built | Staff, renters and our team are told once, in the right place, when something happens on a rental; a QA pass and its fixes. |
| 033 | Split payments, one kind of rental, and v2 links | Being built | On v2 a rental always has an end date and a long one can be paid in parts; every company still on v1 also gets a v2 address of its own. |
| 034 | Final invoice | Being built | When a trip is over, staff see a correct final invoice and send it to the customer in one email with the company's own wording. |
| 035 | Growth: Leads | Being built | A company connects its Facebook, Instagram or Google ad forms and works every enquiry on a board from first contact to booked, with emails and texts that can send themselves at each step. |
| 042 | Tables on a phone | Being built | On a phone, a table stays a table and swipes sideways. |
| 043 | Date boxes on a phone | Being built | On a phone, an empty date box says "Select date" and shows a calendar. |
| 044 | Simpler rentals | Being built | The Rentals list shows which cars are late and what is owed, and each rental says what it needs at the top. |
| 048 | January offer: JAN20 | Live | 20% off the first 3 monthly payments for anyone who signs up by 31 Jan and adds a card during their 14-day trial, with the same words on the ad, the banner, the prices and the card step. |



## feat-001 · Account creation and the account

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-001-account-creation`

### In one line

A new rental operator signs up for Drive247 in three short steps on their phone, lands in their own portal straight away, and confirms their email and picks a password when they add their first vehicle or customer.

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

7. **The new operator adds their first vehicle or customer.** Nothing about codes or passwords is asked when they arrive: they see the quick tour and can look around. When they press the last button on their first vehicle or customer, one window opens: "Verify and secure your account". We email them a 6-digit code at that moment. They enter it, choose a password in the same window, and their vehicle or customer is saved. After that they can sign in from any device.
8. **They type the wrong code.** They are told it is wrong and how many tries are left. After 5 wrong tries the code stops working and they ask for a new one.
9. **The code has expired or never arrived.** They tap "Send a new code". The new code replaces the old one.
10. **They typed their email wrong at signup.** The code went nowhere. In the same window they tap "Wrong email?", correct the address, and a new code goes to the right one. The account now uses the corrected email.
11. **They close the window without finishing.** Nothing is saved, and what they typed is still in the form. Pressing the button again brings the window back. Three days after signing up, if they still have not done it, the window opens by itself and the portal waits until it is done.
12. **They closed the browser before choosing a password.** They come back on another day, or on another device, and have no password. On the sign-in page they tap "Email me a sign-in code", enter the code from their email, and are in. They choose a password in the window from story 7.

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
21. **They pick a Google account with a different email.** It is refused, and the message names both emails: the one they chose and the one to choose instead. Nothing is connected. This keeps two people from ending up in the same account.
22. **They try to remove their only way of signing in.** It is refused with a message saying they need another way in first.
23. **An operator with Google connected changes their email.** Google is disconnected, because it no longer matches, and they are told so. They sign in with the new email and their password, and can connect a Google account with the new email if they want.

**Staff members**

24. **An operator invites a staff member.** The staff member is given a temporary password. The first time they sign in, they are asked to choose their own password, with a code sent to their email first. They do not see the window from story 7.

### The rules

- Signup has three steps: about you, business, card. The about you, business and card screens look the same as before.
- A password has at least 12 characters, with an uppercase letter, a lowercase letter and a number.
- An email code has 6 digits, lasts 30 minutes, and allows 5 tries. A new one can be sent; it replaces the old one.
- Confirming the email and choosing a password are required for everyone who signs up with an email. It is asked for when they save their first vehicle or customer. Three days after signup, the portal is blocked until it is done.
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
2. **The owner opens the calendar.** From the card, from the last stop of the quick tour (booking there is optional), or from a link in one of our emails. They see a month with the free days marked. Every time is shown in their own time, with the name of the zone written beside it, for example "7:00 PM, Karachi time".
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

## feat-005 · Billing, subscriptions and add-ons

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-005-billing-subscriptions-add-ons`

### In one line

Everything about how a rental company pays Drive247: its plan, changing it, pausing, cancelling, a card that fails, add-ons, the discounts on its bill, and every email and reminder around them.

### Why we have it

A rental company should always know what it will pay, when, and why, and the bill should match what the portal promised to the cent. Today some of this works, some of it is missing, and some of it does not match what we decided. Ghulam set out the decisions and the gaps on 30 November 2026. This feature walks every flow, fixes what is wrong, builds what is missing, and proves each money number on a real Stripe bill.

It is built in slices. The first slice is **discounts on the bill**: how a referrer's reward, a promo code, a leave offer, a loyalty reward and a discount from our team sit together on one bill. The other slices are listed under "What happens" and are written out in full as each is built.

### Who it is for

- **A rental company**: a company that pays Drive247 every month.
- **A referrer**: a rental company whose code brought in other companies, and who earns money off its own bill for it.
- **Ghulam and our team**: who set prices, give discounts, approve cancellations and look after a company whose card failed.

### What happens

**Discounts on the bill (first slice)**

1. **A referrer reaches a reward level.** Sunset Rentals is on Growth at $229 a month. One company it referred pays its first bill, so Sunset reaches the first level. Within 15 minutes its subscription carries the reward: 10% off every bill. Its next bill is $206.10.
2. **A referrer moves up a level.** A third referred company pays its first bill. Sunset moves to 20%. The 10% reward is taken off and the 20% reward put on, in one change. The next bill is $183.20. There is never more than one referral reward on a bill.
3. **A referrer drops a level.** One referred company cancels, and Sunset is back to 2 that count. The next bill goes back to 10%. If no company counts any more, the reward comes off and the bill is the full price again.
4. **A referrer still has its own signup discount.** Sunset joined with BF30, 30% off its first 3 bills, and has since reached the 10% level. Both stay. The signup discount is taken first and the reward is taken from what is left: $229 less 30% is $160.30, less 10% of that is $144.27. They are never added into 40%.
5. **Our team gives a one-off discount.** Ghulam gives Sunset $20 off its next bill from super admin. The referral reward and the signup discount stay. The reward is still taken last.
6. **A referrer accepts the leave offer.** Sunset starts to cancel, is offered 10% off its next bill, and accepts. The offer joins the other discounts; the referral reward stays and is still taken last.
7. **A referrer changes plan.** Sunset moves from Growth to Scale. Its referral reward follows it to the new plan and keeps its level. Its signup discount, if it still has bills left, moves for exactly those bills.
8. **A referrer's reward never touches an add-on or a usage charge.** The reward is money off the plan. An add-on line or a charge for a premium check on the same bill is billed in full.
9. **The referrer sees it.** Under Billing, Referrals, Sunset sees its level, the reward on every bill, and how much it has saved so far. Each bill's receipt lists every discount as its own line.

**Other slices (to be written in full as built)**

10. **Plans and plan changes.** An upgrade is charged straight away for the rest of the month. A downgrade starts on the next bill, with no credit.
11. **Pausing.** A company pauses for 1 or 2 months and is not billed while paused.
12. **Cancelling.** A company asks to cancel. A person on our team approves it within one working day, and the team is reminded if nobody has.
13. **A card that fails.** The company keeps working for its grace window of 7 days, is told each day, and is stopped when the window ends. Paying the bill brings everything back by itself.
14. **Add-ons.** CheckMyDriver, Inshur and Turo Sync cost $20 a month each, for every company on the new portal. A company can add or remove one itself; a removed add-on runs to the end of the month, with no refund.
15. **Credits end.** Every service that costs credits today becomes free. Credits already held are left as they are and are never asked for again.
16. **Billing emails.** Our own emails for a trial ending, a failed card and each reminder, access stopped, and a cancellation. The receipt stays Stripe's.

**Checked on the test site so far (30 Nov – 1 Dec 2026)**

17. **A company with an add-on changes plan.** Northwind has Twilio Messages at $20 a month on its bill and moves from Starter to Growth. It confirms in our own dialog, the difference ($130.00) is charged to its saved card, and only the plan line changes: the add-on and its free first month stay. If the card fails, the plan stays as it was. (Before, Stripe refused any plan change while an add-on was on the bill.)
18. **A company adds an add-on.** Nothing is charged today. The next bill shows the $20 line and a "first month free" line taking it back off. A company that drops it before that bill and adds it again still gets one free month, never two.
19. **A company says the price is too high.** It is offered 10% off its next bill, and the offer shows exactly what the next bill will be. Hamza Both Rounds (Starter, BF30, 30% referral reward) is offered $56.89, and Stripe bills $56.89. The offer is made once per company; the second time, the company goes straight to the cancellation request.
20. **A card fails.** The company is marked as payment due at once. Its sidebar says "Your payment is due", Billing opens on a "Payment required" card with a button to pay the bill and one to change the card, and the failed bill has its own Pay now link. When it pays, everything comes back by itself and the Pay now link goes.
21. **A new company is never pulled away from Billing.** The first-rental walkthrough steps aside while a payment is due and never runs on Billing or Settings. (Before, it pulled a new company back to the dashboard every time it opened Billing, so it could not pay.)
22. **A company whose payment failed is never told it went through.** The "Your subscription is active" greeting shows only for a subscription that is really running.

Not yet as decided, and to be built: a downgrade still takes effect at once with a credit (story 10 says end of the month, no credit); no email is sent when a card fails (story 16); Stripe retries a failed card every few days, not every day (story 13); add-ons are still Northwind only and credits are still charged (stories 14 and 15). Not yet checked by hand: pausing, the grace window running out, and cancelling a plan that has an add-on.

### The rules

- Discounts on one bill are taken one after the other, each from what is left. They are never added together.
- The referral reward is always taken last.
- A referrer has at most one referral reward on its subscription at a time.
- Reward levels: 10% off every bill from 1 subscribed referral, 20% from 3, 30% from 5. The level is the one reached; levels never add up.
- A referred company counts only once it has paid a bill after its trial, and only while it stays subscribed.
- A change in level shows on the next bill, not on a bill already made.
- The referral reward is money off the plan only, never off an add-on or a usage charge.
- Each percent is worked out to the nearest cent, half up, the same way Stripe does.
- Plans: Starter $129, Growth $229, Scale $349 a month.

### What it does not do

- It does not give a referrer money back for bills already paid.
- It does not let a referral reward take a bill below $0, or carry anything over to a later bill.
- It does not change what a renter pays a rental company.
- It does not cover the UK Stripe account.

### How we know it is working

- In Stripe, every referrer's subscription carries exactly one referral reward, and it matches the level shown on its Referrals page.
- A test company's real Stripe bill, with two or three discounts on it, matches the amount worked out by hand to the cent.
- The "saved so far" on a referrer's page equals the sum of the reward lines on its paid bills.

## feat-006 · Website editor and website numbers

**Status:** Being built · **Built by:** Hamna · **Folder:** `feat-006-website-editor`

### In one line

A rental company edits every page of its own booking website by clicking on the page itself, chooses which pages are public, and sees real numbers for how many people visit the site and how many of them book.

### Why we have it

Every rental company on Drive247 gets its own booking website. Before this, only the home page could be changed, and only partly. The other pages showed our default words, a company could not add its own reviews or questions, and the website dashboard in the portal showed sample numbers, not real ones. Ghulam asked for every page to be fully editable on the page itself, for a company to decide which pages are public, and for the dashboard to show real visitors and bookings. A company that can make the site its own, and can see that it brings in bookings, is more likely to send its customers there and to stay with us.

### Who it is for

- **A company owner or manager**: edits the website from the portal and reads its numbers.
- **A visitor**: someone looking at the company's website to rent a car. They see only what has been published.
- **A signed-in customer**: a visitor who has an account with the company and is signed in.
- **Our team (Ghulam)**: who wants every company's site to look like its own and wants proof that the site brings bookings.

### What happens

**Editing a page**

1. **The owner opens the website editor.** In the portal they switch to Website and pick a page from the list: Home, About Us, Our Fleet, Reviews, Promotions, Contact, Blog, Privacy Policy, Terms & Conditions or Site Settings. The real page opens inside the portal, the same as a visitor would see it.
2. **The owner changes some words.** They click any heading, sentence, button label or number on the page and type. Pictures that are drawings are part of the design and cannot be changed.
3. **The owner changes where a button goes.** They click the button and choose "Change link". They pick one of their own pages or type a web address.
4. **The owner hides a section.** Sections have a Hide button. A hidden section stays in the editor, faded, so it can be shown again. Visitors do not see it.
5. **The owner picks an icon.** Where the page shows small icons, for example the booking steps, they click the icon and pick another from a list.
6. **The owner makes a mistake.** They press Undo, or Ctrl+Z, and the last change goes back. Redo puts it back again.
7. **The owner looks at the page on a phone.** A switch shows the page at phone width, the way most visitors see it.
8. **The owner sets how the page shows on Google.** Each page has a Google panel: the title, the short description, search words, a picture and words for when the link is shared, and a switch to hide the page from Google. The preview in the panel shows the same title and description Google gets. Every page tells Google its one real address, and every page has a picture when shared: its own, else the site's, else the home page's, else the logo. A blog post uses its cover photo.

**Publishing**

9. **The owner is happy with the changes.** They press Publish. Visitors now see the new version. Until then, visitors keep seeing the old one, and the editor says "Saved, but visitors will not see it until you publish".
10. **The owner publishes a page for the first time.** The page becomes public. Before that, visitors see our default page in its place.
11. **The owner takes a page down.** They press Unpublish page. Visitors see our default page again. The home page cannot be taken down: the editor says "Your home page is always published".

**Each page**

12. **Home.** Every text can be changed, every section hidden, the cars can be put in a new order, and the reviews and questions can be added, changed and removed.
13. **About Us.** Every text and button can be changed, and the page has its own button at the bottom with its own words and link.
14. **Our Fleet.** The heading and the words about prices can be changed. The owner can put the cars in a new order or hide a car from the website. The line "7 cars · from $45 a day" is worked out from the cars themselves, so it is always true; the owner can only hide it. To change the price, they change the car's price in Vehicles.
15. **Reviews.** The owner adds, changes and removes reviews, and changes the summary at the top and its links. Beside the summary, "Rented with us recently?" asks past renters for a review, with a "Leave a review" button. It shows with these words until the owner writes their own, and the owner can hide it.
16. **Promotions.** The owner's promo codes can be shown on the website. Each code has a "Show on site" box. An "Add promo code" button in the editor makes a new code without leaving the page, and an "Edit" button on each code card opens the same form to change its name, code, discount and dates.
17. **Contact.** Every text can be changed. The address and the hints inside the contact form are changed through a small form beside the page. The map shows the business address and moves when the address changes; an "Edit address" button beside it opens the same form. A visitor who clicks the map gets the business's own Google Maps link if the owner pasted one in that form, otherwise a Google Maps search for the address. The opening hours come from the company's working hours in Settings. The email and phone on the Contact page are the same ones as in Site Settings: changing them on either screen changes both.
18. **Blog.** A bar at the top says whether the blog is on and has three buttons: Write a new post, All posts and drafts, and Turn blog off (or on). Each post card is one link: clicking it opens that post in the post editor, where its picture, title, category, text, date and draft or published state are changed. A live post can be changed without taking it down: "Save changes" updates it on the website straight away.
19. **Privacy Policy and Terms & Conditions.** The whole text can be changed, with headings and lists.
20. **The menu at the top and the footer.** The owner renames, moves, adds and removes menu links and footer links, adds and removes footer columns, and changes where each link goes. A Blog link only shows to visitors while the blog is on.

**Site Settings**

21. **The owner opens Site Settings.** It is split into four groups, with a bar at the top that jumps to each and shows which one they are reading: Business details, Logo and footer, Google and sharing, and Optional parts.
22. **Business details.** One phone number and one email for the whole website, then the address and an optional Google Maps link. The same details in Settings, Company details change too, and the other way round. A field left blank uses the company's own details, and the note under it says so.
23. **Logo and footer.** The website logo (the portal's own logo stays in Settings, Branding), the footer's short line and copyright line, and the social media links that show as icons in the footer and on the About page. A blank footer line shows our default words, which are shown greyed in the box.
24. **Google and sharing.** The site title, description, picture for shared links and the Google tag for the whole site. A page without its own settings uses these.
25. **Optional parts.** The blog switch, and a notice banner across the top of the website for a closure or delay.

**Pictures**

26. **The owner uploads a photo from a phone or camera.** The portal makes it smaller before sending it, so it uploads in seconds instead of minutes and the website loads faster. It still looks sharp on the website.

**The website's numbers**

27. **A visitor opens the website.** Each page they open is counted, with where they came from (Google, Google Maps, Facebook, Instagram, another search engine, another website, or typed the address), and whether they are on a phone, a tablet or a computer. Nothing that names them is kept.
28. **The owner opens the website dashboard.** They pick 7, 30 or 90 days and see:
    - visitors, bookings from the site, the share of visitors who book, and signed-in customers, each compared with the period before;
    - visitors by day, with the period before as a dotted line;
    - the path from visit to booking: visited, looked at the cars, opened a car to book, booked and paid;
    - bookings by day or by week, with the total, the best day, the average a day and the period before;
    - where visitors came from, the most viewed pages with the time spent on each, and phone against computer;
    - how many people have the site open right now.
29. **There is no earlier period to compare with.** No up or down arrow is shown, rather than a false "0%".
30. **There are no visits yet in the chosen period.** Each box says "No visits in this period yet."
31. **The owner edits the site in the portal.** Their own looking around in the editor is not counted as visits.

### The rules

- The home page is always published.
- Page words, sections, links, the menu, the footer and Site Settings wait for Publish. Reviews, questions, blog posts and promo codes change on the website as soon as they are saved.
- Pictures that are drawings cannot be changed. Photos the owner uploaded can.
- The car count and the lowest price are worked out from the cars. They can be hidden, not typed.
- A promo code shows on the website only when its "Show on site" box is ticked.
- A ticked promo code that has not started yet shows as "Coming soon" with its start date, and its code stays hidden until that day, so nobody copies a code that checkout would refuse. After its end date it leaves the site.
- The review request on the Reviews page shows unless the owner hides it.
- A review the owner added but never wrote is not shown to visitors.
- When promo codes are listed, the "check back soon" offers box is not shown to visitors.
- The years in business on the home page follow the number the owner typed on the About page, so the two pages agree.
- In the editor, anything visitors cannot see yet is faded, and says why.
- A Blog link in the menu or footer shows to visitors only while the blog is on.
- A booking counts as "from the site" when it was paid through the website. This is the same rule the main dashboard uses.
- A visitor is one browser. A visit ends after 30 minutes without a new page.
- Search engine robots and the owner's own editing are not counted.
- Visits are counted from the day this goes live. Earlier bookings have no visit behind them, so the share of visitors who book never shows more than 100%.
- "On your site now" means a page opened in the last 5 minutes.

### What it does not do

- It does not change the portal's own look. Colours and the portal logo stay in Settings, Branding.
- It does not let the owner change the drawings, or move sections into a different order.
- It does not let the owner type the car count or the "from" price.
- It does not show how fast the site loads. We have no real measure of that yet, so the dashboard does not pretend to.
- It does not count visits from before it went live, and it does not name visitors.
- It does not offer a light and dark choice for the new website. The new website is light only.
- It is for the new booking website. Companies still on the older website are not changed.

### How we know it is working

- Open any page in the editor, change a word and publish: the website shows the new word.
- The website dashboard shows real visitors and bookings, and its bookings from the site match the website slice of the main dashboard's booking sources.
- The list of pages in the editor shows which pages are published.
- Changing the phone number in Site Settings shows the same number in Settings, Company details.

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
4. **Add card** first asks how they want to pay: Google Pay, Apple Pay or a card. Only what their device can use is shown. A wallet opens its own sheet; a card opens the card form. The card becomes the default for their Drive247 subscription. The trial end date stays the same; the trial never restarts.
5. **Their discount.** If they signed up while NEWYEAR20 was running, they get NEWYEAR20 when they add the card, even after 31 December. If they already have BF30, they keep BF30. Never both.
6. **Publishing needs a card.** They can set up everything (cars, Stripe connection, branding) and preview their booking site, but publishing it to take real bookings needs a card. On "Publish" they see the same choice: "Save a way to pay and your booking site goes live. No charge until [date]." After the card is added, publishing goes ahead in the same click.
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

## feat-022 · Vehicles

**Status:** Planned · **Built by:** Hamza · **Folder:** `feat-022-vehicles`

### In one line
How a rental company adds its cars, prices them, shows them to renters, changes them, retires them and removes them, and how each car ties into bookings.

### Why we have it
Ghulam set vehicles as the next task on 5 December 2026. Every booking, price, insurance check, owner payout and profit figure starts from a car, so a car must be added correctly, shown correctly and kept correct. A full walk of today's vehicle screens on staging found gaps in privacy, limits, money and consistency (listed under "The rules" as not yet true). This section records what happens today; Ghulam's exact changes are still to come and will be added here.

### Who it is for
- **A rental company's staff:** add, price and look after their cars in the portal.
- **A renter:** sees the cars on the company's booking site and books one.
- **A car owner:** someone whose car a company rents out, paid a share of what it earns.
- **Our team:** sees fleet sizes across companies in the super admin.

### What happens
1. **A company adds its first car.** Staff open Vehicles, see "Your fleet lives here" and press add. A short step-by-step form asks for make, model, year and colour; plate, VIN and fuel; how the car was got (bought or financed) and what it cost; the day, week and month rates and the amount held on the card at booking; miles included and the extra-mile rate; then booking-site, upkeep, paperwork and key details; and at least one photo. They press Add vehicle and see "Toyota Corolla added. QA-VEH-1205 is ready to rent". The car's cost is recorded against it straight away, so the portal can show whether it has earned that back.
2. **The car appears on the booking site.** Within moments a renter opening the company's Fleet and Pricing page sees "Toyota Corolla · 2022 · White · $65 a day · Petrol · Unlimited miles · Choose this car", with its photo. Only cars that are listed, not paused, not retired and have a daily rate are shown.
3. **Staff change a price.** On the car's page they press Edit beside Price, change the day price from $60 to $65 and press Save. Until they save, nothing changes. The booking site shows $65 on the next visit.
4. **Staff set special prices.** On the same car they add weekend or holiday prices, a price for single dates on a calendar, extras such as child seats, and an unlimited-miles upgrade. The booking site and the price a renter pays follow these.
5. **A renter books the car.** The renter picks dates and books. Two bookings for the same car at the same time are refused. The car is marked as on rent from the moment the booking is made, even when the trip starts weeks later, and the portal shows it as "Reserved" until the trip starts.
6. **The car comes back.** When staff take the keys back, the car is marked available again, the return mileage is recorded and any miles over the allowance are charged. If the car belongs to an owner, the owner's share is worked out.
7. **Staff pause a car.** On the car's page, under Bookings, staff press Pause and say why (for example while it is repaired). It disappears from the booking site until they press Resume. Beside it, Block dates stops bookings on chosen days only.
8. **Staff retire a car they sold.** On the car's page, in the menu at the top, staff press Retire, enter the sale date, the price and the buyer, and press Retire. The car leaves the booking site at once and is marked Retired. Undo, under Money, puts it back as it was.
9. **Staff delete a car.** On the older car page, staff can delete a car that is not on an active rental. Its photos are removed too. The newer car page has no delete.
10. **A company with a paused subscription tries to add a car.** The car is refused while the account is paused.
11. **Two companies own a car with the same plate.** The second company is refused: "duplicate plate". (See the rules: this is not meant to happen.)
12. **Staff look a car up.** In the list each car shows its photo, name and plate, price per day and status. They press one. At the top is its name and one status; if something is wrong, such as an expired registration, a coloured line says so with a button to put it right. Under it are three tabs: Details (what it is and costs), Bookings (who has it and when) and Money (what it earned and cost).

### The rules
What is true today:
- A car needs make, model, year, colour, plate, fuel, how it was got and its cost, the three rates, and at least one photo (newer form).
- A car always keeps at least one photo. To replace the last one, staff add the new photo first, then remove the old one.
- The plate must be unique, today across all companies on Drive247.
- Fuel is petrol, diesel, hybrid or electric. A car's class is economy, sedan, SUV, luxury, van or electric.
- A car is shown to renters only when it is listed, not paused, not retired, and has a daily rate.
- Two bookings of one car cannot overlap.
- A car cannot be added while the company's subscription is paused.
- A car on an active rental cannot be deleted (older page).

Not yet true, found on 5 December 2026, to be decided with Ghulam:
- **Privacy.** A visitor who is not signed in can read every company's purchase prices, finance payments and VINs. Lockbox codes and security notes are protected.
- **Plates.** The plate should be unique within one company, not across all of Drive247.
- **Plan limits.** Plans say Starter up to 5 cars, Growth up to 20, Scale up to 50, but nothing stops a company adding more.
- **Money after a sale.** A car bought for $20,000 and sold for $18,000 shows as $22,000 behind. It should show $2,000. The sale money is not recorded.
- **Checks.** A 3-letter VIN is accepted. Delete is allowed when a future booking exists.
- **One way of working.** The older and newer car pages do different things (pause and delete only on the older one). Prices, availability and "on rent" are worked out in several places that do not always agree.

### What it does not do
- It does not check a VIN against any register.
- It does not stop a company going over its plan's car limit.
- It does not let staff delete a car from the newer car page. They retire it instead.
- It does not send the renter or the company an email when a car is added, changed or retired.

### How we know it is working
- A new car shows on the company's booking site within a minute of being added, with its photo and price.
- Super admin shows each company's fleet size.
- The car's Money section shows what it cost, what it earned and whether it is ahead.
- No visitor can read a purchase price or VIN (to be proved once fixed).
## feat-023 · Texts and calls through Telnyx

**Status:** Planned · **Built by:** Haris · **Folder:** `feat-023-telnyx`

### In one line
Every rental company, on either portal, sends its texts and takes its calls through its own Telnyx account, and everything works exactly as it did with Twilio. Ghulam, 10 December 2026: make the change for everyone, including companies already using Twilio.

### Why we have it
Companies send booking texts and take customer calls through their own Twilio account. Twilio costs about twice as much per text as Telnyx, and numbers keep getting blocked. On 10 December 2026 the decision was Telnyx as a straight swap on the new portal: same screens, same texts, same calls, only the phone company underneath changes, and Twilio removed from the new portal. Each company keeps its own account and pays Telnyx directly, as it pays Twilio now.

### Who it is for
- **A company owner or admin** who sets up texting and calling for their company.
- **Staff** who text customers and answer calls in the portal.
- **Renters**, who get the same texts and calls as today.
- **Our team**, who help companies set up Telnyx.

### What happens
1. **Connecting Telnyx.** A company owner opens Integrations on the new portal and opens Telnyx Messages or Telnyx Calling. There is no Twilio option there. They paste the key from their own Telnyx account. The portal checks it and shows the numbers already on that account.
2. **Getting a number.** They search for a new number by area code and buy it, paid by their Telnyx account, or they pick a number they already have there. The portal sets the number up to send replies and calls back to Drive247.
3. **Testing.** They press "Send me a test text" and get a text on their phone. They press "Ring me" and their browser rings with a call from their business number.
4. **Texts to renters.** Every text that goes out today goes out the same way: booking confirmed, pending, rejected, cancelled, reminders, pickup and return, lockbox code, payment failed, refund, fine, licence check link, review request, and messages staff type in chat. The renter sees the company's number.
5. **Replies.** A renter texts back. The reply shows in Messages on the right customer, as now. Delivered and failed ticks show on each text.
6. **Outgoing calls.** Staff press Call on a customer. The browser becomes the phone and the customer sees the company's number.
7. **Incoming calls.** A renter calls the company number. Every staff member signed in to the portal hears it ring, and so do the forwarding mobiles if forwarding is on. A forwarded call says who is calling and asks to press 1 first.
8. **Missed calls.** No one answers. The caller hears the voicemail greeting and leaves a message, which appears in the chat with a recording.
9. **Recorded calls.** If recording is on, the recording, transcript and summary appear on the call as now.
10. **A wrong key.** The key is wrong or has been deleted. The portal says the key did not work and saves nothing. If a key stops working later, texts fail with a clear reason in the message log and the company is told to reconnect.
11. **Disconnecting.** A company owner can disconnect Telnyx. Texts and calls stop until they connect again, and the portal says so.

### The rules
- Every new connection is Telnyx, on both portals. A company that still has its Twilio connection keeps using Twilio, with nothing interrupted, until it connects Telnyx. On 10 December 2026 that was 7 companies, all on the old portal. Connecting Telnyx switches it over: Twilio is no longer used, and calling is turned on again on Telnyx.
- On 10 December 2026 no company on the new portal used Twilio (all 7 Twilio companies are on the old portal), so nobody has to move.
- The old portal's Settings → Messaging shows the same Telnyx screens as the new portal's Integrations. A company still on Twilio sees its Twilio screens with a "Move to Telnyx" card on top.
- The company's Telnyx account pays for its numbers, texts and minutes. Drive247 never pays for them.
- Drive247 credits for each text stay the same as with Twilio.
- Texting in the US still needs the company's business registration (10DLC), done again on Telnyx. Until it is approved, carriers may block texts, exactly as with Twilio.
- WhatsApp messages stay on Twilio.
- A company's Telnyx key is stored like its Twilio token: never shown again after it is saved, and never seen by other companies.
- Only messages and calls that really come from Telnyx are accepted. Anything else is ignored.

### What it does not do
- It does not move any company between portals, and it does not move numbers between companies.
- It does not move a number from Twilio to Telnyx. A company that wants to keep its Twilio number moves it through Telnyx's own number transfer, outside Drive247.
- It does not change the old portal. The old portal keeps Twilio exactly as it is.
- It does not send WhatsApp messages through Telnyx.
- It does not do the 10DLC registration for the company.

### How we know it is working
- The Integrations page shows "Telnyx connected" with the company's number.
- The message log shows each text as sent through Telnyx, with delivered or failed.
- Call logs and voicemails appear for calls on a Telnyx number, as they do for Twilio.
- The test text and the "Ring me" call both work on the ray1 northwind company before release.

## feat-024 · Customers

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-024-customers`

### In one line
A rental company keeps a record of every renter, and each renter has their own account on the company's website to see their rentals, pay, sign and manage their details. This is a QA pass on what already exists, with the fixes it found.

### Why we have it
Every booking, payment and agreement hangs off a customer. On 10 December 2026 the whole module was checked by hand, from both sides: the company's staff in the portal and the renter on the booking site. It found 41 issues, 7 of them serious: renters' data and agreements readable without logging in, a booking recorded as paid twice, and password reset that could not work on any test site. This section writes down how the module should behave, so each fix can be proved.

### Who it is for
- **A company's staff** (head admin, admin, manager, ops, viewer), who add, check and manage renters in the portal.
- **A renter**, who books on the company's website and uses their own account there.
- **Our team**, who need every company's renters kept apart and private.

### What happens
1. **Staff add a renter.** An admin opens Customers, presses Add, and goes through four short steps: name, email and phone, status, and who to call in an emergency with an address. A name and email are needed. The renter is emailed that the company added them, with a temporary password and a Sign in button. A blank name, a name of only spaces, a bad email, an email already used, or a phone too short to be real is refused with a plain message. The renter appears in the list.
2. **Staff look a renter up.** They search by name, part of an email or part of a phone, filter by status, and export the list. A name that looks like a spreadsheet formula is made harmless in the export.
3. **Staff edit a renter.** On the renter's page they press Edit beside the contact details or the licence, change them in a small window and press Save. If something is not right the window stays open and says why. A birth date in the future, or before 1900, is refused. A licence number that belongs to another renter is refused.
4. **Staff file a document.** They add a licence, insurance or other document and pick its type. Every type in the list saves. A file that is not really the type it claims (a program renamed to .pdf) is refused.
5. **Staff check a renter's identity.** They press Verify and send the renter a link. The dialog says the link was sent. The link opens the company's own site, on whichever site it was made (live, staging or a test site).
6. **Staff invite a renter to register.** They make an invite link. Like the Verify link, it opens the site it was made on. The renter fills in their details and is emailed a temporary password and a Sign in button. The first time they sign in, a window over their dashboard asks for a code from their email. They can ask for a new code, but they can't close the window, and it comes back every time until they do.
7. **Staff turn a renter down or block them.** Rejected needs a reason. Block is a button at the end of the renter's row in the list. It asks for a reason, adds the renter's licence and ID to the blocked IDs, and says what was added. The renter is emailed that the company restricted their account and who to write to. The reason is never in it.
8. **Staff see a renter's money.** The amount owed is the same on every screen and in the export, and it matches the unpaid charges. A refund is called a refund.
9. **Staff try to delete a renter who has rentals.** It is refused, on the screen and underneath, so their rentals and payments can never be lost this way.
10. **A viewer looks.** A viewer, or a manager with view-only access, sees everything and can change nothing, on the screen or by any other way in.
11. **A renter signs up and logs in.** On the company's site they create an account. A wrong password gets a message; the right one gets them in.
12. **A renter forgets their password.** They ask for a reset and get a 6-digit code by email, on the live site and on every test site. They type it with a new password and can sign in with it.
13. **A renter changes their password or email.** They are sent a 6-digit code and type it to confirm. A new email gets its own code. The old address is told the email was changed.
14. **A renter sees their rentals and pays.** They see each rental, what is owed and what is paid. "Paid" is only shown when a payment exists. They pay a balance by card and it is recorded once.
15. **A renter signs their agreement.** Staff send it; the renter signs from the email (or from their account). Both the company's portal and the renter's account then show it as Signed, and the signed copy opens for the renter.
16. **A stranger tries to look in.** Someone who is not logged in, or a renter of a different company, cannot see a renter's details, rentals, payments, ID check or agreement.
17. **Staff look at who is blocked.** A blocked renter leaves the list. Two buttons above the list say All and Blocked, with how many are blocked. Staff press Blocked: the list shows only blocked renters, with the reason under each name, and the button on the row says Unblock. There is no separate page for this.
18. **Staff block a number.** From the Blocked list they open Blocked IDs, the licences and IDs the company refuses even under a new name. They can add a number for someone who was never a customer, or remove one.
19. **A renter still has the temporary password.** Every page of their account has one line at the top: "You can update your password from here". It opens a window to change it, right where they are, and goes away once they have.
20. **A blocked renter tries to sign in.** The sign-in page says the company restricted their account, that they were emailed, and who to write to. Once unblocked they sign in as before.
21. **A renter books on the website without an account.** After paying they type a code from their email, and that is their account. A line in it offers to set a password.
22. **Staff send sign-in details again.** On the renter's page they press Send sign-in details. This is also how someone added before this change, or by an import, gets their login. None of them is emailed by itself.
23. **Staff bring a list from another system.** They press Import CSV and choose a file. Its columns can have any names, and there can be fewer or more of them than ours. The columns we recognise are filled in; for the rest, staff pick which of their columns it is, or leave it. Columns we have no place for are listed as not imported. Then they see who is ready, who cannot be imported and why, and nothing is saved until they press Import. A file from Turo has one line for each trip, so a guest with several trips is added once.
24. **Staff open one renter's page.** At the top is the renter's name, whether their ID is checked, and a menu for the things done to them: send sign-in details, see what happened, change status, block, delete. Under it are three tabs. Details is who they are, Rentals is what they booked, Money is what they owe and paid. A coloured line shows only when something is wrong: blocked, rejected, licence run out, money owed.

### The rules
- A renter belongs to one company. Nobody outside that company's staff, and the renter themself, can read their details, rentals, payments, ID checks or agreements.
- A customer with any rental cannot be deleted.
- Only head admins, admins, ops and managers with edit access can change a customer. Viewers cannot, by any route.
- A name must contain letters. A phone must have at least 7 digits. A birth date must be between 1900 and today.
- A Rejected status always carries a reason. So does a block made from the list.
- Only staff of the renter's own company, with edit access, can block or unblock them.
- Only a name is needed to import a customer. A detail that is not in the file stays empty, and one line that cannot be read never stops the others.
- Every new renter has a login. There is no Guest any more.
- A renter who already signs in with that email, here or at another company, keeps their own password. The email says so.
- An email typed by staff counts as checked. One typed by the renter is checked with a code.
- The temporary password is only in the email. Staff never see it.
- One booking is charged once. A second hold on the same booking is released, never captured.
- The amount a renter owes is one number, worked out in one place, and every screen uses it.
- Codes by email (reset, password change, email change) last as long as the page says they do.
- Every page and message a renter sees carries the rental company's name, not Drive247's.

### What it does not do
- It does not change how bookings are priced, or how Stripe or BoldSign work.
- It does not add Google or Apple sign-in; those were not tested here.
- It does not let a renter cancel a rental themselves yet. That is noted, and left for a later feature.
- It does not move existing test data; leftover test customers on staging are cleaned separately.

### How we know it is working
- `npm run eval -- feat-024` proves the rules above on staging.
- The QA report for feat-024 is ticked on ray2.
- A request with no login to the customers, rentals or payments tables, or to the agreement view, returns nothing.
- Each booking has one captured payment in Stripe.

## feat-026 · Installments with Klarna

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-026-klarna-installments`

### In one line
A renter can split the cost of a rental with Klarna while the company gets the full amount up front, and Drive247's own installment plans are removed.

### Why we have it
Drive247 had its own installment plans. They were hard to set up, the company waited weeks for its money, and it carried the loss when a later payment failed. On 12 December 2026 only two plans existed, both on our own test companies. Klarna does the same job better: the company is paid in full at once, and Klarna collects from the renter and carries the risk.

### Who it is for
- **A renter** who wants to spread the cost of a rental.
- **A company owner or admin** who decides whether to offer Klarna.
- **Staff** who look at a rental and need to see that it is paid.
- **Our team**, who no longer have to look after payment plans.

### What happens
1. **Turning it on.** A company admin opens Integrations and finds "Installments with Klarna" beside Stripe and Square. It says what the customer gets, what the company gets and what Stripe charges. They press Turn on, and the card says On.
2. **It cannot be turned on.** With no Stripe account the card says to connect Stripe first. On Square it says Klarna works with Stripe only. If Stripe has not approved the account it says it is not available yet. None of these show a Turn on button.
3. **Booking with Klarna.** A renter reaches the payment step. By the total they see what Klarna could split it into, in Klarna's own words. They choose Klarna, go to Klarna's page, agree to a plan, and come back to a paid booking.
4. **Adding a card afterwards.** Klarna gives the company no card. The renter's rental page asks them to add one, with the other things to do before pickup. Once it is added, the deposit is held on it.
5. **Klarna says no.** Or the renter turns back on Klarna's page. They return to the booking, read that nothing was paid, and can try again or pay by card.
6. **Paying by card.** A renter who picks a card sees and gets exactly what they do today. The card is saved, and the deposit is held on it.
7. **Staff make the rental.** Staff create a rental in the portal and send the payment link. The renter can pick Klarna on the payment page. Staff cannot agree to Klarna for them.
8. **Looking at the rental.** Both the company and the renter see one line: "Paid in full with Klarna". There is no schedule, no reminder and nothing to chase.
9. **Giving the money back.** Staff refund a Klarna payment the way they refund any payment. Klarna sorts out the renter's plan.
10. **Turning it off.** An admin presses Turn off. Klarna is gone from the next payment form. Rentals already paid with Klarna are not touched.
11. **Our own plans are gone.** No screen, email, setting or help article offers a Drive247 payment plan any more.

### The rules
- Only the Northwind test company can see it until Ghulam says otherwise. It is off until an admin turns it on.
- Only an admin of the company, or our team, can turn it on or off. Other staff can see whether it is on.
- Klarna is only for paying the whole bill. A part payment, an extension and an auto-extending rental are paid by card.
- Stripe charges the company 5.99% + $0.30 for each Klarna payment, instead of its normal card fee. The company cannot charge the renter extra for using Klarna.
- Klarna decides who is approved and which plans they see. In the US, four payments go up to $10,000 and are not offered in New Mexico or Hawaii.
- Klarna is shown only to a renter in a country Klarna serves from that company's account. A renter abroad may not see it.
- A Klarna payment can be refunded for 180 days.
- Affirm and Afterpay are never offered, whether Klarna is on or off.
- Only a rental paid with Klarna asks for a card afterwards.
- A company on the old portal sees no change to how its customers pay, except that Drive247's own installment plans are gone.

### What it does not do
- It does not work with Square.
- It does not show the renter's Klarna schedule, remind them, or take their Klarna payments. Klarna does that.
- It does not promise the deposit: until the renter adds a card, there is nothing to hold it on.
- It does not remove past payments. Every payment and charge already recorded stays.

### How we know it is working
- The Northwind Integrations page shows "Installments with Klarna" as On.
- A rental paid with Klarna shows "Paid in full with Klarna", and Stripe shows one Klarna payment for the full amount.
- Searching the product for "installment" finds only Klarna.

## feat-027 · Remove pay as you go

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-027-remove-pay-as-you-go`

### In one line
Pay as you go is removed everywhere, so every rental has one simple shape: a start date, an end date and extensions.

### Why we have it
Pay as you go billed a rental day by day with no end date. In its whole life it was used for 4 rentals, and none is open at a real company. It sat inside the code for payments, charges, agreements and settings, and made all of them harder to change safely.

### Who it is for
- **Company owners and staff**, who have one less way to set up a rental wrongly.
- **Our team**, who no longer have to look after it.

### What happens
1. **Making a rental.** Staff choose dates. There is no pay as you go choice, in the old portal or the new one.
2. **Settings.** There is no pay as you go page. An old link to it opens Settings.
3. **Super admin.** The setup list and the new company form no longer mention it.
4. **What a customer owes.** It is worked out the same way for every rental: the charges less what was paid.
5. **Everything else is as before.** Extensions, auto-extension, payments, refunds, deposits, keys, agreements and maintenance do not change.

### The rules
- A rental with no end date still keeps its car booked. Some rentals have no end date and were never pay as you go.
- Every past payment and charge is kept.
- The two closed RevTek rentals will show what their ledger says: $1,043.25 and $481.82. Nobody changes or writes off those amounts until Ghulam has RevTek's answer.

### What it does not do
- It does not change auto-extension.
- It does not put anything in the place of pay as you go.

### How we know it is working
- `npm run eval -- feat-027` proves nothing is left in the code.
- The QA report is ticked on ray1, on a new-portal company and an old-portal company.

## feat-028 · Messages: in-app, SMS, email and calls

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-028-messages`

### In one line
Staff talk to each customer in one place, by in-app message, text, email or phone call, and nothing a customer sends is lost. This is a QA pass on what already exists, with the fixes it found.

### Why we have it
On 12 December 2026 Ghulam asked us to make sure texts, calls and call forwarding really work for a customer in the US, and that all four ways of talking work in both directions. Testing found texts that disappeared, calls that rang the wrong people, and staff who should only look being able to send. This section says how Messages should behave, so each fix can be proved. Connecting Telnyx itself is feat-023.

### Who it is for
- **A company's staff**, who answer customers in the portal.
- **A renter**, who texts, calls, or writes from their account on the company's website.
- **Someone new**, who texts the company before they are a customer.

### What happens
1. **A renter texts the company.** It appears in that renter's chat within seconds, in green with a phone icon, without refreshing the page.
2. **Someone unknown texts.** Their number appears by itself at the top of Messages under Unknown numbers. Staff press Link and choose the customer. The texts move into that customer's chat, and every later text from that number goes there too.
3. **Staff text a renter on a different number, just once.** When the renter answers from that number, the answer lands in the same chat.
4. **A renter texts a picture.** The picture is kept privately and staff can open it. If it cannot be loaded, the chat says so and asks staff to have it sent again.
5. **Staff send a text.** The chat shows when it fails. If it is refused straight away, a notice says why, and what they typed is still in the box.
6. **Staff send an email.** It comes from the company's name, and symbols such as < or & arrive as typed.
7. **Staff and a renter write in-app.** Each sees the other's messages in their own chat. A renter cannot write in anyone else's chat.
8. **Someone who may only look opens Messages.** They can read everything. In place of the message box it says "View only", and sending is refused by any other way in.
9. **A renter calls.** The portal rings for staff who are signed in. The chat then shows "Incoming call" with its length.
10. **Staff call a renter.** The renter's phone rings and shows the company's number. The portal says "Ringing" until the renter picks up. The chat then shows "Outgoing call".
11. **Staff reply after a phone call.** The reply box starts on SMS, because the renter is on their phone.
12. **Call forwarding is on.** A call to the company also rings the forwarding phone.
13. **A renter answers an email.** They press Reply in their inbox. The answer appears in their chat in Messages with its subject, without the old email underneath. If someone else answers from another address, the chat says who.
14. **Staff look at an unknown number.** They click the number and read its texts and voicemails before deciding who it is. Only staff who may send can link it.
15. **A call was recorded, or a renter left a voicemail.** The chat shows "Voicemail" or the call, with a player, a short summary, the things to do and the full transcript.
16. **Staff send one message to many renters.** If some cannot get it, a notice names them and says why.

### The rules
- A text is never dropped. It is in a customer's chat or under Unknown numbers.
- The same text arriving twice is shown once.
- "Delivered" and "Failed" are final. A late "sent" never changes them.
- Ops, admins, head admins and managers with edit access to Messages can send. Viewers, and managers with view access or none, cannot.
- Staff of one company never see or write in another company's chats.
- A texted picture is private to the company. A visitor, or staff of another company, cannot open it.
- The reply box starts on the way the last message came. After a call it starts on SMS if the renter has a phone number.
- An email answer only reaches the chat it was sent from; an address that was not made by us is ignored.
- Reply suggestions are only for staff who may send.
- A renter's chat counts and shows only in-app messages; texts and emails reach their phone and inbox.

### What it does not do
- Email answers only start once the company's email service is set to receive them (a one-time setting for Ghulam). Until then emails still ask the renter not to reply.
- It does not alert staff on their desktop when a new message arrives.
- It does not keep its own list of renters who texted STOP; the phone company refuses those texts.
- It does not register a company's texts with US phone companies (10DLC). Until that is done, US phone companies may block texts.
- Bulk messages, AI suggestions and call transcripts are checked separately.

### How we know it is working
- `npm run eval -- feat-028` proves the rules above on staging.
- The QA report for feat-028 is ticked on ray2.
- A text from a linked number appears in its customer's chat.

## feat-029 · Rentals fixes

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-029-rentals-fixes`

### In one line
Nine problems found while testing how rentals are made, fixed.

### Why we have it
On 16 December 2026 Hamza tested Haris's guide "How rentals are made" on staging and found nine problems that stopped or confused renters and staff.

### Who it is for
- **A renter**, booking and managing a rental on the company's website.
- **A company's staff**, managing rentals in the portal.

### What happens
1. **A renter types a promo code on the pay screen.** The price drops and they can still pay by card or Klarna.
2. **A renter's card is declined.** The unfinished booking does not clutter staff's Rentals list.
3. **A renter tries to add extras after pickup.** They are told it is too late.
4. **Staff change a rental.** The renter's page shows it without a refresh.
5. **Staff cancel a rental on a small screen.** The whole dialog can be scrolled.
6. **Staff cancel a rental the renter asked to cancel.** Staff's reason is kept and the renter's request is closed.
7. **A renter reaches the pay screen.** "Almost there" shows the right state.
8. **A renter moves between booking steps.** The name they typed is kept.
9. **A customer signs up through a staff invite.** They get a login linked to their record.

### The rules
- Extras can only be added before pickup.
- The amount charged is the price shown after a promo code.

### What it does not do
Nothing new beyond the fixes.

### How we know it is working
- `npm run eval -- feat-029` proves the rules above on staging.
- The QA report for feat-029 is ticked on ray1.

## feat-030 · New Rental takes payment three ways, with extras

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-030-new-rental-payments`

### In one line
When staff make a rental in the portal, they choose how the customer pays: a card on the screen, money already taken in person, or a payment link by email. They can also add extras such as a child seat.

### Why we have it
Haris's guide "How rentals are made" (December 2026) asked for it. Before, staff making a rental could only take a card on the screen. A customer standing at the desk with cash, a customer who paid by bank transfer, or a customer on the phone who wants to pay later on their own phone, all had to be handled outside the system. Extras could only be added after the rental was made.

### Who it is for
- **A company's staff**, making a rental for a customer in the portal.
- **A renter**, who pays at the desk, by bank transfer, or from an emailed link.
- **Staff who may only look**, who must not be able to take payments.

### What happens
1. **Staff take a card on the screen.** This works as it did before. The customer types their card and the rental is paid.
2. **The customer paid in person.** Staff choose "Paid in person", pick Cash, Card machine or Bank transfer, and may add a note such as a receipt number. The button says "Record $X paid". The rental is made and shows as paid, and "Payment recorded. The rental is paid." appears. The rental's history says who recorded it, how, and the note.
3. **Staff press the button twice by mistake.** Only one payment is recorded.
4. **Staff email a payment link.** Staff choose "Email a payment link". The customer gets an email with a secure Stripe link for what is owed. The rental is made and shows as unpaid. When the customer pays, the rental turns paid by itself, usually within a minute.
5. **The customer has no email address.** Staff see "This customer has no email address. Add one, or choose another way to pay." and nothing is made.
6. **The card on the link is declined.** Stripe tells the customer. The rental stays unpaid, and the link still works.
7. **The link is not paid.** The rental's payments page shows "Unpaid · payment link sent X ago" with two buttons: **Send a new link** and **Cancel rental**. Sending a new link closes the old one. A link that expires never cancels the rental.
8. **Staff cancel the unpaid rental.** The rental is cancelled and its payment link is closed, so the customer can no longer pay for it.
9. **Staff add extras.** Under Extras, staff press + or − on each extra, such as a child seat or GPS. An extra cannot go above the number that is free. The extras are on the price, the total and the bill.
10. **Staff who may only look try to take a payment.** They are refused with "View-only staff cannot take payments." and nothing is recorded.
11. **The bill changed before the payment was recorded.** Nothing is recorded, and staff see "The price has changed. Nothing was recorded."

### The rules
- The amount recorded or put on the link is what the rental owes, worked out again on our side, not the number sent from the screen.
- If what the rental owes differs from the amount on the button by more than 1 cent, nothing is recorded or sent.
- A rental that owes nothing cannot be paid again.
- Payments recorded in person are kept as Cash, Card or Bank Transfer.
- Only one payment link is open for a rental at a time.
- Head admins, admins, ops and managers with edit access to Rentals may take payments. Viewers, and managers without edit access, may not.
- Payment links are only for companies that take payments through Stripe.
- Staff only work on rentals of their own company, and never on a rental that is cancelled, rejected or closed.

### What it does not do
- A customer booking on the website still pays by card. These three choices are only for staff.
- Paying in person keeps no card on file, so later charges (fuel, tolls, damage) must be taken another way.
- It does not send a reminder if the link is not paid; staff send a new link themselves.
- It does not let one rental hold more than one car.

### How we know it is working
- `npm run eval -- feat-030` proves the rules above on staging.
- The QA report for feat-030 is ticked on ray1.
- A rental recorded as paid in person shows nothing owed, and its history names the staff member.

## feat-031 · Agreements QA

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-031-agreements-qa`

### In one line
A rental company sends a rental agreement, the renter signs it, and every screen shows the true state of it with the right wording.

### Why we have it
Every rental needs a signed agreement before the car goes out. On 17 and 18 December 2026 Hamza walked Haris's guide to agreements on staging, from both sides. A signed agreement often still looked unsigned, the copy from the booking site printed raw codes, and the agreement did not say what the renter had paid. This section writes down how agreements should behave.

### Who it is for
- Staff at a rental company, who write templates and send agreements.
- A renter, who reads and signs the agreement.
- View-only staff, who can look but not send.

### What happens
1. **Staff send an agreement from a rental.** On the rental's Agreement step they press Send. The renter gets an email and signs. Within a minute the step shows Opened, then Signed, without anyone pressing Check.
2. **The renter signs from the booking site.** In their account they press Read and sign. The agreement shows their details, one signature box, no raw codes, and the total they paid for the booking. After signing they come back to their Agreements list, which shows it as Signed.
3. **Staff send it again.** They are asked first. If the renter has already signed, the message says the renter will need to sign again. If not, it says the old copy is cancelled.
4. **Staff remind a renter.** On the Agreements page, Resend on a waiting agreement sends a reminder for the same copy, and the message says so.
5. **Staff choose a different template for one rental.** The choice stays when they leave the rental and come back.
6. **Staff edit a template.** Their own signature goes on the company's signature line. A failed save shows a message. Making a template the default does not change the other template's "Last updated" date.
7. **View-only staff open a rental.** They see the Send button greyed out and cannot send.
8. **Staff send an agreement that is not linked to a rental.** On the Agreements page they enter a person's name and email, pick a template and send. The person gets an email from the rental company and signs. They come back to the company's own site, and the staff list shows Signed by itself. The person, and anyone staff copied in, then gets the signed copy by email.
9. **The signing email cannot be sent.** The agreement is cancelled and shows as Failed, and staff are told to check the email address and try again.

### The rules
- An agreement shows the total the renter pays for the booking: rent, fees and tax.
- Distances in the agreement use the company's own unit (miles or km).
- One day is written "1 day", never "1 days".
- A heading never sits alone at the foot of a PDF page.
- Replacing an agreement always asks first.
- After signing, a person comes back to the rental company's site, never to the signing service's own advert.
- People copied in on an agreement not linked to a rental hear about it only once it is signed.

### What it does not do
- It does not change who signs: still the main renter only.
- It does not yet name the rental company as the sender on the signing page itself; that page still says "Drive-247 Team".
- The signed copy we email does not include the signing service's record of who signed and when.
- It does not write a company's terms and conditions; each company adds its own.

### How we know it is working
- The QA report for feat-031 is ticked on ray2.
- On a test rental, the Agreement step reaches Signed by itself after the renter signs.
- The signed PDF shows the booking's total and the company's distance unit.

## feat-032 · Notifications and emails QA

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-032-notifications-qa`

### In one line
Staff, renters and our own team are told once, in the right place and in words they can read, when something happens on a rental.

### Why we have it
Haris wrote a test guide for notifications and emails in December 2026. Testing it on the staging data showed that most of it works, and turned up eight faults. This section covers those fixes.

### Who it is for
- **A company's staff**, who work from the portal's bell and from pop-ups on their computer or phone.
- **A renter**, who has a bell in their account and gets emails.
- **Our team**, who send emails from super admin.

### What happens
1. **A renter asks to cancel.** Staff who open the rental now see "The customer asked to cancel" with the renter's reason, and a button to Payments, where the rental can be cancelled. Before, only the list of rentals said so.
2. **The rental is already closed or cancelled.** The message does not show.
3. **A renter signs the agreement.** They get one "Rental Agreement Signed" notice. Before, they could get two or three for one signature.
4. **A late message arrives about an agreement that was cancelled, declined or expired.** The renter is not told it was signed.
5. **A renter has an unread chat message.** The number on their bell matches the list under it. Chat messages are counted on Messages instead.
6. **A renter has many chat messages.** Their other notices still show. Before, 50 recent messages could leave the bell saying "No notifications".
7. **A head admin lets a manager edit one part of Settings.** Settings itself changes to Edit too, so the choice works. Setting Settings back to View sets its parts back to View.
8. **Our team sends an email from super admin.** The Drive247 logo can be read, and the preview looks like the email that arrives.
9. **Staff tap a notice about a rental.** The rental opens on the part the notice is about: Payments for a payment, a refund, a fine or a cancelled booking; Agreement for a signature; When & where for an extension; Handover for a pickup or a return; Insurance for cover. Before, every one opened on Customer. A new booking still opens on Customer.

### The rules
- One signature gives a renter one notice, however many times we are told about it.
- Chat messages are never counted on a renter's bell.
- The bell shows the latest 50 notices. "Mark all as read" also clears older ones.
- The cancel message shows only while the rental is pending or active.
- A manager cannot edit a part of Settings while Settings is View only.
- A pop-up and the same notice in the bell open the same screen. Older notices in the bell do too.

### What it does not do
- It does not cancel a rental when the renter asks. Staff decide.
- Renters do not get pop-ups on their phone, only the bell and emails.
- It does not stop pop-ups to staff who signed out or were deactivated. That is not decided yet.
- It does not hide amounts in pop-ups from managers without access to Payments. That is not decided yet.
- It does not finish extending a rental from the new rental page.

### How we know it is working
- The QA report for feat-032 is ticked on ray2.
- A renter who signs one agreement has one "Rental Agreement Signed" notice.

## feat-033 · Split payments, one kind of rental, and v2 links

**Status:** Being built · **Built by:** Ghulam · **Folder:** `feat-033-split-payments`

### In one line
On v2 there is one kind of rental, always with an end date. A long rental can be paid in parts, the first part at booking and each later part the day before the days it covers. Every company still on v1 also gets a v2 address of its own.

### Why we have it
Ghulam, December 2026. Drive247 had three ways to run a long rental: auto extension, pay as you go, and our own installments. Companies and renters found them hard to follow, and each one billed differently. Pay as you go and our installments are gone (feat-026, feat-027). This replaces them on v2 with one model that a renter can read in one line: "three payments of $1,800, the next on 2 February".

Companies on v1 keep v1 exactly as it is, auto extension included. So that they can use the new model without giving anything up, each of them also gets v2 at an address beside their own.

### Who it is for
- **A renter** booking a car for weeks or months, who would rather not pay it all on the first day.
- **A company's staff**, making rentals in the portal and collecting what is owed.
- **A company's owner**, who decides whether rentals may be paid in parts, and how often.
- **A company still on v1**, who can try v2 on its own data and go back to v1 at any time.
- **Our team**, who send each v1 company its v2 addresses from super admin.

### What happens
1. **A company switches Split payments on.** In Settings, under Pricing, they open Split payments, switch it on and type the days between payments, for example 30. It is off until they do. The page shows an example in their own money.
2. **A renter books a long rental on the company's website.** On the pay screen they see the plan: "3 payments, one every 30 days", what is taken today, and each later payment with its day. The button says "Pay $1,800.00 today". They pay, and their card is kept for the later payments.
3. **The renter would rather pay it all.** Under the button they press "Pay all now instead". The plan goes away and the button shows the whole total. Klarna is only offered here, because Klarna pays a whole bill at once. "Pay in parts instead" takes them back.
4. **The rental is not long enough to split.** A 5-day rental at a company that splits every 7 days is one payment, as it always was. Nothing about parts is shown.
5. **Staff make a rental in New Rental.** The same two settings are on the payment screen, filled in from Settings. Staff can switch them on or off, or change the number of days, for this one rental. The amounts change as they type. They then take the first part by card on the screen, record it as paid in person, or email a payment link.
6. **A later payment's day comes.** At 9 in the morning, the company's time, the day before the days it covers, the payment goes on the rental's bill and is taken from the card on file. The renter gets an email saying what was taken and when the next one is.
7. **There is no card on file.** The first part was paid in person, or the company takes payments through Square, which keeps no card. The renter is emailed a link to pay. If they pay by card, the card is kept and the payments after it are taken by themselves. If they pay the company another way, staff record it on the rental. The company is told a payment is due.
8. **The card is refused.** The payment shows in red on the rental for staff and for the renter. Both get a message; the renter's has a link to pay. The next morning the card is tried once more. If it is refused again we stop. The company is told, and decides what happens next. The rental is never cancelled by us.
9. **The renter pays a payment early.** On their rental page they press "Pay now" beside their next payment. It goes on their bill at once and the card form opens.
10. **Staff take a payment now.** On the rental's Payments page they press "Take now" beside the next payment, or "Try the card" beside one that failed. The card on file is charged. With no card, or a refused one, the payment stays on the bill and staff take it another way.
11. **A payment link for a new rental is not paid.** The link holds the car for 24 hours, or until the pickup time if that is sooner. After that the link stops working, the rental is cancelled, the car is free again, the company is told and the renter is emailed that nothing was charged.
12. **The rental is about to end.** A week before the return day the renter is emailed "Keep it longer, or return it?" with a button for each; the same question is on their rental page.
13. **The renter says "I'll return it".** Their page shows when and where to bring the car back.
14. **The renter wants to keep it longer.** They pick a new return day. The company is told. On the rental's Payments page staff see the request and say yes or no.
15. **Staff say yes.** They see the price of the new days, worked out at the rental's own daily price, and can change it. The return day moves, and the new days are paid the way the rest of the rental is: in the same parts, or in one payment. The renter is emailed the new return day and what it costs.
16. **Staff say no.** The renter is emailed that the car is still due back on the day it was, with staff's note if they wrote one.
17. **The car is already booked for the new days.** The return day does not move, and staff are told the car is taken.
18. **The renter does not answer.** They are asked again the day before the return day, and the company is told they have not answered. A rental of a week or less is only asked the day before.
19. **Staff make a rental longer themselves.** "Keep the car longer" on the Payments page, or "Add period" beside the rental, opens the same choice of day and price.
20. **The car comes back early.** When staff end the rental, every payment still to come is cancelled. Days already paid for are not refunded by themselves; the company can refund them.
21. **The car is late.** An hour after the return time the rental shows "2 days late" in red, and the renter and the company each get one message. Staff press "Add 2 late days" to put them on the bill at the rental's daily price. The card on file is tried; otherwise it stays on the bill. Pressing again never bills the same day twice.
22. **Someone who may only look presses a button.** They are refused, and nothing changes.
23. **Our team opens a v1 company in super admin.** A "v2 links" card shows two addresses: `v2-` followed by the company's own name, for its portal and for its booking site. Each can be opened or copied.
24. **The company opens its v2 address.** It is the same company with the same cars, customers and rentals, shown in v2, with New Rental, the three ways to pay and Split payments. Its own address still shows v1.
25. **A rental made on the v2 address is opened in v1.** It is shown, so the car reads as booked, with a notice: "This rental was made in v2. You can see it here, but it is changed and paid for in v2." Nothing on the page can be pressed except "Open in v2".
26. **A v1 rental that renews by itself is opened on the v2 address.** It is shown. It keeps renewing from v1 as it does today; it is not made longer, and late days are not added to it, from v2.
27. **A new company tries to sign up with a name that starts with "v2-".** The name is refused, because it would be another company's v2 address.
28. **The renter was emailed a link, and then the money comes in another way.** Staff record cash, staff take it from the card on file, or the renter pays on their own rental page. The emailed link stops working, at once when staff did it and within the hour otherwise, so the same money cannot be paid twice. On the company's Payments page the link reads "Voided". Nobody is told a refund was made, because none was.

### The rules
- It is on v2 only: companies on v2, and companies on v1 working from their v2 address. Nothing in v1 changes.
- Split payments is off for every company until the company switches it on. The days between payments are a whole number from 1 to 365.
- Only a rental longer than the days between payments is split.
- What is split is the rental price, after any discount, and its tax. The days left over at the end make a smaller last payment. 10 days at $60 a day, every 7 days, is $420 then $180.
- Everything else is taken once, with the first payment: delivery and collection, extras, the service fee, unlimited mileage, and a deposit the company charges. $840 of rental with $50 delivery, every 7 days, is $470 today, then $420.
- A deposit is never split. It follows the company's own setting: held on the card after the first payment, or charged in full with it.
- Tax is charged on each payment as it is taken. The parts always add up to the total the renter was shown, to the cent.
- The first payment is taken at booking. Each later one at 9:00, the company's time, the day before its days start.
- A card is tried twice: on the day, and once more the next morning. Then we stop.
- A failed payment never cancels a rental.
- After the first payment the parts cannot be changed. Staying longer adds payments; it does not change the ones already agreed.
- A renter on a company's website pays in the company's parts or all at once. Only staff may choose other parts.
- Klarna is only offered when everything is paid at once.
- A payment link for a new rental holds the car for 24 hours, or until pickup if that is sooner.
- An emailed payment link stops working once nothing is owed on the rental, and when the rental is cancelled.
- The daily price is the rental price divided by its days. Late days and extra days start from it.
- Late: nothing in the first hour after the return time, at the return time and at each day after it. 2 hours late is 1 day; 2 days and 30 minutes late is 2 days.
- Late days are only ever added by staff pressing the button.
- Staff who may change rentals may take payments, add late days and make a rental longer. People who may only look may not. A renter may only pay, ask and answer for their own rental.
- A company's v2 address is `v2-` and its own name. No company can be named that way.

### What it does not do
- It does not refund unused days when a car comes back early.
- It does not cancel a rental because a payment failed.
- It does not charge late days by itself.
- It does not change auto extension, or any rental extended in v1. Those stay with v1.
- It does not take later payments by itself for a company on Square. Square keeps no card, so each later payment is asked for by a link.
- It does not make the insurance cover or the agreement longer when a rental is made longer. Staff do that.
- It does not lock every v1 screen for a rental made in v2, only the rental's own page.
- Not yet: on a v1 company's v2 address, agreements open once the agreements work now being tested (feat-031) is released with this.

### How we know it is working
- A rental's Payments page shows its plan, and what was billed equals what was paid once the last payment is in.
- `npm run eval -- feat-033` proves the sums.
- The QA report for feat-033 is ticked.

## feat-034 · Final invoice

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-034-final-invoice`

### In one line
When a trip is over, the company sends the customer one email, in its own words, with a correct final invoice, after seeing it first.

### Why we have it
RevTek Rentals asked for it. The invoice made when a car is booked covers only the booking. Weeks added later, fines and extra miles were never on it, so companies that extend rentals were sending customers the wrong total.

### Who it is for
- Companies on v1 that want to close a trip with a proper invoice.
- Their customers, who get one clear email.

### What happens
1. **The trip is over.** Staff record the key return. The rental says Completed and has a new button, "Send Final Invoice".
2. **Staff look first.** They press it and see the exact email the customer will get: the rental, each extension with its dates, insurance, extras, fines, extra miles, tax, every payment and the balance due. Above it they see who it goes to.
3. **Something needs a look.** A yellow box says so: money is still owed, an extension is for days after the rental ended, or the payments do not add up with the charges.
4. **An amount is wrong.** Staff close it, correct the rental, and open it again. The new figures are there.
5. **It is right.** They press "Send to customer". The email goes out and it is written in the company's history.
6. **They open it again later.** It says when it was last sent and to whom. They can send it again.
7. **A charge or payment changes while they are looking.** Nothing is sent. They are shown the new invoice to check.
8. **The company wants its own words.** Under Settings, Email Templates, "Final Invoice", they write the email and choose where the invoice sits in it.
9. **The customer has no email address.** The button to send cannot be pressed.
10. **Someone who may only look.** They do not see the button.

### The rules
- Only a finished rental has a final invoice.
- The total is every charge on the rental. The balance due is the same figure as the Balance Due card on the rental's page.
- The unpaid part of a cancelled extension is not owed and is not on the invoice.
- A waived fine is not on the invoice. An open one is.
- Money given back is shown on its own line and does not change the balance.
- If the company's wording does not say where the invoice goes, it goes at the end.
- Nothing is sent by itself. A person always presses the button.

### What it does not do
- It does not change the booking invoice on the Invoices page.
- It does not replace the "Rental Completed" email, which still goes out when the keys come back.
- It does not attach a PDF. The invoice is in the email itself.
- It does not take payment or add a pay link. Staff use Collect Payment for that.
- It is not on v2 yet.

### How we know it is working
- The company's history shows "Final Invoice Sent" with the total and the balance.
- `npm run eval -- feat-034` proves the sums and the sending.

## feat-035 · Growth: Leads

**Status:** Being built · **Built by:** Haris · **Folder:** `feat-035-growth-leads`

### In one line

A rental company connects its Facebook, Instagram or Google ad forms, and every person who fills one in lands on a board of cards the company works through from first contact to booked, with emails and texts that can go out by themselves at each step.

### Why we have it

Rental companies pay for ads, but the people who fill in those ad forms often sit in a spreadsheet or an inbox and go cold. Ghulam asked for a place inside the portal where those enquiries arrive the moment they are made, sit on a simple board the company moves them along, and get followed up without anyone remembering to. It is the first piece of a new part of the portal called Growth.

### Who it is for

- **A rental company's staff**: the owner and their team, who want every enquiry in one place and followed up.
- **A person who enquired**: someone who filled in a car-rental ad form on Facebook, Instagram or Google, or who phoned or walked in.
- **Our team**: who want to see companies use their ad spend better and keep renting through Drive247.

### What happens

**Connecting the ads**

1. **The company opens Growth.** A third choice, Growth, sits next to Portal and Website at the top of the sidebar. Inside it there is one group, Leads, with two tabs: Board and Sources.
2. **They connect Facebook and Instagram.** On Sources they press Continue with Facebook, sign in with their own Facebook account, and choose which of their Pages Drive may use. The card turns to Connected and names each Page.
3. **They connect Google Ads.** They press Connect Google Ads and see a link and a key, each with a Copy button, and three short lines telling them where these go inside Google Ads. Until the first enquiry arrives the card says it is waiting; it turns to Connected when a test enquiry comes through.
4. **Their ads send people to their website, not a form.** The board stays empty, and one quiet line on Sources explains that only ad forms feed the board.

**The board**

5. **An enquiry arrives.** Within seconds a card appears in the first column, New, on every open board, and the company gets an alert. The card shows the person's name, a small mark for where they came from, and when they arrived.
6. **The company works the board.** They drag a card from one column to the next as they deal with the person. The columns are their own: New, Contacted, Interested, Booked and Lost to begin with, and they can add, rename, reorder and remove columns in between.
7. **They open a card.** They see the person's name, phone, email and every answer from the form; a history of everything that happened, newest first; and a place to add notes. From the top of the card they can call, email, turn it into a booking, or mark it lost.
8. **They mark a card lost.** Dragging it to Lost, or pressing Mark lost, asks why: price, no car free, no answer, went elsewhere, or other. The reason shows on the card.
9. **The same person enquires again.** No second card is made. Their existing card is marked "Asked again", moves to the top of its column, and the company is alerted. If that card was in Lost it comes back to New.
10. **A card goes quiet.** When nobody has touched a card for two days, and it is not yet booked or lost, it shows a small amber "Quiet for 2 days" mark, which clears the moment a person does something with it.

**Following up by itself**

11. **The company sets up follow-ups on a column.** A small mail icon on each column opens its messages: an on/off switch and up to five steps. A step is a wait, a choice of email or text, and the words. When a card enters that column the steps go out on their own in order.
12. **A step is sent.** The card shows where it is, such as "Step 1 of 3 sent, next in 1 day", and the history records each send.
13. **The follow-ups stop on their own.** They stop when the card moves to another column, when the person replies by email or text, or when the column is switched off. Each column's steps go to a person only once.
14. **The person replies.** Their reply shows on the card and is also passed to the company's own inbox or phone, so staff can carry on the conversation where they already work.
15. **The person opts out.** An Unsubscribe link in every email, and replying STOP to a text, stops that kind of message to them; the other kind still goes.

**Writing a message**

16. **Staff write a follow-up.** They see the words on the left and a live preview on the right that changes as they type. For an email they set a subject and a message; for a text, just a message, with a counter showing how many texts it will cost. They drop in fill-ins such as the person's first name or the booking link from a menu.
17. **Every step starts with ready words** in the company's own voice, which staff keep or change. One button sends a test of the message to the staff member's own email or phone.

**Turning a lead into a booking, and the extras**

18. **They turn a lead into a booking.** One button on the card opens the normal New Rental screen with the person's name, phone and email already filled in. When the rental is made the card moves to Booked by itself and links to the rental.
19. **They add a lead by hand.** For a phone call or a walk-in, an Add lead button takes a name, phone, email and how they came in, and the card lands in New.
20. **They get a new-lead alert.** The moment a lead arrives, the company is emailed (and texted, if they turn that on) the person's details with a button to call them and a button to open their card.
21. **They read the numbers.** A quiet row above the board shows new leads in the last 7 days, how many are booked, the booked rate, and how many are lost, with a breakdown by source when hovered.
22. **They tell Meta and Google which leads booked.** A switch on each source, marked Demo, records that a booked lead would be reported back to the ad platform. For now this is only recorded, not sent, because the ad platforms have not approved it yet.

**Who can do what**

23. **A viewer opens the board.** They can open cards and read everything, but nothing they press changes anything.
24. **A company that does not have the feature.** Growth does not appear, and typing the address shows the normal not-found page.

### The rules

- Only enquiries from ad **forms** feed the board. An ad that sends people to the company's website does not.
- Every company starts with five columns: New, Contacted, Interested, Booked and Lost. New, Booked and Lost each have a job and cannot be removed or moved, but can be renamed. A company may have up to ten columns.
- Two people are the same person when their phone numbers match (compared as digits) or their emails match (ignoring capitals). The same ad enquiry delivered twice is one card.
- A column can hold up to five follow-up steps. A wait is counted from when the card entered the column, and the steps are ordered shortest wait first.
- Texts go out only between 9:00 and 20:00 in the company's own time zone. Emails go at any hour. A text due outside those hours waits until 9:00.
- A text is sent only to a person who agreed to texts, through the company's own Telnyx connection, which the company pays for. The first text ends with "Reply STOP to opt out". A company with no Telnyx connection cannot choose text.
- An email is sent with the company's name and brand, and every email carries an Unsubscribe link.
- New leads, booked and the booked rate count the last 7 days in the company's time zone. The booked rate shows a dash, never 0%, when there are no new leads. Test leads are never counted.
- A test lead carries the signed-in person's own name, email and phone, is marked Test, and is left out of the numbers and of any report back to the ad platforms.
- Only a head admin and an admin may connect a source or change a column's follow-ups. The feature is on for companies on the new portal only, and for Northwind only, until Ghulam widens it.

### What it does not do

- It does not read ad spend, campaigns or cost per lead. Only the enquiries.
- It does not take enquiries from the company's own website. That is a later step.
- It does not let staff write a one-off message to a person from inside a card; the card's Call and Email buttons open the phone and the mail app instead.
- It has no search, filters, bulk actions, lead scores, or assigning a lead to a staff member.
- It has no "if this then that" rules; a message is sent only because a card entered a column.
- It does not change any price or take any payment when a lead becomes a booking; it only fills in the customer.
- It does not actually report booked leads back to Meta or Google yet; that part is a marked demo.

### How we know it is working

- A real enquiry from a Google ad form, and one from Meta's testing tool, appear on the board within seconds of being sent.
- The company's numbers row shows new leads, booked and the booked rate moving as cards are worked.
- A follow-up email arrives in a real inbox and a follow-up text on a real phone, and both stop the moment the person replies.
- `npm run eval -- feat-035` proves the follow-up timing, the counting and the two webhooks.

## feat-042 · Tables on a phone

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-042-phone-tables`

### In one line
On a phone, every table in the operator's portal looks like the table on a computer and swipes sideways.

### Why we have it
Rows used to turn into tall cards on a phone. Ghulam found them hard to read and compare (24 Dec 2026).

### Who it is for
Anyone running a rental company from a phone.

### What happens
1. An operator opens Rentals on a phone. They see the table with its headings and first columns, and swipe left for the rest.
2. They scroll down. The page moves, and more rows arrive as they reach the end.
3. They open Settings or Insights. The tables there behave the same way.

### The rules
- A table never turns into cards on a phone.
- Only the table swipes sideways, never the whole page.
- Every column a computer shows is there on a phone.

### What it does not do
It does not change tables on a computer, or the customer's own portal.

### How we know it is working
Open any list on a phone and swipe it.

## feat-043 · Date boxes on a phone

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-043-date-boxes-on-a-phone`

### In one line
On a phone, an empty date box says "Select date" instead of looking blank.

### Why we have it
An iPhone shows an empty date box as a blank box, so people could not tell what it was for (Hamza, 28 Dec 2026).

### Who it is for
Anyone running a rental company from a phone, and renters filling in a form on the booking site.

### What happens
1. An operator opens a form with a date in it. The empty box says "Select date" and has a calendar on the right.
2. They tap it, pick a day, and the box shows that day.
3. They clear it, and the words come back.

### The rules
- Every date box in the portal and on the booking site says the same words.
- A date somebody has already filled in is shown as before.

### What it does not do
It does not change computers, which already show mm/dd/yyyy. It does not cover our own super admin site.

### How we know it is working
Open any form with a date on a phone.

## feat-044 · Simpler rentals

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-044-simpler-rentals`

### In one line
Staff see at once which cars are late, what is owed, and what to do next.

### Why we have it
A car that had not come back was called "Completed", so nobody looking at the list knew it was missing. What a customer owed was only visible after opening the rental (Hamza, 28 Dec 2026).

### Who it is for
Anyone who runs rentals in the portal.

### What happens
1. An operator opens Rentals. A car that is not back says "27 days late" in red. It is only called Completed when someone has marked it as returned.
2. They press Late above the list and see only those cars. The other buttons do the same for Active, Upcoming, Pending, Completed and Cancelled, and each says how many there are.
3. They read down the Owed column: "$124.30" in red, or "Paid".
4. They open a rental. The list on the left says where each part stands: "$124.30 owed", "Not back yet", "Not sent".
5. If something needs doing, a bar at the top of every part says so, with a button to take a payment or mark the car as returned. When nothing is wrong there is no bar.
6. On a phone, the rental's number, the customer and the status are at the top.
7. They start a new rental on a computer, and the words in the bottom bar can be read over a car's photo.
8. They refund a payment. They pick everything, or one charge of it such as the service fee, and the customer gets one message for the whole amount.
9. They cancel a rental that was paid in cash. The refund is written down and staff are told to give the money back themselves. When the customer made more than one payment, the window says the older ones are not refunded.
10. They type a mileage lower than the car's own. The car cannot go out until it is corrected.

### The rules
- A car is late one hour after its return time, on the company's own clock. The bill counts late days the same way.
- A rental that renews by itself is never late.
- The refundable deposit is not part of what is owed.
- Nothing is owed on a cancelled rental.
- A refund is never more than was paid for that charge. A part refund of a whole payment is spread over its charges in the proportion they were paid.
- A car stays Rented while any customer still has it, whatever happens to other bookings of it.
- A payment's date is today on the company's own clock.
- A manager without Payments sees no amounts.

### What it does not do
It does not charge for late days or close a rental by itself. It does not change what the renter sees.

### How we know it is working
Press Late on the Rentals list and compare it with the cars that are really missing.

## feat-045 · Unpaid bookings let go of the car

**Status:** Being built · **Built by:** Hamza · **Folder:** `feat-045-unpaid-bookings`

### In one line
A car is free again 30 minutes after a customer starts paying on the website and never finishes.

### Why we have it
A car is held as soon as a customer presses Pay. If their phone died on the bank's page, the car stayed blocked on those days for everyone, and nobody was told.

### Who it is for
- Companies, who want their cars bookable.
- Customers looking for a car on those days.

### What happens
1. **A customer never finishes.** Sara presses Pay, her bank asks a question, and her phone dies. 30 minutes later the booking is cancelled by itself and the car can be booked again. Nothing was charged.
2. **A customer keeps trying.** Her card is refused, so she tries another one. The 30 minutes start again.
3. **A customer pays.** Nothing changes: a paid booking is never touched.
4. **A customer comes back to an old page.** She is told the car was released, that nothing was charged, and to book again.

### The rules
- 30 minutes, counted from the last try to pay.
- Only bookings a customer made on the website and was paying by card.
- If the payment service says the money is in, or on its way, or does not answer, the booking stays.
- Bookings older than a day are left for staff.

### What it does not do
- It does not touch bookings made by staff, paid in person, or waiting on an emailed link. A link keeps its 24 hours.
- It does not cover companies on Square, or the older booking site.
- It does not send an email or an alert.

### How we know it is working
- A car with an unfinished booking can be chosen again after 30 minutes.
- The QA report for feat-045 is ticked.

## feat-048 · January offer: JAN20

**Status:** Live since 2 January 2027 · **Built by:** Ghulam · **Folder:** `feat-048-january-offer`

### In one line

The New Year offer ended on 31 December, and the January offer follows it: 20% off the first 3 monthly payments for anyone who signs up by Sunday 31 January, 11:59pm Eastern, and adds a card during their 14-day trial.

### Why we have it

Neema's January Meta ads are ready and waiting on it (her message of 2 January). Since December a new company can start its trial with no card, so the site said "No card needed". In January the ads promise 20% off, and that discount is earned by adding a card in the trial. Someone who taps the ad must read the same promise on the banner, the prices and the card step, and must not think the 20% comes with no card at all.

### Who it is for

- **A new company owner** who taps the January ad or visits drive-247.com in January.
- **A Turo host** who lands on the Turo alternative page.
- **Someone who started a trial with no card**, who is asked for the card by the portal and by email.
- **Someone looking to rent a car**, who taps the ad by mistake and needs sending to the right page.
- **Neema**, who runs the ads and needs the numbers.

### What happens

1. **A visitor opens drive-247.com.** A bar at the top says "January offer: 20% off your first 3 months. Ends Jan 31." Pressing it opens the signup.
2. **They read under the main button.** It says "14 days free. No card needed to start. Add one during your trial to get 20% off." Before January it said "14 days free · No credit card required".
3. **They look at the prices.** Each plan shows its price for the first 3 months: Starter $103.20 (was $129), Growth $183.20 (was $229), Scale $279.20 (was $349). Under each price: "20% off for your first 3 months. New accounts only. Ends Jan 31, 11:59pm ET." and "14-day free trial. No card needed to start. Add one during your trial to get 20% off."
4. **A Turo host opens the Turo alternative page.** The same bar is at the top. Under the main buttons, in the first step, at the bottom of the page and in the bar that follows a phone's screen, "No card needed" now reads "No card needed to start. Add one during your trial to get 20% off."
5. **They sign up.** Three short screens. The first asks their name and email, under the heading "Software to run your car rental business". The second asks their business name, city and phone number. The third is the card step (stories 15 and 16). They don't type a code: JAN20 is saved on their new account by itself. From 21 December to 2 January the signup had no card step at all; Neema asked for it back on 2 January.
6. **Someone who skipped the card lands in their portal.** The strip at the top of every page says when the trial ends and "Your 20% off for your first 3 months is saved.", with an "Add card" button. On a phone it is one line: "Trial ends Jan 16 · 20% off saved", then "Add card".
7. **They press "Add card".** This window asks for the card again, inside the portal. It says "Choose how to pay", "Save a way to pay to keep your account and booking site. No charge until [the day their trial ends]." and, under it, "Add a card during your trial to get 20% off your first 3 months." The same line stays on the next screen, where the card's details are typed.
8. **They add a card on any day of the trial.** Nothing is charged that day. Their first payment is on the day the trial ends, and their first 3 payments are 20% off; the 4th is the full price.
9. **They get the reminder emails.** The four emails that ask for the card (1, 7, 12 and 13 days in) each end with "Add a card during your trial to get our January offer: 20% off your first 3 months."
10. **They never add a card.** The trial ends, the account closes as it does today, and nothing is ever charged. The saved 20% ends with the account.
11. **They close the signup before finishing.** A popup says "Your January price is saved until Sun, Jan 31" and "20% off your first 3 months, plus 14 days free", and offers to email a link to finish later.
12. **Someone who signed up in December comes back.** They already hold the New Year 20%, which is worth the same, so they keep it. Never both.
13. **The offer ends.** At midnight Eastern on Monday 1 February the bar disappears, the prices go back to normal, and the site says "No card needed to start." with no second sentence. The card step stays, without its 20% line. Nobody has to switch it off. Someone who signed up by then still has the 20% saved until their own trial ends (14 February at the latest).
14. **Someone looking to rent a car opens the signup.** Under the heading a line says "Looking to rent a car? Find one here". Pressing it closes the signup and opens the Find a rental car page. The signup does not open again by itself when they go back to the home page.
15. **On the card step, they add a card.** The step says "Last step", "14 days free. $0 today." and "Add your card to get 20% off your first 3 months." The plan line shows the January price: Starter $103.20 a month for 3 months, was $129, "JAN20 APPLIED". They type their card and press "Start my 14-day free trial". Nothing is charged. Under the button: "No charge today. First payment on Jan 16: $103.20." Their portal opens with the card already saved, and story 8 applies from there.
16. **On the card step, they press "Skip for now, add a card later".** The button sits right under the 20% line and above the card fields, so it is seen without scrolling. Their portal opens with no card, and stories 6 to 10 follow.

### The rules

- 20% off the first 3 monthly payments, on every plan. New accounts only.
- For sign-ups from go-live (2 January 2027) until Sunday 31 January 2027, 11:59pm Eastern (Monday 1 February, 4:59am UK). It switches off by itself.
- The discount counts once a card is on the account, and the card must be added before the 14-day trial ends. With no card by then the account closes and there is no discount.
- The 20% is held on the account from the moment of signup, and it can only ever take money off a bill. A bill only exists once a card is on the account, so an account with no card never gets the discount.
- The 3 discounted payments are the first 3 real payments, counted from the day the trial ends.
- JAN20 is applied by our server to every new signup while the offer runs. Another code typed during the offer is refused. A referral link still credits the referrer.
- The sentence "Add one during your trial to get 20% off." shows only while an offer is running and while new signups can skip the card. The 20 is the running offer's own number.
- The card step is the last step of signup, and it can be skipped. Its 20% line shows only while an offer is running, with that offer's own percent and months. It never says "now": someone who skips and adds a card later in the trial gets the same 20%.
- Someone still at the card step keeps the better of a discount they were given earlier and the January one. Never both.

### What it does not do

- It does not change anyone who is already paying, or anyone whose trial started in December.
- It does not give the 20% to someone whose trial ended with no card and who comes back later.
- It does not add a timer or a countdown to the site.
- It does not change the words shown when no offer is running.

### How we know it is working

- Super admin → Promo codes → Campaigns shows "January 2027" as Running and how many companies redeemed JAN20.
- Stripe: new subscriptions carry `promo: JAN20`, and a subscription with a card has 3 discounted invoices ahead of it.
- PostHog: `signup_trial_started` and `card_added_later` with `promo_code = JAN20`. On the card step: `card_step_viewed`, then one of `card_step_card_added`, `card_step_skipped` or `card_step_left`. From 21 December to 2 January every signup was counted as a skip, because there was no card step; from 2 January a skip is someone who pressed the button.
- PostHog: `signup_renter_link_clicked` counts the people who left the signup for the Find a rental car page.
- drive-247.com and drive-247.com/turo-alternative show the bar and the new sentence.
