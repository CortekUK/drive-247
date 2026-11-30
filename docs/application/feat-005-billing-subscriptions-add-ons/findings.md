# Findings · feat-005 · Billing, subscriptions and add-ons

Every gap and suspicion from Ghulam's brief (30 Nov 2026), proved or cleared, plus what testing found on the way. Updated as each slice is done.

**Slice 1 (discounts on the bill, referral reward):** evals `38/38` on 30 Nov 2026 (`evals/RESULTS.md`), after the fixes below. Every reward level (1–6 referrals) is proved on a real Stripe subscription.

## Brief items in this slice

| Brief | Result | Proof |
|---|---|---|
| 3.4 Referral reward: exactly one reward on the subscription | **Cleared.** One tier discount after every run; level up, down and to 0 replace it in one update; a duplicate is cleaned; a steady run writes nothing; a plan change moves it to the new product | `evals/01` 01.3–01.10 on a real Stripe subscription |
| 3.4 Stacking: reward kept last, others left alone | **Cleared.** Admin $20 put first stays first, by id, through every run; the three other functions insert before the reward | `evals/01` 01.7, `evals/02` 02.4 |
| S6 Several discounts on one subscription | **Cleared for order and totals.** Stripe takes them in list order, each on what is left, rounding half up; two, three and four discounts match the hand-worked bill to the cent | `evals/02` 02.8 (rows 5, 6, 7, 10, 11) |
| M8 Referral reward and a promo code on one subscription | **Cleared.** Growth $144.27, Starter $72.24, Scale $171.01 on real invoices | `evals/02` 02.5 |
| M4 (part) Reward vs an add-on line | **Cleared.** The reward touches the plan line only; a $20 add-on line is billed in full ($226.10) | `evals/02` 02.7 |
| §9 Evals clean up `referral_savings` | **Done** | `evals/01` cleanup |

## Found while testing

| # | Finding | Severity | Proof | State |
|---|---|---|---|---|
| F1 | **A plan change with a promotion code wipes every other discount.** `change-subscription-plan-v2` sends `discounts: [{ promotion_code }]` to Stripe's confirm page; Stripe replaces the whole list. The referral reward comes back at the next engine run (up to 15 min), but the upgrade's immediate invoice (`always_invoice`) is made without it, and the signup discount (e.g. BF30) is lost for good: `carryPromoToNewProduct` runs after and finds nothing to carry. Stripe's own page also offers a promo box (`default_allowed_updates: promotion_code`). | High | `evals/02` 02.9 (failed before the fix) | **Fixed** 30 Nov: the code is parked at session and added at confirm, keeping every discount; the page's promo box is off. Deployed to staging; 02.9 passes through the real function |
| F2 | **Billing showed $129 right after signup** while Stripe charged $90.30, until the referral engine ran. | Medium | spec 03; real signups +31 and +37 | **Fixed** on `hamza/feat-002/referral-retest`, deployed to staging 30 Nov; `evals/03` 6/6 |
| F3 | **A circular referral can be approved.** B claims A joined because of B, while A referred B; super admin's approve allows it. | High | ray2, 30 Nov (voided after) | **Fixed**: super admin refuses the reverse of a live referral with a sentence, and the shared attach refuses it on every path; `evals/01-referral-claims-and-links` 01.21 |
| F4 | **Cancel says "Your subscription is cancelled"** while it is only a request; Stripe still bills. Brief D11 keeps cancelling a request with a one-working-day promise. | High | ray2, 30 Nov | **Fixed (screen)**: the last step now says "Your cancellation request is in… within one working day… nothing changes until then". Seen on ray2 30 Nov (Hamza Ray2 Final): screen correct, request pending in super admin, Stripe still trialing with no cancel date. The team reminder (D11) is the cancel slice. |
| F5 | Referral links on ray sites point at production (`drive-247.com/r/…`): `PUBLIC_SITE_URL` falls back to production. | Medium (test sites) | ray2 | **Fixed** in the portal and super admin: the link takes the address of the site it is shown on (ray2 → ray2.drive-247.com, local → localhost). Seen locally: `http://localhost:4003/r/HAMZAFIXCH-6799`; `evals/01-referral-link-host.test.ts`. Not pushed to ray2/staging yet |
| F6 | Share message promises 20% and "or use code" during a campaign, when the friend gets the campaign's 30% and typed codes are refused. | Medium | portal | **Fixed**: the referrals data says which campaign runs; one shared message says "Right now there's Black Friday 2026: you'll get 30% off…" and drops "or use code". Seen locally |
| F7 | Super admin "Used" shows 0 for a code that brought companies in during a campaign. | Low | admin | **Fixed**: Used also counts the companies a referral link brought in during a campaign (HAMZABOTHR-2436 now 3) |
| F8 | "Remember a referral link for (days)" in super admin is not read by the site (fixed 90 days). | Low | code | **Fixed**: the link page reads the setting (through current_offer); cookie seen locally at 90 days = the setting |
| F9 | Billing's reward panel says "Level 1 of 3 · 10% off every bill" at 0 counted referrals; the dialog says "Not yet". | Medium | portal | **Fixed**: an unreached level reads "Level 1 of 3 · Not reached yet". Seen locally |
| F10 | Self-claims are accepted (cannot be approved, but sit in the queue). The approve dialog's discount tick carries over between claims. The void dialog reads "stop counting for ." | Low | ray2 | **Fixed**: claims for yourself, for your own referral, or claimed twice are refused (01.22); approving your own referral says so; the approve dialog starts clean for each claim; the void dialog names the referrer |
| F11 | The Billing tour has no topic for referrals. | Low | portal | **Fixed**: a Referrals topic (code, levels, sharing, claim), 4 steps, each lands on its part of the page. Seen locally |
| F12 | **Referrals switched off still earned a reward.** The engine worked the reward out even when super admin had switched referrals off for that operator (or for everyone), though the settings promise "rewards already on bills are removed on the next sync". | High | code; `evals/01` 01.20 | **Fixed**: off means no reward on the next run; on again puts it back |
| F13 | The level-change email's button goes to the production portal from staging and ray sites (`PORTAL_ROOT_DOMAIN` falls back to production), the same cause as F5. | Low (test sites) | code | Open: needs a per-site setting or a site-neutral link; ask Ghulam |
| F14 | **A referrer whose subscription has ended still has a working code.** A new company still gets the referral discount, and the ended company is credited (it earns a reward again if it resubscribes). Only a suspended company is refused today. | Medium | `evals/01-referral-edges` 01.26 | **Fixed** (decided by Hamza, 30 Nov): the code works while the owner is active, in trial or payment due; refused once ended (`owner_not_subscribed`, "That referral code isn't active right now."); works again by itself when the owner returns. Super admin shows "Paused · not subscribed". Deployed to staging; website/portal/admin wording local |
| F15 | Two referral links: the last one opened is remembered and gets the credit ("last click"). Seen locally: HAMZABOTHR then HAMZAREFTE kept HAMZAREFTE. | Decision | local, 30 Nov | Open: Ghulam to confirm last click (not first) |
| F16 | **Billing showed less than Stripe charges once a referrer has a level.** Starter with BF30 and the 10% level showed $77.40; Stripe's next bill is $81.27. The page (and its Price breakdown) took every percent off the full price; Stripe takes them one after the other, the reward last. Found on ray2 with a real level 1. | High | ray2, 30 Nov (Hamza Both Rounds) | **Fixed**: `subscription-summary-v2.tsx` and `lib/price-trail.ts` take the signup discount, then the stay offer, then the reward, each on what is left |
| F17 | The Price breakdown called referred companies still in their free trial "No longer subscribed, so it doesn't count". | Medium | ray2, 30 Nov | **Fixed**: "In free trial, not counted yet" for a trial, "Not subscribed, so it doesn't count" otherwise |
| F18 | **With referrals switched off, Billing hid the company's own signup discount**: $129.00 shown while Stripe bills $90.30 (BF30). The portal dropped the joined-with code together with the referral reward. | High | ray2, 30 Nov (Hamza Both Rounds switched off) | **Fixed**: the signup discount always shows; only the reward depends on referrals being on |
| F13 seen | The level-change email's "See your referrals" button opened `hamza-both-rounds.portal.ray3.drive-247.com` (Hamna's site) from ray2: staging's PORTAL_ROOT_DOMAIN is set to ray3. | — | Gmail, 30 Nov | Still open (F13) |

## Not yet proved in this slice

- Loyalty reward on a real invoice: it stays switched off; only its place in the list is proved.
- Super admin's "apply twice keeps one" (spec 02.10): QA report.
- The level-change email and notice to the referrer: the billing emails slice.
