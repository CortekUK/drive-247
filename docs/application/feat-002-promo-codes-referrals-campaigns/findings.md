# feat-002 · Findings: the 9 suspicions

*Hamza · 28 Nov 2026 · branch `hamza/feat-002/promo-codes-campaigns-referrals` (from staging)*

Each of the nine things Ghulam suspected (brief §6), whether it is real, and what was done.

| # | Suspicion | Real? | What was done | Proved by |
|---|---|---|---|---|
| 1 | A use limit can be passed | **Yes.** A use was only recorded by the engine up to 15 min after signup, and the limit counted recorded uses only. | Limited codes now **hold** a use at the card step, under a database lock (`hold_platform_promo_use`). The hold counts toward the limit until the use is recorded, or for 2 hours if the card is never entered. | Not yet on staging (migration not applied). Eval to write: two card steps at once on a 1-use code. |
| 2 | A 30-day trial gives 4 discounted bills | **Yes.** Worked by hand and in Vitest: signup 1 Dec with a 30-day trial got a 4-month coupon covering 31 Dec, 31 Jan, 28 Feb and 31 Mar. | The extra months are now counted on the calendar from the signup moment (`couponMonthsForPaidBills`). Every trial from 0 to 60 days, on 5 different signup dates, covers exactly 3 paid bills. Subscriptions that already have a coupon are not touched. | Vitest, 35 rows. Still to do: one Stripe test clock run. |
| 3 | Changing plan loses the promo discount | **Yes.** The coupon is limited to the old plan's Stripe product. After a plan change it stays on the subscription but takes nothing off the new plan. | **Fixed.** On the plan change's confirm, the same code's terms are minted for the new product, running exactly the bills that were left (`carryOverMonths`), swapped in place; the referral tier stays last. Limit: the proration bill Stripe charges at the moment of the change is not discounted, and the move happens only when the company comes back to Billing (the confirm). | Vitest (3 rows). QA item 10. |
| 4 | Screen and bill can differ by a cent | **Possible.** Three calculators: the landing page, the card step (its own Black Friday math) and Stripe. | The landing page and the card step now use the one money module that the edge functions use. Rounding is to the nearest cent, half up (12.5% off $229 = $200.37). | Vitest. Still to do: confirm Stripe rounds the same way on a test invoice. |
| 5 | A referrer is rewarded before the new company pays | **Yes** (decided to change). | A referral counts only once that company has paid a bill after its trial, and while it is active or its payment is due. During the trial it shows "In free trial, not counted yet" on the portal and in super admin. | Vitest (7 rows). The referral checks were updated: a subscriber in them now has a paid bill. |
| 6 | Referrals cannot be tested on staging | **Yes.** Every staging signup is a test company, and the engine skipped test companies except northwind. | On the **staging project only** (decided by the project's own address, which no setting can change), test companies are in scope. Production can never switch this on. | Code. Eval to write on staging. |
| 7 | A referrer gets nothing during a campaign | **Yes** (decided to change). | During a campaign a carried referral is still sent. The server gives the campaign's discount, notes the referral on the subscription, and the engine credits the referrer (without the new company's referral discount). | Vitest for the rule. Eval to write. |
| 8 | A fixed code larger than the plan | **Math is safe**: Starter with $150 off is $0, never negative. | Nothing carries to the next bill in our math. | Vitest. Still to do: confirm on a Stripe test invoice that Stripe does not carry the rest over. |
| 9 | A company that cancels and returns | It cannot use a promo code again (not a new company). Its referral stays linked, so it **counts again** from its next paid bill and the referrer's level comes back. | Nothing changed. **Ghulam to confirm** this is wanted (PRD, "Not decided yet"). | Read in the code. |

## Other things found

- **4 of the existing referral checks already fail on staging's branch** (steps 15, 16, 19, 20 of `_tests/referrals`), before any of this work. Same 4 after it. Not looked into yet.
- **Black Friday ends Mon 30 Nov 11:59pm ET.** The migration adds it as the first campaign, but only where the BF30 code exists. Staging does not have BF30, so on staging it has to be created first (with WELCOME20 and DRIVE20, brief §12).
- The site's Black Friday file (`apps/web/src/lib/black-friday.ts`) is **removed**. The landing page, the card step, the plan picker and the leave offer now read the running campaign from the database.

## Not done yet

- The migration, `staging-seed.sql` and the changed functions are **not applied or deployed** anywhere, and ray2 is not pushed. That needs Hamza's OK and a message in the group first.
- So the staging evals (`evals/01`, `03`–`06`, and `02-money-stripe` which also needs a Stripe test key) are written but **not run**. Only `evals/02-money.test.ts` (78 rows, Vitest) has run, and passes.
- The QA report is written; nothing on it is ticked.
