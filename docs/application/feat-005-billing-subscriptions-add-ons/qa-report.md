# QA report · feat-005 · Billing, subscriptions and add-ons

**Checked by:** Hamza · **Status:** 0 of 37 checked · **Evals:** 38/38 statements proved on staging (`evals/RESULTS.md`, 2 Dec, commit `d96ece99`). Referral programme (feat-002) re-proved alongside: 53/53.

| Part | Where | Checked |
|---|---|---|
| 1. Full check | `ray2.drive-247.com`, `{company}.portal.ray2.drive-247.com`, `admin.ray2.drive-247.com` | 0 of 33 |
| 2. Staging look | the staging sites, after the relay reaches staging | 0 of 2 |
| 3. Production check | northwind, live | 0 of 2 |

**Before part 1 (done 1–2 Dec):** migration `20261201130000_scheduled_plan_change.sql` is on staging; every changed function is deployed to staging one at a time and checked (list in "For the relay" at the end); ray2 is on `d96ece99`. The three premium add-ons (Turo Sync, Inshur, CheckMyDriver) are $20/month on staging.

**Logins.** Companies sign in with an emailed code: open the email and read the newest code (not the preview). Super admin: the staging super admin in `.staging-credentials.local`. Test card `4242 4242 4242 4242`, any future date, any CVC.

| Company | Portal | Login email | What it is for |
|---|---|---|---|
| Hamza Ref Test | `hamza-ref-test.portal.ray2.drive-247.com` | `hamza.shafique12123+35@gmail.com` | Growth, BF30 + 10% referral reward, $144.27/month |
| Hamza Fix Check | `hamza-fix-check.portal.ray2.drive-247.com` | `+37` | Scale, leave offer accepted, a partly refunded bill |
| Hamza Ray Two | `hamza-ray-two.portal.ray2.drive-247.com` | `+24` | Came back after a cancel (in trial) |
| Hamza QA Three Cars | `hamza-qa-three-cars.portal.ray2.drive-247.com` | `+3` | On a plan made only for it ($99) |

**Scheduled jobs:** fixed 4 Dec; the jobs on staging now use the current key (item 36). Three jobs that use their own secrets are still refused.

## Part 1 · Full check (ray2)

### 1. Billing shows what Stripe will charge

- **Why by hand:** spec 02 money, a screen.
- **Do:** sign in to Hamza Ref Test, open Billing. Open **Breakdown**.
- **You should see:** $144.27 / month. Next bill Dec 30, 2026, $144.27. Breakdown: Base plan $229.00 → Promo code BF30 −$68.70 = $160.30 → Referred Hamza Fix Check −$16.03 = $144.27. No add-on line.
- **How to be sure:** on a calculator: 229 × 0.70 = 160.30; 160.30 × 0.90 = 144.27. Both should match the screen to the cent.
- [ ] Checked

### 2. Upgrade shows Stripe's own figures

- **Why by hand:** spec 04, a screen; the figures come from Stripe.
- **Do:** Billing → **Upgrade** → **Upgrade to Scale**. Watch the numbers appear. Do not continue to payment.
- **You should see:** "…" and a greyed-out **Continue to payment** for a few seconds, then a Today amount (about $55–80, it falls a little each day) and "From your next bill, Dec 30: $219.87 /month" with $349.00 crossed out. Nothing jumps from one figure to another.
- **How to be sure:** 349 × 0.70 × 0.90 = 219.87.
- [ ] Checked

### 3. A downgrade waits for the end of the month

- **Why by hand:** spec 04 (Ghulam D9), a screen.
- **Do:** Upgrade → **Switch to Starter**. Read it; do not continue.
- **You should see:** Today $0.00, "Nothing to pay now. You keep Growth until Dec 30, 2026, and move to Starter on that bill." Next bill $81.27 with $129.00 crossed out. Footer: "Nothing changes until then. You can switch back any time."
- **How to be sure:** 129 × 0.70 × 0.90 = 81.27.
- [ ] Checked

### 4. Booking and undoing a downgrade

- **Why by hand:** spec 04, a flow across screens.
- **Do:** Switch to Starter → **Continue to switch**. Back on Billing, read the line under the price. Click **Keep Growth**.
- **You should see:** "Moving to Starter on Dec 30, 2026 · Keep Growth"; next bill $81.27. After Keep: a toast "You're staying on Growth", the page reloads, the line is gone, next bill $144.27 again.
- **How to be sure:** nothing was charged on the card (no new bill in the list).
- [ ] Checked

### 5. The plan list

- **Why by hand:** a screen.
- **Do:** Upgrade. Read the three cards.
- **You should see:** Starter 1–5 vehicles $129, Growth 6–20 $229 "Your plan's price, before your discounts", Scale 21–50 $349. The dash in "1–5" is a real dash (no "â€“").
- [ ] Checked

### 6. Pause: the rules on the calendar

- **Why by hand:** Ghulam's pause rules, a screen.
- **Do:** Billing → **Pause**. Look at December. Pick Dec 25, then **1 month**.
- **You should see:** days before today and Dec 21–30 greyed out (the last 10 days before the Dec 30 bill); Dec 31 open. With Dec 25 you cannot pause (the button stays grey).
- [ ] Checked

### 7. Pause: book it and cancel it

- **Why by hand:** a flow.
- **Do:** Pause → pick Dec 10 → **1 month** → **Pause subscription**. Then click **Pause booked** → **Cancel pause** → **Yes, cancel pause**.
- **You should see:** before booking: "Paused for 1 month. No charge on Dec 30, 2026. Your next bill is on Jan 30, 2027." After booking: the button says "Pause booked", next bill Jan 30, 2027. After cancelling: "Your pause was cancelled", the button says "Pause", next bill Dec 30 again.
- [ ] Checked

### 8. Booking site while paused

- **Why by hand:** a third party sees it (renters); needs a pause that has started.
- **Do:** book a pause on a company that starts tomorrow (item 7, but keep it), and the next day open that company's booking site, e.g. `hamza-ref-test.ray2.drive-247.com`, and `…/booking?site=v2`. Then cancel the pause.
- **You should see:** "Booking on hold for … days. New reservations open again on …", and on the booking page "isn't taking new reservations right now", with no way to book.
- **Note:** the pause job does not run on staging (see above), so Stripe is not paused; only the notice is being checked.
- [ ] Checked

### 9. Cancel: help first, then the leave offer

- **Why by hand:** Ghulam D11, a flow.
- **Do:** Billing → **Cancel** → **The price is too high for us**. Read. Then **Back**.
- **You should see:** "Stay, and save 10%", $129.84 /month with $144.27 crossed out, "You save $14.43 over the month."
- **How to be sure:** 144.27 × 0.90 = 129.84.
- [ ] Checked

### 10. Cancel: the request

- **Why by hand:** a flow.
- **Do:** Cancel → **I still want to cancel** → pick a reason → **Request cancellation**. Close it, look at Billing, click Cancel again.
- **You should see:** "Your cancellation request is in… You keep Growth until Dec 30, 2026". Billing then says "Cancellation requested on [today]. Our team will be in touch; nothing changes until then." Cancel again shows "We already have your request".
- [ ] Checked

### 11. Super admin answers the request

- **Why by hand:** spec 04 (D11), super admin screen.
- **Do:** `admin.ray2.drive-247.com/admin/requests`. On Ref Test's pending request choose **Rejected** → **Reject request**. Then try to set it to Approved.
- **You should see:** "Reject Hamza Ref Test's cancellation request? Their subscription carries on unchanged." → toast "Cancellation request rejected. Nothing changed on the subscription." Trying Approved afterwards: "This request is already rejected." Ref Test's Billing no longer shows the request line.
- **Approve** (do it only on a company you can lose, then undo with Claude): "Cancel X's subscription? It ends at the end of the period they have paid for. No refund, and they keep access until then." Billing then shows "Access ends …" and the company gets the "Your cancellation is confirmed" email.
- [ ] Checked

### 12. The leave offer accepted

- **Why by hand:** money (M6), a flow. Already accepted on Fix Check (2 Dec), once per company.
- **Do:** sign in to Hamza Fix Check, open Billing → Breakdown, and Cancel → price too high.
- **You should see:** the offer is not offered again (used once). Next bill on Jan 1: $219.87 (349 − 30% − 10%).
- **How to be sure:** the bill after that one is $244.30 again (proved on a Stripe test clock: $129 → $116.10 → $129).
- [ ] Checked

### 13. Receipts

- **Why by hand:** a screen.
- **Do:** Ref Test Billing → **View receipt** on the $68.26 bill. Then Fix Check → View receipt on the $244.30 bill.
- **You should see:** Ref Test: "Plan change, rest of the period $68.26", Card on file Visa •••• 4242, PAID. Fix Check: header "Partly refunded · $244.30", lines $349.00, Discounts −$104.70, Total $244.30, Refunded −$50.00, stamp "PARTLY REFUNDED"; the Billing list says "Partly refunded".
- [ ] Checked

### 14. A brand-new company signs up

- **Why by hand:** a third party's page (Stripe), a flow.
- **Do:** `ray2.drive-247.com` → **Start free trial**, a new email `+N`, go to the card step, pay with the test card.
- **You should see:** "Due today $0", "Your first payment is on [today + 14 days]", "We'll email you 3 days before your trial ends". After paying, the onboarding call step; the portal sidebar says "Free trial · 14 days left".
- **Known (for Ghulam):** if the card step was opened days before the card is entered, the trial counts from when it opened.
- [ ] Checked

### 15. A cancelled company comes back

- **Why by hand:** a flow; Stripe's page.
- **Do:** sign in to a company whose subscription has ended (ask Claude for one). Read the window. Subscribe with the test card.
- **You should see:** "Your subscription has ended. Resubscribe below…" with the plans. After paying, the portal opens and Billing shows the plan price with no old discount (e.g. $129.00, not $90.30).
- **Known (for Ghulam):** it is offered a new 14-day free trial.
- [ ] Checked

### 16. A plan made for one company

- **Why by hand:** super admin to portal, a flow.
- **Do:** super admin → the company → Subscription → add a plan (e.g. $99/month). Sign in as that company (ended subscription) and look at the window.
- **You should see:** its own plan next to the site plan; subscribing charges $99.00 today and Billing shows $99.00 / month.
- [ ] Checked

### 17. A sales payment link

- **Why by hand:** a third party's page, a flow.
- **Do:** super admin → a company with no live subscription → send a payment link. Open it (on staging, change `drive-247.com` in the link to `ray2.drive-247.com`; see the note for Ghulam). Pay.
- **You should see:** "Activate [company] … Your card is saved today and nothing is charged yet." A company that already has a subscription is refused: "already has an active subscription".
- [ ] Checked

### 18. The referral link and its prices

- **Why by hand:** website, a screen.
- **Do:** Ref Test Billing → share → copy the link (`ray2.drive-247.com/r/HAMZAREFTE-4818`). Open it in a private window. Then try `ray2.drive-247.com/r/NOTREAL-0000`.
- **You should see:** "Hamza Ref Test invited you: 20% off for your first 3 months." Starter $103.20, Growth $183.20, Scale $279.20 (each with the full price crossed out). The made-up code shows the normal prices and no banner.
- **How to be sure:** 129 × 0.8 = 103.20; 229 × 0.8 = 183.20; 349 × 0.8 = 279.20.
- [ ] Checked

### 19. The referral reward level

- **Why by hand:** a screen.
- **Do:** Ref Test Billing, the lower half.
- **You should see:** Level 1 of 3 "10% off every bill", "1 operator subscribed with your code so far", #1 Hamza Fix Check · Subscribed.
- **Note:** the referral job does not run on staging by itself; a new referral only shows on the bill after Claude runs it by hand.
- [ ] Checked

### 20. An add-on: price, subscribe, remove

- **Why by hand:** Ghulam D8/D10, a flow.
- **Do:** Ref Test → Integrations → **Twilio Messages** → Next → Next → Connect Twilio. Read the top. **Subscribe** → **Subscribe for $20.00/month**. Then **Remove Twilio Messages** → **Yes, remove**. Open Billing → Breakdown.
- **You should see:** "Premium · $20.00/month. First month free…" above Twilio's own steps, which still work. Confirm step: "Nothing is charged today… your next bill on Dec 30 shows $20.00 and a $20.00 credit." After remove: "Removed. You keep Twilio Messages until Dec 30, 2026; nothing more is charged and nothing is refunded." The Breakdown has no Twilio line.
- **Note:** Ref Test has already had its free month, so the confirm step now shows no free month (that is the S9 fix).
- [ ] Checked

### 21. The three premium add-ons

- **Why by hand:** a screen.
- **Do:** Integrations → Turo Sync, Inshur, CheckMyDriver. Super admin → Integrations.
- **You should see:** each shows $20.00/month and "coming soon" (cannot be bought yet). Super admin lists $20.00/month for each.
- [ ] Checked

### 22. Credits are gone

- **Why by hand:** Ghulam D3/D7, screens.
- **Do:** look at the top bar, the dashboard, `/credits`, and send an agreement.
- **You should see:** no credit balance anywhere, no "buy credits", `/credits` goes to Billing, and the agreement sends without asking for credits.
- [ ] Checked

### 23. Phone

- **Why by hand:** only a person sees it.
- **Do:** on an iPhone and an Android phone: Billing, Upgrade, Pause, Cancel, the referral section.
- **You should see:** nothing cut off, no sideways scroll, the referral row shows the company name, the windows fit the screen.
- [ ] Checked

### 24. The billing emails, as received

- **Why by hand:** what a person reads; the evals check they were sent.
- **Do:** ask Claude to repeat the card-failed run on a test clock to your `+N` address (it was done on 1 Dec to `+22`); read the cancellation-confirmed email (`+37`, 1 Dec).
- **You should see:** card failed: "didn't go through" (1st, 2nd), "Reminder… still unpaid" (3rd, 4th), "Action needed… access stops [date]" (last), each with Pay now and Update card. Access stopped: "Your Drive247 access has stopped: $129.00 is unpaid". Cancellation confirmed: "Your Drive247 subscription ends [date]".
- [ ] Checked

### 25. A company that does not pay is blocked from paid features

- **Why by hand:** Ghulam D14; the server refusal is proved by eval, this is how it looks.
- **Do:** ask Claude for a company past its grace window, sign in, try to resend a verification link or text a lead.
- **You should see:** the gate window "Your subscription has expired, and your access has been canceled. Please pay your pending invoice here." and the action refused. Renters' own messages and the booking site still work.
- [ ] Checked

### 26. The money table on a calculator

- **Why by hand:** spec 02 and 04 money.
- **Do:** redo these rows and write down three numbers each: yours, the screen's, Stripe's bill.
- **Rows:** Growth $229 with BF30 and 10% reward = $144.27 (item 1). Scale with the same = $219.87 (item 2). Starter with the same = $81.27 (item 3). Leave offer on $144.27 = $129.84 (item 9). Referral 20% off on each plan (item 18).
- [ ] Checked

### 31. Staff book a long pause (Ghulam, 4 Dec)

- **Why by hand:** Ghulam's answer: staff can pause an account for up to 6 months; a screen and a flow.
- **Do:** super admin → Customer Management → Pausing Accounts → "Book a pause for a company". Pick Hamza QA Three Cars, a first day at least a few days away, 4 months. Book pause. Then press **Cancel** on it in the Pauses list.
- **You should see:** months 1 to 6 to choose from; the pause appears in the list as booked; Cancel removes it. A 7-month pause cannot be chosen, and a second pause for the same company is refused: "This company already has a pause booked".
- **How to be sure:** sign in to the company; its own Billing still offers only 1 or 2 months.
- [ ] Checked

### 32. No subscription link button for a subscribed company (Ghulam, 4 Dec)

- **Why by hand:** a screen.
- **Do:** super admin → Hamza QA Three Cars (subscribed), then Hamza Ray Two (cancelled). Look at the Subscription section.
- **You should see:** no "Generate subscription link" button on Hamza QA Three Cars; the button is still there on Hamza Ray Two.
- [ ] Checked

### 33. Credits are gone from the super admin and the menu (Ghulam, 4 Dec)

- **Why by hand:** screens; adds to item 22.
- **Do:** super admin → any company page; super admin → Settings → push notifications; the portal sidebar of any company.
- **You should see:** no Credits tile or Credits window on the company page, no credit wallet notifications, no Credits item in the portal menu. A failed agreement says "This agreement wasn't sent. Please send it again." with no link to Credits.
- [ ] Checked

### 34. Code end dates are midnight US Eastern (Ghulam, 4 Dec)

- **Why by hand:** a timezone; what the screen shows.
- **Do:** super admin → Promo Codes → New campaign code. Code `QAET` plus today's date, Expires on 15 Jan 2027. Create. Read the list, then delete the code.
- **You should see:** "Expires Jan 15, 2027 (ET)". Edit it: the date field still says 15 Jan 2027.
- **How to be sure:** the stored end is 23:59:59 New York time on 15 Jan, which is 04:59:59 on 16 Jan in UTC (03:59:59 in summer, because of daylight saving).
- [ ] Checked

### 35. Team email list (Ghulam, 4 Dec)

- **Why by hand:** a setting.
- **Do:** super admin → Settings, the team email list.
- **You should see:** bryan@drive-247.com, neemacortek@gmail.com, ilyasghulam35@gmail.com. Do not send a test alert: these are real people.
- [ ] Checked

### 36. Scheduled jobs run on staging (Ghulam, 4 Dec)

- **Why by hand:** not covered by an eval; it depends on time.
- **Do:** ask Claude to read the job answers of the last 10 minutes on staging.
- **You should see:** most jobs answer 200. Still open, for Ghulam: 3 jobs refused because they use their own secrets (`x-platform-secret`, `x-sweep-secret`) or none (lockbox), and about 12 calls that fail inside the function (503). These were not run by hand because they message renters.
- [ ] Checked

### 37. Referral checks with the New Year campaign paused (Ghulam, 4 Dec)

- **Why by hand:** a shared setting was changed and put back.
- **Do:** read `feat-002 … evals/RESULTS.md`, statements 05.2 and 05.4; then super admin → Promo Codes → Campaigns.
- **You should see:** 05.2 and 05.4 proved (run 4 Dec with the campaign paused for 15 seconds); the New Year campaign is Scheduled again. Invoice table row security stays off, as Ghulam said.
- [ ] Checked

## Part 2 · Staging look

### 27. Billing loads on staging

- **Do:** after the relay reaches staging, open Billing on a staging company.
- **You should see:** the same page as item 1, with real numbers.
- [ ] Checked

### 28. Super admin requests page

- **Do:** `admin.staging.drive-247.com/admin/requests`.
- **You should see:** the header "Tenant requests to switch integration modes or cancel a subscription".
- [ ] Checked

## Part 3 · Production check (northwind, live)

### 29. Northwind Billing

- **Do:** sign in to northwind on production, open Billing and Breakdown.
- **You should see:** its real plan and next bill, matching Stripe live.
- [ ] Checked

### 30. One real add-on, removed the same day

- **Do:** subscribe northwind to an add-on with a first month free, then remove it.
- **You should see:** nothing charged; "Removed. You keep … until …".
- [ ] Checked · [ ] Removed the same day

## For the relay (Ghulam)

- Migration `20261201130000_scheduled_plan_change.sql`.
- `integration_catalog_v2`: $20/month on `turo_sync`, `inshur`, `checkmydriver`.
- Functions, one at a time, each checked: `change-subscription-plan-v2`, `approve-cancellation-request`, `subscription-webhook`, `integration-billing`, `reconcile-subscriptions`, `tenant-referrals`, `accept-retention-offer`, `send-lead-message`, `cmd-resend-link`, `ai-draft-message`, `ai-extract-from-conversation`, `ai-rank-matches`, `ai-suggest-next-action`, `cmd-create-verification`, `create-credit-checkout`, `agreements-v2`, `create-boldsign-document`, `signup-provision`, `create-sales-onboarding`, `stripe-oauth-callback`.
- Production must have a team email list in super admin (`admin_settings.notification_emails`), or the cancellation reminder and the chargeback alert reach nobody.
- 4 Dec, Ghulam's follow-ups (commit `430c1d79`): new function `admin-subscription-pause`; `subscription-pause` and `subscription-pause-run` redeployed; staging cron jobs switched to the new secret key (production keeps its own; check its jobs use its current key).
- Haris's feat-010 sends the trial-ending emails; ours was removed so a company gets one set.
