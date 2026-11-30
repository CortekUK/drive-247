# QA report · feat-003 · Driver verification, part 1

**Checked by:** Haris · **Status:** 6 of 28 checked · **Evals:** see `evals/RESULTS.md` · **Screenshots:** `qa-evidence/` (Haris, Nov 29, laptop, Didit test mode)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | Portal https://northwind.portal.ray1.drive-247.com · Booking https://northwind.ray1.drive-247.com | 6 of 24 |
| 2. Staging look | https://northwind.portal.staging.drive-247.com | 0 of 2 |
| 3. Production check | northwind, live | 0 of 2 |

Logins: the staging Northwind head admin in `.staging-credentials.local` (`STAGING_LOGIN_EMAIL` / `STAGING_LOGIN_PASSWORD`).
Didit is in **sandbox** on staging: a real licence and a real selfie go through Didit's sandbox page, are read
for real, and cost nothing. Stripe is in **test mode**: card `4242 4242 4242 4242`.

## Part 1 · Full check

### 1. Add a customer, with nothing about the licence

- **Why by hand:** PRD story 1; spec 02.1, 02.2, 02.7 (screens).
- **Do:** 1. Customers → Add customer. 2. Walk every screen. 3. Save a customer called "QA Marcus Hill" with your
  own email.
- **You should see:** the screens Who's renting (full name only), How do I reach them, A couple more things,
  Who do I call, And how do I reach them. No date of birth, no licence number, no ID number, no "Verify their ID"
  screen. After saving: a note "QA Marcus Hill is in. Not verified yet." and the dialog closes. The row says
  **Not verified** with a **Verify** button.
- **How to be sure:** also save one customer with no email and no phone: it saves.
- [ ] Checked

### 2. Licence details typed by hand

- **Why by hand:** PRD story 2; spec 02.8, 02.9, 02.11, 02.13, 02.14.
- **Do:** 1. Open QA Marcus Hill → Licence & driving. 2. Type a licence number, state TX and an expiry date.
  3. Open Identity, type a date of birth. 4. Settings → Audit log, find the entry. 5. Log in as a viewer (or ask
  Ghulam for one) and open the same customer.
- **You should see:** the Driving licence heading reads "Driving licence · Typed, not verified" and the expiry
  field says "Typed, not verified". The status is still Not verified. The audit log has "customer_details_typed"
  with the fields. The viewer sees the fields greyed and cannot type.
- [ ] Checked

### 3. The Verify dialog, screen 1

- **Why by hand:** PRD story 3; spec 04.2 to 04.7, 04.13 to 04.16.
- **Do:** Press **Verify** on QA Marcus Hill.
- **You should see:** a table: Standard check · Free (ticked, cannot untick); Licence active with the state ·
  Premium, "$3.49 + state fee"; Driving record and Criminal record greyed "Not available yet"; Licence watch and
  Rideshare driver proof greyed "Coming soon". Under it: "Premium checks are added to your next subscription bill.
  You are only charged for a check the customer finishes." Above Next: "For QA: Free". Tick licence status: it
  reads "For QA: from $3.49". The dialog fits a laptop without scrolling inside it.
- **How to be sure:** close and press Verify on a different customer: licence status is ticked already
  (last time's ticks belong to the company).
- [x] Checked. Haris, Nov 29: the table, prices, greyed rows, the bill note and "For Haris: Free" are as above (`qa-evidence/2026-11-29-02.png`). Last time's ticks on a second customer not tried yet.

### 4. Sending: email, code, copy

- **Why by hand:** PRD story 4; spec 05.2, 05.3, 05.18 (an email really received). Texts are off for Northwind
  on staging, so "Text the link" is not offered there (spec 05.5, proved by eval).
- **Do:** 1. Screen 2 → Email the link to your own inbox. 2. Read the email. 3. Start a new check on another
  customer with "show a code"; then one with "Copy the link".
- **You should see:** an email from "Northwind Rentals" with their logo, "Verify my licence", and the link ending
  `/id/…` on **northwind.ray1.drive-247.com** (not drive-247.com). Changing the address on screen 2 offers "Save
  this email on the customer", ticked. The code shows a QR; Copy puts the link on the clipboard.
- [x] Checked. Haris, Nov 29: screen 2 offers email, code and copy (`qa-evidence/2026-11-29-03.png`); screen 3 shows "Link emailed to …" (`qa-evidence/2026-11-29-04.png`); the email came from "Northwind Rentals <northwind@drive-247.com>" with "Verify my licence" (`qa-evidence/2026-11-29-05.png`) and opened on northwind.ray1.drive-247.com/id/… (`qa-evidence/2026-11-29-06.png`). The email header shows the Drive247 logo: Northwind has no logo of its own on staging.

### 5. The renter's whole check on a real iPhone, with a real licence (needs Didit's live key)

- **Why by hand:** PRD story 6; spec 06.1, 06.8 to 06.10, 06.14, 06.15, 06.18, 06.19; and the parts of spec 07
  that only a real licence can prove: 07.19, 07.21, 07.25, 07.27, 07.28.
- **Do:** 1. Open the emailed link on an iPhone. 2. Read the page out loud. 3. Agree and start. 4. Photograph
  the front and back of your licence and take the selfie in Didit's page. 5. Come back to the portal.
- **You should see:** our page first: Northwind's name and logo, "Hi Marcus, I need to check your licence",
  what will be checked, the consent words, "Agree and start". Then Didit's page. Then "Thank you, you are done".
  In the portal the row turns **Verified**; the customer's page shows ten result lines; Licence & driving now reads
  "Driving licence · Verified" with the number, state and expiry read from your licence; Show photos shows the
  front, back and selfie.
- **How to be sure:** the photos open from a link that stops working after 10 minutes.
- So far (Haris, Nov 29, laptop, test mode): our page "Hi Haris, I need to check your licence" with the consent words (`qa-evidence/2026-11-29-07.png`), then Didit (`qa-evidence/2026-11-29-08.png`, `qa-evidence/2026-11-29-10.png`), then back to our page (`qa-evidence/2026-11-29-11.png`). Didit's test mode does not read the photos, so the "Verified" half of this item needs the live key and a US licence.
- [ ] Checked

### 6. The same on a real Android phone, and at 360 pixels wide, light and dark

- **Why by hand:** spec 06.18; brief 17.4.
- **Do:** repeat item 5 on an Android phone; switch the phone to dark mode for half of it.
- **You should see:** every screen fits without sideways scrolling, readable in light and dark.
- [ ] Checked

### 7. A link opened on a laptop

- **Why by hand:** spec 06.17.
- **Do:** open a fresh check link in Chrome on a laptop.
- **You should see:** "Open this on your phone" with a QR code, and "Continue here anyway".
- [x] Checked. Haris, Nov 29: "Open this on your phone", the QR code and "Continue here anyway" (`qa-evidence/2026-11-29-06.png`).

### 8. Stopping half way and coming back

- **Why by hand:** PRD story 8; spec 06.16 on a phone.
- **Do:** start a check on the phone, agree, then close the browser in Didit's page. Open the same link again.
- **You should see:** no second consent; "Carry on" takes you back into the same Didit check.
- [ ] Checked

### 9. Ended, replaced and cancelled links

- **Why by hand:** PRD stories 9 and 10 (the screens).
- **Do:** 1. Start a check, then start another for the same customer; open the first link. 2. Cancel a check in
  the dialog; open its link.
- **You should see:** "This link was replaced. Please use the newest link…" and "This link has ended. Ask
  Northwind Rentals for a new one."
- [ ] Checked

### 10. Watching progress

- **Why by hand:** PRD story 5; spec 05, screen 3.
- **Do:** with the dialog open on screen 3, do the renter's steps on the phone.
- **You should see:** the moments fill in with times: Check made, Link emailed to …, Link opened, Agreed to the
  check, Check started, Standard check finished. Close the dialog: the row says In progress; press Remind: it
  opens on screen 3.
- [x] Checked. Haris, Nov 29: Check made, Link copied, Link opened, Agreed to the check, Check started, Standard check finished, each with its time (`qa-evidence/2026-11-29-12.png`).

### 11. A failed check, in plain words

- **Why by hand:** PRD story 12; spec 07 lines on a real document.
- **Do:** make a customer whose name is different from the licence you will use ("QA Someone Else"); verify with
  your licence.
- **You should see:** **Failed**; the Name matches line says "On file: QA Someone Else. On the licence: …"; the
  customer's details are not overwritten.
- [x] Checked. Haris, Nov 29, in Didit's test mode: **Failed**, "Name matches: On file: Haris Zahid. On the licence: Gustavo Matsumoto" and "Right type of licence: This is a passport, not a driving licence" (`qa-evidence/2026-11-29-12.png`); the renter's page said "I could not verify you" (`qa-evidence/2026-11-29-11.png`). The customer's typed details were not overwritten (checked in the database). Test mode always returns that sample person (Gustavo Matsumoto, Brazilian passport), so a real licence still needs Didit's live key.

### 12. Needs a look

- **Why by hand:** PRD story 13.
- **Do:** verify with a blurred or partly covered licence photo.
- **You should see:** **Needs a look** with the line that could not be read, never Verified.
- [ ] Checked

### 13. Premium licence status (waiting on RentID: Ghulam will take this up later)

- **Why by hand:** PRD stories 14 to 16; specs 08 and 09 end to end.
- **Do:** once RentID's test key is on staging: verify a customer with Licence active with the state ticked.
- **You should see:** after Verified, a line "Licence active: valid" (or the state's answer). A bad answer keeps
  the customer Verified with a red warning on the row and the page. A state RentID does not cover says "Not
  available in this state yet" and charges nothing.
- **Waiting on RentID.** In RentID's sandbox the licence check and the driving record stay "pending" and never finish, even RentID's own documented example (John Doe, D1234567, CA). Asked about; Ghulam will take it up. The same pipeline is proved end to end with RentID's criminal check, which the sandbox does finish: charge 349 cents, Stripe test invoice item, bill line "Criminal record × 1".
- [ ] Checked

### 14. The money, by calculator (specs 09 and 10)

- **Why by hand:** money math; spec 09 rows 2, 3, 5, 6, 11, 12; spec 10.13, 10.15, 10.16.
- **Do:** for rows 2, 5, 6 and 12 of the table in spec 09, work the total on a calculator (RentID 2.99 + state
  fee + 0.50 per check). After item 13 has run real checks: open Billing.
- **You should see:** your calculator, the Billing tab's next bill (one row per check: "Licence active with the
  state × N · $…", then "Standard check, N checks · Free") and "This month's checks" all agree to the cent.
  Write the three numbers down for each row.
- [ ] Checked

### 15. The Stripe test invoice after the test clock moves

- **Why by hand:** spec 10.3, 10.4, 10.11 (Stripe's own dashboard).
- **Do:** in Stripe's test dashboard (UAE test account), open customer `cus_ViBwAjGjmUajqo`, read a pending
  invoice item, then advance test clock `clock_1UglY8Qxk7lWkIyiJRhKv7wc` past 28 Dec 2026.
- **You should see:** each item described "Licence active with the state · <customer> · <day>", metadata
  `d247_kind: verification_check`; after the clock moves, one invoice with the $99 plan and one line per check.
- [ ] Checked

### 16. Creating and extending a rental for an unverified customer

- **Why by hand:** PRD story 18; spec 11.1 to 11.3, 11.5, 11.7, 11.8, 11.10.
- **Do:** 1. New rental for a Not verified customer. 2. Then for a Verified customer whose licence (typed expiry)
  ends before the return date. 3. Extend a rental past that expiry.
- **You should see:** "<name> is not verified (Not verified)" with a Verify button; "The licence on file runs
  out on …, before this rental ends on …"; the same on the extension. The existing manual-verify and waiver
  controls still decide whether the rental can go ahead.
- [ ] Checked

### 17. Viewer, ops, and no subscription

- **Why by hand:** PRD stories 19 to 21; spec 03.3 to 03.7, 03.9, 03.10.
- **Do:** log in as a viewer, then as ops (ask Ghulam for the logins, or use temporary ones); then, as head
  admin, look at the dialog while Northwind's test subscription is cancelled in Stripe.
- **You should see:** viewer: the status, no Verify button. Ops: Verify works, premium rows say "Ask an admin to
  add premium checks". No subscription: premium rows say "Subscribe to use premium checks".
- [ ] Checked

### 18. Everything that existed before still works

- **Why by hand:** brief 12.2 and 17.4; spec 12.9 to 12.12 on real screens.
- **Do:** 1. Book a car on the booking site and do its ID step. 2. Accept a customer invite registration.
  3. Add a secondary driver on a pending rental and verify them.
- **You should see:** each works exactly as before (the old `/verify/<token>` page).
- [ ] Checked

### 19. What the evals do not prove

- **Why by hand:** honest gaps.
  - Didit's 429 retry (07.4) cannot be forced in the sandbox; it is read in the code.
  - Every RentID statement that needs an answer from RentID (08.1, 08.5 live, 08.7 to 08.10, 08.12, 08.14,
    08.16, 08.18, 08.20; 09.7, 09.10) waits for RentID's test key; RentID's sandbox cannot force a suspended
    licence (provider-answers.md, A8).
  - Texts were not sent: Northwind has texts off on staging.
- **Do:** read this list; when RentID's key arrives, run `npm run eval -- feat-003` again.
- [ ] Checked

### 20. Drop-off before and after (brief 16.8)

- **Why by hand:** the number this module is meant to move.
- **Do:** on staging, count checks started and checks finished over the QA week; compare with today's
  production figure (189 of 537 never finished in 90 days).
- [ ] Checked

### 20b. A renter verifies on the booking site, after paying

- **Why by hand:** PRD story 22; spec 06.24 (the round trip on a phone).
- **Do:** 1. On your phone, book a car on https://northwind.ray1.drive-247.com and pay with `4242 4242 4242 4242`.
  2. On "Your payment has gone through", step 1 says **Check my licence**: press it. 3. Do the check (consent, Didit,
  your own licence and selfie). 4. Press **Back to your booking**.
- **You should see:** back on the documents page, step 1 shows as done (or "Check my licence again" if it failed);
  step 2 (insurance) works as before and the button only sends the insurance. In the portal the customer shows the
  result, and the customer's page says "Started by the renter on the booking site".
- [ ] Checked

### 20c. The licence details kept on the customer (needs Didit's live key)

- **Why by hand:** PRD story 23; spec 13.1, 13.2, 13.10 (a real licence; Didit's test mode always returns a passport, which fails and saves nothing).
- **Do:** verify a customer with your own US licence, then open the customer's Licence & driving.
- **You should see:** "Name on licence", "Issued" and "Expires" as printed on the licence, and the licence number.
- [x] Checked. Haris, 1 Dec 2026, on ray1 with Didit live and his own licence: the check came back **Verified**, and the customer kept the name as printed on the licence, the issue date and the expiry date, all matching the licence (checked in the database). The test customer, its photos and the Didit check were deleted afterwards.

### 20d. Verified once: no second check

- **Why by hand:** PRD story 24; spec 13.4, 13.8, 13.9.
- **Do:** 1. On the portal, New rental for a Verified customer whose licence is in date. 2. On the booking site, book and pay as that customer. 3. New rental for a customer who is not verified; press Verify in the identity card and finish the check on the phone.
- **You should see:** 1. "Verified. The licence is valid until …" and the rental can be created. 2. Step 1 shows **Verified**, "Your licence is already verified…", and only insurance is left. 3. The reason and Verify; the rental cannot be created; within about 10 seconds of finishing, the card turns Verified by itself.
- [ ] Checked

### 20e. An expired licence asks again

- **Why by hand:** PRD story 25; spec 13.5.
- **Do:** set a Verified customer's licence expiry to a past date (Licence & driving), then try both flows of 20d.
- **You should see:** portal: "The licence on file expired on …" and Verify; booking site: "Licence expired", "The licence I have on file for you has expired…", "Check my licence again".
- [ ] Checked

## Part 2 · Staging look (during the relay)

### 21. It is there

- **Do:** on https://northwind.portal.staging.drive-247.com press Verify on a customer.
- **You should see:** the three-screen dialog.
- [ ] Checked

### 22. The renter's page loads

- **Do:** copy the link and open it on a phone.
- **You should see:** Northwind's page with the consent.
- [ ] Checked

## Part 3 · Production check (straight after the relay)

Production needs Didit's **live** key and workflow, and RentID's live key, set during the relay (brief 9.6).

### 23. One real check on northwind

- **Do:** verify one test customer of your own on northwind, live, with your own licence.
- **You should see:** Verified, with the details read; the link is on northwind's live booking site.
- [ ] Checked

### 24. One premium check charged and removed

- **Do:** with licence status ticked on item 23, confirm the $3.49 (plus any state fee) appears on Northwind's next
  bill; then remove the item in Stripe the same day.
- **You should see:** the line on the bill, then gone. Two ticks: seen, and removed.
- [ ] Checked
- [ ] Removed

## Found while building (for Ghulam)

| # | Finding | What was done |
|---|---|---|
| 1 | The `customers` table's row rules ("Allow all operations for all users") let any signed-in user change any customer, of any company. Spec 02.11 cannot be enforced by the database. | Not changed in this feature. Needs its own task. |
| 2 | Brief 16.1: today's flow links from staging point at live. | The new module builds links from the portal's own address (`northwind.portal.ray1…` → `northwind.ray1…`). The old flow is unchanged. |
| 3 | Brief 16.3: the old flow's rate limit lets a request through when its count fails. | The new module refuses instead (spec 05.9). Old flow unchanged. |
| 4 | Brief 16.4 and 16.5: today's photos are in the public `customer-documents` bucket. | New photos go to the private `verification-documents` bucket with 10-minute links. Moving the old files is a separate task: list them by `ai-verification/` prefix, copy into the private bucket, update `identity_verifications` URLs, then delete. |
| 5 | Brief 16.7: per-use metering never reaches a bill. | Not used: premium checks are Stripe invoice items, proved on the staging test subscription. |
| 6 | Staging's shared platform secret is empty, so staging's other scheduled jobs send no secret. | The sweep has its own secret. The shared one was left alone on purpose (filling it would wake jobs that email people). |
| 7 | Northwind has the same id in production and staging, and both use the UAE test Stripe account. | The staging test subscription carries no `tenant_id` in Stripe, so production's webhook ignores it; production checked: untouched. |
| 8 | Hand test (Nov 29): the old verification box ("Not started", "Send a verification link") still showed under the new one. | Fixed: with the new verification on, the old box only shows when the customer has an old result, under "Earlier check", and its button is gone. |
| 9 | Hand test (Nov 29): "At a glance" said "Identity verified: Never run" after a check had failed. | Fixed: it now follows the new check (Verified, Needs a look, The check failed, Waiting on the customer, The link ended). |
| 10 | Didit's own last screen says "You are verified" when Didit approves, a second before our page applies our rules (name, licence type) and may say "I could not verify you" (`qa-evidence/2026-11-29-10.png`, `-11.png`). | For Ghulam: Didit's finish screen can be turned off in the workflow's settings so the renter only sees our answer. Not changed. |
| 11 | Didit's workflow accepts a passport or national ID card as well as a driving licence. | Our "Right type of licence" line fails anything that is not a driving licence, so nothing slips through. For Ghulam: the workflow can be limited to driving licences so the renter is told up front. |
