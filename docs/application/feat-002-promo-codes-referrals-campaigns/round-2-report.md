# Round 2 report · Promo codes, referrals and campaigns

*Hamza · 28 Nov 2026 · branch `hamza/feat-002/promo-codes-campaigns-referrals` (made from staging) · brief: `docs/team/hamza/2026-11-27-friday-promo-codes-campaigns-referrals.md`*

This is the record of round 2: what Ghulam asked for, how each part worked **before**, how it works **now**, and what is still open. Examples use made-up companies: **Sunset Rentals** (already a customer) and **Ali**, **Bilal**, **Sara** (signing up).

---

## 1. Where it stands

| | State |
|---|---|
| Code | Built and committed on the branch (9 commits). Not pushed to ray2. |
| Staging database | Migration and seed **applied** (28 Nov). Checked after applying. |
| Edge functions | Changed, type-checked, **not deployed** to staging yet. |
| Money math | **78 of 78** Vitest rows pass (`evals/02-money.test.ts`). |
| Staging evals | Written (`evals/01`, `03`–`06`, `02-money-stripe`), **not run** yet: they need the functions deployed and, for Stripe, a test key. |
| Local check in Chrome | Landing page, card step (mock mode) and Super admin checked. Two real bugs found and fixed. See section 5. |
| QA report | Written (30 items), nothing ticked yet. Done on ray2 and real phones. |

---

## 2. Each part: before and now

### 2.1 Promo codes

A word like **WELCOME20** that takes money off a new company's subscription for a set time.

| | Before | Now |
|---|---|---|
| Creating a code | Super admin, Codes tab. | Same. |
| Limiting a code to plans | Typed by hand as internal plan keys (e.g. `growth_2`). Production has a code limited to a plan that does not exist. | **Picked from a list** of the plans on sale, with name and price. A stored key that is no longer a plan shows in red as "(not a plan)" and can be removed. |
| Use limit (e.g. "1 use") | Counted only uses the referral engine had already recorded, up to 15 minutes after signup. **Two companies at the same moment could both use a 1-use code.** | A use is **held** the moment the card step starts, under a database lock. The second company at the same moment is refused: "That code has already been used as many times as it allows." An abandoned card step stops counting after 2 hours. |
| "3 months" with a free trial | Extra months were added per whole 30 days of trial. **A 30-day trial from 1 Dec gave 4 discounted bills.** | Counted on the calendar from the signup moment: **exactly 3 paid bills** for any trial from 0 to 60 days, on any date. |
| Changing plan while the discount runs | The discount was tied to the old plan's Stripe product, so **it stopped working after a plan change**. | When the plan change is confirmed, the discount moves to the new plan **for the bills that were left**. |
| Prices on screen vs. the bill | Three different calculators (landing page, card step, Stripe). | **One** money module used by the landing page, the card step and the server. Rounded to the nearest cent, half up. |

**Example.** Ali picks Growth ($229) and types `welcome20`.
- Before and now: he sees $183.20/month for 3 months, then $229.
- Now also: if Ali moves to Scale in month 2, the 20% follows him for the 2 bills left.

### 2.2 Referrals

Every subscribed company has its own code and link (e.g. **SUNSET-4821**). A new company that uses it gets **20% off for 3 months**. The company that shared it gets money off its own bill: **10%** for 1 counted company, **20%** for 3, **30%** for 5 (levels, never added together).

| | Before | Now |
|---|---|---|
| When a referred company counts | As soon as it **started its free trial**, even if it never paid. | Only once it has **paid its first bill**. It keeps counting while active or payment due, and stops when it cancels or goes unpaid (decided by Ghulam, 27 Nov). |
| What the referrer's page shows | "Subscribed" or "Not subscribed". | "Counts", "**In free trial, not counted yet**", or "Not counted". The same words in Super admin. |
| Testing on staging | Impossible: every staging signup is a test company, and the engine skipped test companies (except northwind). | On the **staging project only**, test companies are included. Decided by the project's own address, so production can never switch it on. |
| Staging data | No referral settings, no tiers, no WELCOME20/DRIVE20. | Seeded: programme on, 20% for 3 months, 4 digits, 90 days, tiers 1→10% / 3→20% / 5→30%, WELCOME20, DRIVE20 (1 use). |

**Example.** Bilal joins through Sunset's link.
- Before: Sunset's bill dropped 10% the day Bilal started his trial, even though Bilal had paid nothing.
- Now: during Bilal's 14-day trial, Sunset's page says "In free trial, not counted yet". On the day Bilal pays his first bill, he counts, and Sunset's **next** bill is 10% lower.

### 2.3 Campaigns (new)

An offer for everyone for a few days. It shows a banner and applies itself; nobody types anything.

| | Before | Now |
|---|---|---|
| Who sets up a sale | A **developer**: Black Friday's dates, code, banner and wording were all typed into the site's code (`apps/web/src/lib/black-friday.ts`). | **Ghulam, in Super admin → Promo codes → Campaigns.** He gives it a name, picks a code, sets the start and end (time zone shown), writes the banner line, headline and small print, and can choose a leave-offer code. |
| Two sales at once | Not possible to set up at all. | Refused when saving: "It overlaps "Black Friday 2026". Only one campaign can run at a time." The database refuses it too. |
| End of the sale | By the clock in the site's code. | The campaign's end and its code's end are **always the same moment**: saving sets the code to expire with the campaign. |
| Stopping early | Needed a developer. | **Stop** button. The banner goes within a minute, on open pages too, and the code stops at the same moment. |
| Results | Not shown. | The list shows each campaign's state (Draft, Scheduled, Running, Ended) and how many companies signed up with it. |
| Black Friday 2026 | Hand-written in the site. | **The first campaign**, in the database: BF30, 30% off the first 3 monthly payments, until Mon 30 Nov 2026, 11:59pm ET, with the same banner and wording. The hand-written file is removed. |
| Trying it before it starts | `?bf_now=` on the site. | `?offer_now=` (and the old `?bf_now=`). Staging and local only, never drive-247.com. |

**Example.** Ghulam creates "New Year sale, 25% off, 1–7 Jan".
- Before: he asks a developer, who changes the code and deploys.
- Now: he fills in the form and presses Schedule. On 1 Jan the banner appears; on 7 Jan it goes.

### 2.4 The leave offer

When someone tries to leave the card step, they are offered a code once.

| | Before | Now |
|---|---|---|
| Which code | Always **WELCOME20**, fixed in the site. | Chosen in **Super admin → Promo codes → Settings → Leave offer code** (default WELCOME20; empty = no offer). A running campaign can set its own. |
| The words | "20% off your first 3 months", fixed. | Built from the chosen code ("Start your free trial today and get 20% off for your first 3 months"). |

**Example.** Sara reaches the card step and moves to close the page. A box offers her the code Ghulam picked. If she accepts, the price drops at once.

### 2.5 Which code wins

One discount per new company.

| Situation | Before | Now (decided by Ghulam, 27 Nov) |
|---|---|---|
| Campaign running, nothing else | Campaign code. | Campaign code, **applied by the server**. |
| Campaign running, came by Sunset's link | Campaign code. The referral was **dropped**, so **Sunset got nothing**. | Campaign discount for Bilal, **and Sunset still gets credit** for the referral. |
| Campaign running, types WELCOME20 | Replaced by the campaign code. | **Refused**: "The campaign offer is already applied to your account." |
| No campaign, came by Sunset's link, then types WELCOME20 | The typed code replaced the referral silently. | The card step **asks first**: "Use WELCOME20 instead? Only one code can be used, and the referral would no longer count." Only "Use WELCOME20" changes it. |
| Campaign ends while someone is on the card step | Card step carried on. | Card step carries on; the price shown is the price charged. |

---

## 3. The nine suspicions

| # | Suspicion | Real? | What was done |
|---|---|---|---|
| 1 | A use limit can be passed | **Yes** | Uses are held at the card step under a lock. |
| 2 | A 30-day trial gives 4 discounted bills | **Yes** | Calendar-based months: always 3 paid bills. |
| 3 | Changing plan loses the discount | **Yes** | The discount moves to the new plan for the bills left. (The extra bill Stripe charges at the moment of the change is not discounted.) |
| 4 | Screen and bill differ by a cent | Possible | One shared calculator now. To confirm on a real Stripe test bill. |
| 5 | Referrer rewarded before the new company pays | **Yes** (decided to change) | Counts only after the first paid bill. |
| 6 | Referrals cannot be tested on staging | **Yes** | Test companies included on staging only. |
| 7 | Referrer gets nothing during a campaign | **Yes** (decided to change) | Referrer is credited. |
| 8 | Fixed code bigger than the plan | Math is safe | $150 off a $129 plan = $0, never negative. To confirm on a real Stripe bill that nothing carries over. |
| 9 | A company that cancels and comes back | — | It counts again for its referrer from its next paid bill. **Ghulam to confirm.** |

---

## 4. The math (all pass in Vitest)

| Case | Working | Result |
|---|---|---|
| BF30 on Starter / Growth / Scale | × 0.70 | $90.30 / $160.30 / $244.30 |
| WELCOME20 on Growth | 229 × 0.80 | $183.20 |
| $150 off once on Starter | 129 − 150 → 0 | $0.00 |
| BF30 then the 30% referral reward, Growth | 229 → 160.30 → 112.21 | $112.21 (not 60% off) |
| 12.5% off Growth | 28.625 off → 28.63 | $200.37 |
| Growth, BF30, signup 25 Nov, 14-day trial | bills 9 Dec, 9 Jan, 9 Feb at $160.30; 9 Mar at $229 | saved $206.10 |
| Referrer on Growth, 0–6 counted companies | tiers 10/20/30% | $229, $206.10, $206.10, $183.20, $183.20, $160.30, $160.30 |

---

## 5. Checked locally in Chrome (28 Nov)

| Check | Result |
|---|---|
| Landing page bar during Black Friday, read from the database | Passed |
| Plan prices during Black Friday ($90.30 / $160.30 / $244.30) | Passed |
| One minute after the end: no bar, full prices | Passed |
| Card step (mock mode): campaign box with the campaign's own words, discounted plan picker, no code field | Passed |
| Card step: switching plan updates the campaign box | Passed |
| Super admin: Campaigns tab lists Black Friday 2026, running, times in your time zone | Passed |
| Super admin: empty name, end before start, overlap with Black Friday all refused with words | Passed |
| Super admin: schedule a test campaign; its code ends with it; Stop ends both at once; Black Friday untouched | Passed |
| Super admin: plan pick-list on a new code | Passed |
| Super admin: invalid leave offer code refused | Passed |
| Leave offer panel, phone sizes | **Not checked yet** (on ray2 and real phones) |

**Bugs found while checking, and fixed:**
1. **A signup with no code would have missed the Black Friday discount.** The card step sent such signups to the old payment function, which knows nothing about campaigns. It now always uses the campaign-aware one.
2. **The hold function failed when applying to staging** (a type mismatch). Fixed in the migration file and re-applied.

**Small things noticed, not fixed:**
- After a refused leave offer code, the box keeps showing the wrong text until the page reloads (the saved value is correct).
- During a campaign, typing an expired code says "campaign offer already applied" instead of "expired".
- Already reported in round 1: "1â€“5 vehicles" shows broken characters; "then discounted/month" wording.

---

## 6. What changed on staging (28 Nov)

| Change | Why |
|---|---|
| Migration `20261128120000_feat002_campaigns_and_code_holds.sql` applied | Campaigns table, use holds, leave offer setting, Black Friday as a campaign |
| `staging-seed.sql` applied | Referral settings, tiers, WELCOME20, DRIVE20 (BF30 was already there) |
| New staging super admin `hamza.shafique12123+admin@gmail.com` | The shared staging login no longer works; needed to test Super admin. Password only in the gitignored `.staging-admin-hamza.local`. |
| A test code and test campaign were created and **deleted** again | Super admin check |
| Two real staging signups, `hamza.shafique12123+20` and `+21` | Created by mistake while mock mode was off. **To delete.** |

Nothing was changed on production.

---

## 7. Still to do

1. Deploy the six changed functions to staging, one at a time, each checked: `promo-code-lookup`, `signup-payment-intent-v2`, `referral-engine`, `tenant-referrals`, `admin-promo-codes`, `change-subscription-plan-v2`.
2. Push to ray2.
3. Run the staging evals, and the Stripe test-clock eval with a Stripe test key.
4. Do the QA report on ray2 and real phones (iPhone and Android first).
5. Ghulam's answers on: a returning company counting again (suspicion 9); a typed code taking the credit away from the referrer.
6. Black Friday ends Mon 30 Nov 11:59pm ET. When this is relayed to production, the migration adds Black Friday as a campaign there too (only if it is still running). For a future sale, Ghulam just creates a campaign.
7. Delete the `+20` and `+21` staging test signups.

---

## 8. Files

| What | Where |
|---|---|
| PRD section | `docs/application/PRD.md` (feat-002) |
| Specs 01–06 | `docs/application/feat-002-promo-codes-referrals-campaigns/specs/` |
| Evals | `.../evals/` |
| QA report | `.../qa-report.md` |
| Findings (9 suspicions) | `.../findings.md` |
| Staging seed | `.../staging-seed.sql` |
| Migration | `supabase/migrations/20261128120000_feat002_campaigns_and_code_holds.sql` |
| Money module (one place for all prices) | `supabase/functions/_shared/platform-promo-money.ts` |
| Campaigns tab | `apps/admin/components/admin/promo-codes/campaigns-tab.tsx` |
