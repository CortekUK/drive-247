# Round 3: billing, subscriptions and add-ons

*Brief for Hamza · From Ghulam · Mon 30 Nov 2026 · Starts after the two owed evals of round 2 are proved*

> **Your task in one line.** Own everything about how a rental company pays Drive247: the plan, changing it, pausing, cancelling, a failed card, add-ons, discounts on the bill, and every email and reminder around them. Walk every flow, list what is wrong, fix it, build what is missing, and prove it.

This is both a QA pass and a build. Where something works, prove it. Where it is weak or missing, this brief says so and you close the gap.

## 1. Decisions already made (Ghulam, 30 Nov)

| # | Decision |
|---|---|
| D1 | This is a QA pass and a build. Gaps and optimisations are in scope. |
| D2 | It covers every v2 company, not only Northwind. v1 companies may be touched too. |
| D3 | There is no credit system. Every service that costs credits today becomes free. |
| D4 | Billing emails are in scope. |
| D5 | Only the UAE Stripe account counts. The UK account is not part of this task. |
| D6 | Feature folder: `docs/application/feat-005-billing-subscriptions-add-ons/`. Path as always: PRD, specs, evals, QA report, pull request from `ray2`. |
| D7 | Credits already held: nothing is taken back and nothing is given back. No credit on the next bill, no refund. We simply stop asking anyone to buy credits, and stop charging credits for anything. |
| D8 | The three premium add-ons (CheckMyDriver, Inshur, Turo Sync) cost **$20 a month each** for now. |
| D9 | A downgrade takes effect at the **end of the period**, not straight away. No credit is created. |
| D10 | A company may remove its own add-on. It stops at the end of the period, with no refund. |
| D11 | Cancelling stays a request that a person approves. The company is promised an answer within one working day, and the team is reminded if nobody acts. |
| D12 | The 14-day trial is the one model for every new company. |
| D13 | Our own emails: trial ending, card failed and each reminder, access stopped, cancelled. The receipt stays Stripe's. |
| D14 | Functions that cost Drive247 money (AI, verification, texts) refuse a company past its grace window. Functions a renter touches never do. |
| D15 | Add-ons are for v2 companies only. v1 keeps what it has, minus credits. |

## 2. Production today, in numbers

Read on 30 Nov 2026. Use these to judge how much each area matters.

| What | Number |
|---|---|
| Companies | 80: 12 on v2, 68 on v1 |
| On the UAE account | 70 |
| On the UK account | 10, all v1, with 1 active subscription |
| Subscriptions | 28 active, 11 trialing, 3 past due, 10 never completed, 41 cancelled |
| Grace window after a failed payment | 7 days, set in super admin |
| Credit wallets | 80, of which 78 hold a balance; 18,094 credits in total |
| Credits spent in the last 30 days | 207 e-signatures. 3 credit packs bought. |
| Add-ons ever subscribed | 0 |
| Retention offers ever accepted | 0 |
| Referrals ever made | 1 |
| Loyalty rewards | Switched off |

## 3. The map: every flow, and how it works today

One or two lines each. "Today" is what the code does, read on 30 Nov.

### 3.1 The subscription

| Flow | Today |
|---|---|
| Plans | Signup plans for everyone, plus per-company plans a super admin can set. Price, interval, trial days. |
| Starting a plan | From signup's card step, from Billing in the portal, or from a payment link sales sends. |
| Trial | Stripe runs it. The sidebar shows the days left. |
| Renewal | Monthly bill from Stripe. Billing shows recent payments, a receipt and the next invoice. |
| Upgrade or switch plan | Goes through Stripe's own "confirm your plan change" page. The difference is charged straight away. |
| Downgrade | Same page. Takes effect now, and the difference becomes a credit on the next bill. **To change (D9):** it must take effect at the end of the period. |
| Pause | 1 or 2 months. Not allowed in the last 10 days before a bill. Bills are voided while paused, and it resumes by itself on the same billing day. |
| Cancel | The company cannot cancel by itself. The flow offers help, then one retention offer, then files a **request**. A person in super admin does the actual cancelling. The team gets an email. |
| Retention offer | Money off for a few months, set in super admin (default 10% for 1 month). Once per company, ever. |
| Coming back | A cancelled company subscribes again from the gate dialog. |

### 3.2 When money fails

| Flow | Today |
|---|---|
| Card fails | Stripe retries. The company keeps working for the grace window. The sidebar chip goes amber, then red in the last 3 days. |
| Grace runs out | Hard gate: only Billing and Settings open, with the link to pay the invoice. |
| Paying the overdue bill | Access comes back by itself; screens refresh every 5 seconds while something is pending. |
| Cards | Add, replace, set default, in the card manager. |
| Refunds and disputes | The webhook records refunded charges and disputes. Nothing is shown to the company. |
| Repair job | Runs every hour and corrects a company whose state drifted from Stripe. |

### 3.3 Add-ons (premium integrations)

| Flow | Today |
|---|---|
| Catalog | 13 integrations. 3 are marked premium: CheckMyDriver, Inshur, Turo Sync. |
| Subscribing | Added as its own line on the same Drive247 bill. Nothing is charged today; it starts on the next bill. "First month free" is a one-time credit. |
| When it is refused | No plan, plan past due, plan ending, a yearly plan, or another currency. |
| Removing | Only a super admin can remove one. It stops with no refund and no charge for the rest of the period. |
| Usage charges | Per-use items that land on the next bill. Haris's premium verification checks (feat-003) are the first. |
| Who has it | Northwind only, fixed by name in three files that a test keeps equal. |

### 3.4 Discounts on the bill

| Flow | Today |
|---|---|
| Promo codes and campaigns | Yours already (feat-002). |
| Referral reward | A job every 15 minutes works out each referrer's tier and keeps exactly one reward on their subscription. |
| Claiming a referral late | "Someone joined because of me" files a claim in super admin's queue. A person decides. |
| Loyalty rewards | Built, runs daily, switched off. |
| Stacking | A referral reward is kept last; other discounts are left alone. |

### 3.5 What the company is told

| Channel | Today |
|---|---|
| Emails that exist | Subscription activated. Payment link from sales. Referral tier changed. Cancellation request (to the team, not the company). |
| In the portal | Sidebar chip, gate dialog, payment due bar, paused bar, soft reminder. |

### 3.6 Super admin

| Tool | Today |
|---|---|
| Per company | See plan and state, change price, give a discount, cancel, mark an invoice paid, end a test subscription, switch the gate off for one company. |
| The list | Live billing state for every company, with Sync now. |

## 4. Gaps and things to build

Each one was confirmed in the code or the data on 30 Nov.

| # | Gap | Why it matters |
|---|---|---|
| G1 | **Credits are still live.** An e-signature costs 7 credits, a text 2, a verification 31. With too few credits an agreement is refused. 207 were spent in the last 30 days. | D3 says these are free. Every company except Northwind can still be blocked from sending an agreement. |
| G2 | **Credits are still handed out and sold.** The webhook still gives a 100-credit reward, credit packs can still be bought, and a job retries agreements that failed for lack of credits. | All of it goes when credits go. |
| G3 | **78 companies hold 18,094 credits**, some of them bought. | Decided (D7): the balances are left as they are and never used again. Remove every place that shows a balance, warns about a low one, or offers a pack. |
| G4 | **Add-ons are Northwind only.** | D2 says all of v2. The gate has to widen in all three places. |
| G5 | **The three premium add-ons have no price.** The code refuses to subscribe when the price is empty, so nobody can subscribe to any of them. | Decided (D8): $20 a month each. Set the price on staging first, then it goes to production at the relay. |
| G6 | **A company cannot remove its own add-on.** Only a super admin can. | Decided (D10): build self-serve removal, effective at the end of the period. |
| G7 | **Almost no billing emails exist.** There is none for: trial ending, receipt, card failed, each reminder during grace, access stopped, payment received, plan changed, paused, resumed, cancellation confirmed, add-on added or removed. | D4 and D13. Check first which of Stripe's own emails are switched on in the UAE account, so nobody gets the same message twice. |
| G8 | **The paywall is mostly in the browser.** Only one edge function checks the subscription on the server. | A company past its grace window can still call the others. Decided (D14): gate the ones that cost us money. List them in your spec. |
| G9 | **No self-serve cancel.** | Decided (D11): it stays a request. Build the one-working-day promise and the reminder to the team. |
| G10 | **Refunds and disputes are recorded but shown nowhere to the company**, and nothing tells the team. | A chargeback on our own bill should reach a person. |
| G11 | **10 subscriptions never completed their checkout.** | Check what those companies see in the portal, and whether they can start again cleanly. |

## 5. Things I suspect are wrong

Not proved. Each one is yours to prove or clear.

| # | Suspicion | How to check |
|---|---|---|
| S1 | **A plan change may swap the wrong line.** The plan-change function takes the first line on the subscription and treats it as the plan. An add-on is a line on the same subscription. | Subscribe to an add-on, then upgrade. See which line Stripe changes. |
| S2 | A plan change is allowed while the plan is past due or in trial. | Try both. Say what should happen. |
| S3 | A downgrade scheduled for the end of the period may drop or duplicate add-on lines when it takes effect. | Schedule a downgrade with an add-on on the bill, move the test clock past the period end, read the invoice. |
| S4 | A pause voids the whole bill, add-on lines included, and usage charges may be lost with it. | Pause with an add-on and a usage charge waiting. |
| S5 | When a plan is cancelled, add-on rows may stay "active" in our database. | Cancel a plan that has an add-on. Read the rows. |
| S6 | Several discounts on one subscription: promo, referral reward, retention offer, loyalty reward, a super admin's discount. The order and the total may not be what anyone expects. | Put two, then three, on one subscription. Work the bill out by hand first. |
| S7 | "Mark invoice paid" in super admin may leave Stripe and our database disagreeing. | Mark one paid, then let the repair job run. |
| S8 | The usage reporting function was once open to anyone. Its own comment says so. | Confirm it now refuses a caller who is not signed-in staff. |
| S9 | The first-month-free credit is given once per integration per company. Cancelling and subscribing again should not give it twice. | Subscribe, cancel after a bill, subscribe again. |

## 6. Optimisations worth making

| # | What | Why |
|---|---|---|
| O1 | One place that says "what state is this company's billing in". | The portal hook, the server gate, the admin list and the repair job each work it out. Your rule: one implementation, every app calls it. |
| O2 | One money module for the bill, joined with the one you built in feat-002. | Plan price, add-on lines, usage charges and discounts should be worked out in one place. |
| O3 | Delete the credits code once G1 to G3 are settled, on every app, not only hide it. | Dead paths that can still block an agreement are a risk. |
| O4 | The billing emails as one set, with one layout and Trax as the voice. | None exist, so they can be built consistently from the start. |

## 7. The money

Money gets extra care. Every number that ends on a bill needs a worked example by hand, a Vitest row, and a line in the QA report that a person redoes on a calculator.

| # | Case to work out by hand |
|---|---|
| M1 | Upgrade in the middle of a period: what is charged today. |
| M2 | Downgrade in the middle of a period: nothing changes today, the lower price starts on the next bill, no credit. |
| M3 | Add-on at $20 subscribed mid-period: nothing today, $20 on the next bill, first month free where it applies. Removed mid-period: still on until the period ends, no refund. |
| M4 | Plan plus one add-on plus one usage charge plus one percent discount: which lines the discount touches. |
| M5 | Pause for 1 month and for 2 months: every bill before, during and after. |
| M6 | Retention offer accepted: the next bills, and the bill after it runs out. |
| M7 | Card fails on day 0: each retry day, the last day of grace, the day after. |
| M8 | Referral reward and a promo code on one subscription. |

## 8. What to hand in

| # | What | Where |
|---|---|---|
| 1 | PRD section for feat-005, plain language | `docs/application/PRD.md` |
| 2 | Specs with numbered statements | `docs/application/feat-005-billing-subscriptions-add-ons/specs/` |
| 3 | Evals, and the money table in Vitest | `…/evals/` |
| 4 | QA report | `…/qa-report.md` |
| 5 | A findings file: every gap and suspicion above, proved or cleared | `…/findings.md` |
| 6 | Pull request from `ray2`, and a Supercut for Ghulam | |

## 9. How to work

- **Staging only, UAE test Stripe only.** Use Stripe test clocks to move time: a trial ending, a renewal, each retry day.
- **The scheduled jobs on staging are switched on** since 30 Nov. The referral, pause and repair jobs will act on your test companies while you work. Your evals must clean up after themselves, including `referral_savings`.
- **Evals must be able to run on any day.** Do not write one that only works when no campaign is live.
- **After changing a shared file, redeploy every function that uses it.** Six of your functions were running old code on 30 Nov for this reason.
- **Say it in the group before changing staging's database or a shared function.**
- **Haris's premium verification charges use the same bill.** Agree with him how a usage charge is written, so there is one way.
- Never production. Never a live key on staging.

### Not in your task

- The UK Stripe account and moving those 10 companies.
- What a renter pays a rental company (bookings, deposits, Stripe Connect).
- Promo codes and campaigns themselves; only how they show on a bill and survive a plan change.

## 10. Questions for Ghulam

All nine questions from the first draft were answered on 30 Nov and are now decisions D7 to D15 in section 1. Nothing is open. If you find something this brief does not decide, ask before building.

## 11. Where to look

| Area | Files |
|---|---|
| Billing screen | `apps/portal/src/components/billing-v2/` |
| Gate, chip, bars | `apps/portal/src/components/subscription/`, `apps/portal/src/hooks/use-tenant-subscription.ts` |
| Grace window | `apps/portal/src/hooks/use-subscription-grace-days.ts`, `supabase/functions/_shared/subscription-gate.ts` |
| Plan change | `supabase/functions/change-subscription-plan-v2/` |
| Pause | `supabase/functions/subscription-pause/`, `subscription-pause-run/`, `_shared/subscription-pause.ts` |
| Cancel and retention | `cancel-flow-dialog-v2.tsx`, `supabase/functions/accept-retention-offer/`, `notify-cancellation-request/` |
| Webhook and repair | `supabase/functions/subscription-webhook/`, `reconcile-subscriptions/` |
| Add-ons | `supabase/functions/integration-billing/`, `apps/portal/src/lib/integration-billing/` |
| Credits | `apps/portal/src/app/api/esign/route.ts`, `apps/booking/src/app/api/esign/`, `supabase/functions/agreements-v2/`, `create-credit-checkout/`, `manage-credit-wallet/`, `retry-credit-failed-agreements/` |
| Referrals | `supabase/functions/tenant-referrals/`, `referral-engine/` |
| Loyalty rewards | `supabase/functions/tenure-rewards-run/` |
| Stripe account choice | `supabase/functions/_shared/subscription-stripe.ts` |

Keys and tokens are never kept in this folder.
