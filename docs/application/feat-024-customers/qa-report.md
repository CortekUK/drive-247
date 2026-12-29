# QA report · feat-024 · Customers

**Checked by:** Hamza · **Status:** 5 of 67 ticked · **Evals:** 28/35 on staging, 11 Dec 2026 (see below)

Every item below was run between 7 and 12 Dec 2026, by Hamza with Claude driving the browser.
"Seen" says what happened. **A box is ticked only when Hamza confirms it in his own words.**

| Part | Where | Ticked |
|---|---|---|
| 1. Full check | ray2 (`northwind.portal.ray2.drive-247.com`, `northwind.ray2.drive-247.com`) and, after the migrations, staging | 5 of 65 |
| 2. Staging look | `northwind.portal.staging.drive-247.com`, `northwind.staging.drive-247.com` | 0 of 2 |
| 3. Production check | northwind, live | not started (after the relay) |

**About the evals.** `evals/RESULTS.md` in this pull request is the run from before the
migrations (17/35). After the migrations and the nine edge functions went onto staging on
11 Dec, the run gave **28/35**. It was not committed because it needed a temporary staging login
(the password in `.staging-credentials.local` no longer works). The seven that fail:

- 01.1–01.4, 01.6 and 02.9: S1, left for later (see `left-for-later.md`).
- 04.8: a hold closed by hand is marked "Reversed", which the eval does not count as closed.

Not fixed in this pull request, and why: `left-for-later.md`.

## Part 1 · Full check

### Staff customer page

#### C1. A name of only spaces is refused
- **Do:** Customers → Add customer, type three spaces as the name, Save.
- **You should see:** the name is refused; nothing is saved.
- **Seen:** refused, on ray2. On staging the database also refuses a digits-only name.
- [ ] Checked

#### C2. A phone number of "12" is refused
- **Do:** Add customer (and the customer page), phone "12", Save.
- **You should see:** refused for being too short.
- **Seen:** refused, on ray2.
- [ ] Checked

#### C3. A birth date in year 2, or in the future, is refused
- **Do:** customer page → Contact → Edit, birth date 0002-01-01, then tomorrow. Also import a CSV row born in 2030.
- **You should see:** each refused.
- **Seen:** refused on ray2. On staging the database refuses both too (rolled-back test).
- [ ] Checked

#### C4. Invite and Verify links open the site they were made on
- **Do:** on staging, customer page → the status beside the name → Verify, free standard check only → Email the link. Open the email.
- **You should see:** the link goes to `northwind.staging.drive-247.com` and opens the ID check.
- **Seen:** 12 Dec, Verify email to …+renter25: link `northwind.staging.drive-247.com/id/…`, opened "Open this on your phone" with a QR code. The invite link half passed eval 06.1.
- [ ] Checked

#### C5. Fast typing keeps every character
- **Do:** type "QA-LICENCE-123" fast into a licence field.
- **You should see:** all of it kept.
- **Seen:** kept, on ray2.
- [ ] Checked

#### C6
- **Seen:** fixed and checked on ray2 (see `report/index.html`).
- [ ] Checked

#### C7. A refund is called a refund
- **Do:** open a customer with a $218.57 refund → Money.
- **You should see:** "$218.57 refunded", not "$219 written off".
- **Seen:** correct, on ray2.
- [ ] Checked

#### C8. One balance, everywhere
- **Do:** the same customer on Money, the export and the list.
- **You should see:** the same figure in all three.
- **Seen:** same figure, on ray2.
- [ ] Checked
- **Corrected 26 Dec:** this was ticked by mistake on 23 Dec. The words were about "The logo while it loads", which has the same number.

#### C9. "Driver's License" saves as a document type
- **Do:** customer page → Files → Add a file, type Driver's License.
- **You should see:** saved.
- **Seen:** saves on staging after the migration (eval 02.7).
- [ ] Checked

#### C10. A renamed .exe is not stored as a PDF
- **Do:** upload an .exe renamed to .pdf.
- **You should see:** refused.
- **Seen:** refused, on ray2.
- [ ] Checked

#### C11. Activity names a rental correctly
- **Seen:** correct, on ray2.
- [ ] Checked

#### C12. Blocking with nothing to block-list says so
- **Do:** block a customer with no licence or ID number.
- **You should see:** no "identifiers added to the blocklist".
- **Seen:** correct, on ray2.
- [ ] Checked

#### C13. Imported customers export a 0 balance
- **Seen:** 0, on ray2.
- [ ] Checked

### Renter's account (booking site → portal)

#### R1. A name with digits is refused at sign-up
- **Seen:** refused, on ray2.
- [ ] Checked

#### R2
- **Seen:** fixed and checked on ray2 (see `report/index.html`).
- [ ] Checked

#### R3. The reset email and page give the same code lifetime
- **Seen:** both say the same, on ray2.
- [ ] Checked

#### R4. Changing the email warns the old address
- **Do:** renter portal → Settings → change the email.
- **You should see:** an email to the **old** address, "The email on your Northwind account is being changed", with no link or code.
- **Seen:** 12 Dec on staging: arrived at …+renter24, says "If this wasn't you, contact Northwind right away.", no link or code.
- [ ] Checked

#### R6. The agreement shows the rental reference and the signing date
- **Do:** sign an agreement from the renter portal, then download it.
- **You should see:** the reference (for example R-7aca24) on the document, and the date printed on the "Date:" line under the signature.
- **Seen:** 12 Dec on staging: title and document say R-7aca24; signed copy shows 12/11/2026 on the Date line.
- [ ] Checked

#### R7. Sign now works from the renter portal
- **Do:** Agreements → Sign now.
- **You should see:** BoldSign opens and the signing finishes.
- **Seen:** 12 Dec on staging, signed end to end. The status then stays "Pending": that is S7, left for later.
- [ ] Checked

#### R10. Typing in the birth-year list doesn't error
- **Seen:** no error, on ray2.
- [ ] Checked

#### R11. The Finances chart wording is right
- **Seen:** correct, on ray2.
- [ ] Checked

#### R13
- **Seen:** fixed and checked on ray2 (see `report/index.html`).
- [ ] Checked

#### R14. Insurance not yet started isn't "Expires soon"
- **Seen:** correct, on ray2.
- [ ] Checked

#### R16. A renamed .exe is refused as gig driver proof
- **Seen:** refused, on ray2.
- [ ] Checked

#### R19. On a phone, nothing covers the pickup time
- **Seen:** correct on a phone-sized screen, on ray2.
- [ ] Checked

#### R20. The second-driver card doesn't push Payment down
- **Do:** open a Pending rental and reload; watch the Payment section while the second-driver card loads.
- **You should see:** Payment stays put; a placeholder holds the card's place.
- **Seen:** 12 Dec on ray2, rental R-1e4735: Payment at 749px with the placeholder and with the card. Consent saving with a confirmation was checked earlier on ray2.
- [ ] Checked

#### R15. A failed ID check saves no licence number
- **Do:** as a renter, run the ID check with a real licence and a different person's selfie, typing licence details.
- **You should see:** the check fails, and the customer record has no licence number or birth date from it.
- **Seen:** 12 Dec, tried on staging; **can't be proven there yet**.
  - The renter's Verify page uses Didit, which needs a phone camera and won't take uploaded pictures.
  - The booking-flow check (`process-ai-verification`, where R15 was fixed) was run end to end with a specimen licence marked TEST ONLY and a different selfie. It came back **rejected**, and the customer still has no licence number and no birth date. But the licence reader read nothing: staging's OpenAI key is refused (401), so there was no number that could have leaked.
  - Needs: a working OpenAI key on staging, then this item again.
  - **Found while testing:** the Didit path (`_shared/verification/store.ts`) copies the licence number and birth date when a check ends **needs review**, not only when it passes. Only a failed check is kept out. For a renter, that means details from an unproven check still reach the record. Ask Ghulam whether needs-review should be treated like failed here.
  - **Found while testing:** when the reader fails, the check is rejected but the customer stays "pending".
- [ ] Checked

### Blocking from the list (Ghulam's video, 23 Dec)

On ray2, `northwind.portal.ray2.drive-247.com/customers`. Do each on a phone first, then once on a computer.

#### B1. Block a customer from the list
- **Do:** press **Block** at the end of a test customer's row (on a phone it is in the corner of their card). Type a reason and press Block.
- **You should see:** Block stays grey until a reason is typed. After it, a message says they are blocked, and they leave the list.
- [ ] Checked

#### B2. See who is blocked
- **Do:** press **Blocked** above the table.
- **You should see:** the button says how many are blocked, for example "Blocked (1)". The list shows only blocked customers, each with the reason under the name and an **Unblock** button.
- [x] Checked · Hamza · 23 Dec 2026 · on https://northwind.portal.ray2.drive-247.com/customers
- **They said:** "Looks right"

#### B3. Unblock them
- **Do:** press **Unblock** on the customer from B1, confirm, then pick **All**.
- **You should see:** they leave the Blocked list and are back in All.
- [ ] Checked

#### B4. Blocked IDs
- **Do:** with Blocked picked, press **Blocked IDs**, then **Block an ID**. Add a made-up number with a reason, then remove it.
- **You should see:** the number appears in the list, and is gone after Remove.
- [ ] Checked

#### B5. The Blocked Customers page is gone
- **Do:** look at the icons at the top of Customers, then open `/blocked-customers` by typing it.
- **You should see:** no Blocked icon, and the address opens Customers with Blocked picked.
- [ ] Checked

#### B6. The card beside the graph
- **Do:** press the card.
- **You should see:** the card says **Invite link**, and it opens the window that makes the link.
- [ ] Checked

#### B7. The tour from the Blocked list (found while testing, 24 Dec)
- **Do:** press **Blocked** while nobody is blocked, press **Tour**, and start any topic about a customer.
- **You should see:** the same topics are open as on All. The tour goes back to All when it starts.
- [ ] Checked

#### B8. Import customers from a file (found while testing, 24 Dec)
- **Do:** on a phone, press the import button on Customers and choose `customers-to-import.csv`.
- **You should see:** no question about columns. It says 5 ready to import, and imports all 5. The two buttons at the bottom have a gap between them.
- [ ] Checked

#### B9. Import a file with other column names (Ghulam, 24 Dec; spec 09)
- **Do:** press import and choose `import-1-other-names.csv`. Pick a column for License number, press **Change** on one that matched, then **Continue**. Do it on a phone too.
- **You should see:** Name, Email, Phone and City already matched, each with a tick and an example. License number and Date of birth have a menu. What you pick moves down to Matched. "Fav car" is listed as not imported, and the customers are still ready to import.
- [ ] Checked

#### B10. Import a file with few columns, one like Turo's, and one with no clear name (Ghulam, 24 Dec; spec 09)
- **Do:** choose `import-2-few-columns.csv`, then `import-3-like-turo.csv`, then `import-4-no-clear-name.csv`. In the last one press **Continue** without choosing anything.
- **You should see:** the first imports with the missing details empty. The second adds a guest with several trips once and says how many rows were repeats. The third says to choose the column that has your customers' names, and goes no further until you do.
- **How to be sure:** a real Turo file has not been tried yet. Ask Ghulam for one.
- [ ] Checked

### Security (on staging, after the migrations)

#### S2. A signed agreement can't be downloaded without a login
- **Seen:** refused without a login, on ray2 and staging.
- [ ] Checked

#### S3. One booking can't hold two card payments
- **Seen:** a second open hold is refused on staging (rolled-back test).
- [ ] Checked

#### S4. A viewer can't change a customer
- **Seen:** refused on staging (eval 01.7).
- [ ] Checked

#### S5. A customer with rentals can't be deleted
- **Seen:** refused on staging (rolled-back test).
- [ ] Checked

### Money, by hand

#### M1. What a customer owes, redone on a calculator
- **Do:** take three rows of spec 04's Worked examples, including the pay-as-you-go one and a refund. Work each out; compare with the customer's Money tab and the renter's Finances page.
- **You should see:** your number, the staff screen and the renter's screen agree.
- **Seen:** 12 Dec, row 3 redone from Hector Vasquez's real records on staging:
  - Owed: $45.00 + $3.60 + $2.25 = **$50.85**. The staff Money tab and the renter's Finances page both show $50.85.
  - Received: $644.10 + $455.36 + $203.40 + $203.40 = $1,506.26, less the $218.57 refund = **$1,287.69**. The Money tab shows $1,287.69.
  - The screen figures were read on ray2, which uses this same database.
  - All 8 rows of the table pass in Vitest (18 tests, `04-what-a-customer-owes.test.ts`).
  - The spec's row 3 lists the charges as 2085 + 3000; Hector's real charges are 4500 + 360 + 225. The total (5085) is the same. Row 3's breakdown should be corrected.
- [ ] Checked

#### M2. A walk through the whole feature
- **Do:** add a customer, verify them, book for them, take a payment, refund part, block and unblock. Then as the renter: sign up, sign, pay, add a second driver.
- **Seen:** done in pieces above; not yet as one walk.
- [ ] Checked

### Customer accounts (the plan with Ghulam, 23 Dec)

On ray2: `northwind.portal.ray2.drive-247.com/customers` and `northwind.ray2.drive-247.com`. Use your own address with a number, such as `hamza.shafique12123+c1@gmail.com`. Sign in as the customer in a private window.

#### C1. Add a customer and sign in as them
- **Do:** press **Add Customer** and fill the four steps. Open the email it sends, press **Sign in** and use the temporary password.
- **You should see:** Address is on step 4 and there is no step 5. Contact will not continue without an email. The email says northwind added them. Signing in goes straight into the account, with no code.
- [ ] Checked

#### C2. Change the temporary password
- **Do:** in that account, press **Change password** in the line at the top, choose a new one and type the emailed code. Sign out and in again with it.
- **You should see:** a window opens over the page you are on, without going to Settings, and the code step looks like "Check your email" after signup. Each password box has one eye. The line is on every page until the password is saved, then it is gone. The new password works and the temporary one does not.
- [ ] Checked

#### C3. Register from the invite link
- **Do:** open the invite link in a private window and register. Press **Sign in** on the last screen and use the temporary password from the email. Close the browser window without typing the code, then sign in again. Wait a minute and press **Send a new code**, then type the newest code.
- **You should see:** your dashboard with a "Check your email" window over it, both times. It has six boxes and can't be closed. The email's title starts with the code: "123456 is your one-time account verification code". After the right code the account opens, and it is not asked again.
- [ ] Checked

#### C4. No Guest
- **Do:** look through the Customers list, its filters and its export.
- **You should see:** no Guest or Authenticated anywhere. The buttons above the table are All and Blocked, and the filters offer only Status.
- [ ] Checked

#### C5. Block them and try to sign in
- **Do:** block the customer from C1, read the email, then try to sign in as them. Unblock and try again.
- **You should see:** the email and the sign-in page both say northwind restricted the account and who to write to. Your reason is in neither. After unblocking they can sign in.
- [ ] Checked

#### C6. Send sign-in details to someone already in the list
- **Do:** open a test customer added before today, press **⋯** at the top and then **Send sign-in details**.
- **You should see:** a message with the address it went to, and the same email as C1.
- [ ] Checked

#### C7. Book on the website without an account
- **Do:** book and pay as someone new, with the test card. Type the code from the email.
- **You should see:** you are signed in, with your booking there. A line at the top offers to set a password.
- [ ] Checked

#### C8. The logo while it loads
- **Do:** open the customer portal in a private window, sign in, then refresh. Open an invite link too.
- **You should see:** the Drive247 logo with a purple ring turning round it on each loading screen, never a plain grey line or a small spinner.
- [x] Checked · Hamza · 23 Dec 2026 · on https://northwind.ray2.drive-247.com/portal
- **They said:** "Looks right"

#### C9. One status in the Customers list
- **Do:** open Customers. Read the columns, then press **Not verified** on a row. Do it on a phone too, after swiping the table sideways.
- **You should see:** only Name, Email, Verification and Block. The status is one coloured word (Verified green, Link sent amber, Not verified red) with no button beside it. Pressing it opens the Verify window, not the customer.
- [ ] Checked

#### C10. Import window colours
- **Do:** press import and choose a file, one with a bad row if you have it.
- **You should see:** three plain numbers with no boxes: Ready to import in the portal's own colour, the other two in black or grey. No green, red or yellow.
- [ ] Checked

### The simpler customer page (Ghulam's video, 24 Dec; spec 10)

#### D1. The page is simple
- **Why by hand:** spec 10.1 to 10.3, 10.7, a screen
- **Do:** Customers, open any customer, on a computer and on a phone.
- **You should see:** the normal menu on the left (on a phone, the normal bar at the bottom), the name with one status beside it, a ⋯ button, and three tabs: Details, Rentals, Money. No column on the right.
- [ ] Checked

#### D2. Edit contact and license
- **Why by hand:** spec 10.8, a screen
- **Do:** press Edit on Contact, change the phone, Save. Then Edit again, type 12 as the phone, Save. Then Cancel.
- **You should see:** the new phone on the page. With 12 the window stays open and says why. After Cancel the page still has the good phone. Refresh: it is still there.
- [ ] Checked

#### D3. The status is a button
- **Why by hand:** spec 10.4, a screen
- **Do:** press the status of someone Not verified, then of someone Verified or Failed.
- **You should see:** the first opens the Verify window. The second opens the result with their photos.
- [ ] Checked

#### D4. A line only when something is wrong
- **Why by hand:** spec 10.5 and 10.6
- **Do:** open a customer with nothing wrong, then one who owes money, then a blocked one.
- **You should see:** no line; a yellow line with the amount; a red line with the reason. The amount is the same as in the Money tab.
- [ ] Checked

#### D5. Files and More details
- **Why by hand:** spec 10.9 and 10.10
- **Do:** press Files, add a file and remove it. Press More details, turn Text messages on and off.
- **You should see:** both start closed. The file shows with where it stands, and removing it asks first. Turned on, it says today as the day they agreed.
- [ ] Checked

#### D6. Rentals and Money
- **Why by hand:** spec 10.11 and 10.12
- **Do:** open Rentals, press a row. Go back, open Money. On a phone, swipe each table sideways.
- **You should see:** the row opens that rental. Money shows what they owe first, then every charge and payment, newest first, then fines.
- [ ] Checked

#### D7. The ⋯ menu
- **Why by hand:** spec 10.13 and 10.15
- **Do:** press ⋯, then Activity, Change status, and Block customer (cancel it). On a customer with rentals press Delete customer.
- **You should see:** each opens its own window over the page. Rejected cannot be saved without a reason. Delete says they have rentals and offers Set to Inactive.
- [ ] Checked

#### D8. The tour of the customer page
- **Why by hand:** the tour, not covered by an eval
- **Do:** Customers, Tour, and go through "A customer's page" up to "Blocking, status and deleting", on a computer and on a phone.
- **You should see:** each step points at the thing it talks about, and none of them talks about eleven sections or At a glance.
- [ ] Checked

#### D9. The Edit form on an iPhone (found while testing)
- **Why by hand:** an iPhone draws date boxes its own way; no computer shows it
- **Do:** on an iPhone open a customer and press Edit on Contact.
- **You should see:** one box per line, only State and ZIP side by side. Date of birth ends where the other boxes end, with a calendar icon on the right.
- **Note:** the license's Expires box is built the same way; it was seen at phone size on a computer, not asked about on the iPhone.
- [x] Checked · Hamza · 26 Dec 2026 · on https://northwind.portal.ray2.drive-247.com/customers
- **They said:** "Looks right" (asked about the Date of birth box)

#### D10. The buttons of the Add file popup on a phone (found while testing)
- **Why by hand:** a screen
- **Do:** on a phone open a customer, Files, Add a file, and go to the bottom of the popup.
- **You should see:** Add Document, and Cancel under it, with a space between them.
- [x] Checked · Hamza · 26 Dec 2026 · on https://northwind.portal.ray2.drive-247.com/customers
- **They said:** "Looks right"

#### D11. Add New Fine in three steps (found while testing)
- **Why by hand:** a screen
- **Do:** on a phone open a customer with a rental, Money, Add a fine. Press Next without choosing a rental, then choose one and go through all three steps. Press Back once.
- **You should see:** "Record a new traffic fine or penalty" on the left under the title. Three steps: Who and what, Amount and dates, Notes and files. Next says what is missing and does not move on. Back keeps what was typed. The two buttons are in separate rows with a space between them.
- [x] Checked · Hamza · 28 Dec 2026 · on https://northwind.portal.ray2.drive-247.com/customers
- **They said:** "Looks right"

### D12. Customers on a phone
- **Why by hand:** spec 10.18 to 10.20, screens
- **Do:** on your phone open Customers, then Sara Test, then the Rentals tab, then the Money tab. On Money press Statement, close it, then press Collect a payment and press Cancel.
- **You should see:** no table has to be swiped sideways: the ID check, the status and the amounts are on the screen. On the Statement the Outstanding amounts can be read. The buttons are one per row.
- [ ] Checked

## Part 2 · Staging look

#### P2.1 The staff customer page loads and saves
- [ ] Checked

#### P2.2 The renter portal loads, and Sign now opens BoldSign
- **Seen:** 12 Dec, R7 above.
- [ ] Checked

## Part 3 · Production check

After the relay, on northwind live: open a customer and the renter portal, and read one record.
No test customers among real ones.
