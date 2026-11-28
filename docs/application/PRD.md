# Drive247 PRD

What every feature of Drive247 does, in plain language. One section per feature.

This file is the source for `PRD.pdf`. It is edited only through the `prd` skill, and the PDF is
rebuilt from it with `node scripts/build-prd.mjs`. How a feature is built is in its specs, in the
feature's folder.

## Features

| No. | Feature | Status | In one line |
|---|---|---|---|
| 002 | Promo codes, referrals and campaigns | Being built | Money off a new company's subscription by a code, a referral or a campaign such as Black Friday. |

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
16. **A referred company comes back.** If it subscribes again with the same account, it counts again from its next paid bill, and the referrer's level goes back up. It does not get a second new-company discount.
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
33. **No campaign, a referral link, then a typed code.** The company is asked whether to replace the referral discount with the code. The code replaces it only if they say yes. If they do, the referral link no longer counts for that referrer.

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
| No campaign, referral link, then a typed code | The typed code replaces the referral only if the company says yes. |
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

- Story 16: a company that cancels and returns counts again for its referrer. Confirm this is wanted.
- Story 33: once a typed code replaces a referral, the referrer loses that referral. Confirm.
- Black Friday's end date has passed by the time this is relayed (30 November 2026). Ghulam to give the dates if it should run again as a campaign.
