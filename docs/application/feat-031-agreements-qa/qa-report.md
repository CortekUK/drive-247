# QA report · feat-031 · Agreements QA

**Checked by:** Hamza · **Status:** 5 of 21 checked (1 failed) · **Evals:** none (a QA pass on existing work; see `test-notes.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://northwind.portal.ray2.drive-247.com and https://northwind.ray2.drive-247.com | 5 of 18 |
| 2. Staging look | https://northwind.portal.staging.drive-247.com | 0 of 2 |
| 3. Production check | northwind, live | 0 of 1 |

Before part 1 items 9 and 14: the migration `20261218125000_agreement_templates_updated_at_on_wording.sql` and the `trax-agreement-editor` function must be on staging.

**Ticks are Hamza's only.** A "Claude saw" line is what Claude saw on ray2 on 18 December, often after Hamza signed. The box stays open until Hamza has looked and said so.

Items 1 to 6 were walked on the staging sites on 17 and 18 December, before the fixes (written up afterwards, see `test-notes.md`). The items marked "after the fix" are what to redo on ray2.

## Part 1 · Full check

### 1. Staff send an agreement from a rental
- **Why by hand:** PRD story 1; BoldSign's signing page.
- **Do:** Portal, Northwind, a Pending test rental with a hamza.shafique12123+ email → Agreement step → Send. Sign it from the email.
- **You should see:** the email arrives; after signing, within about a minute the step shows Signed without pressing Check.
- [x] Checked · Hamza · 17 Dec 2026 · on https://northwind.portal.staging.drive-247.com (written up afterwards)
- **They said:** "Signed, check now" (sends 1–9, test-notes.md)

### 2. Signed shows by itself (after the fix)
- **Why by hand:** PRD story 1; timing.
- **Do:** As item 1 on ray2. Leave the rental page open while signing in another tab. Do not press Check.
- **You should see:** Opened lights after the renter opens it; Signed within about 30 seconds of signing.
- **Claude saw (18 Dec, ray2):** passed on R-f1adec. Hamza signed ("Signed, check now"); the staff page, in a background tab, changed to Signed a few seconds after it came to the front, with no Check and no reload. The left menu changed too.
- [ ] Checked

### 3. The renter signs from the booking site (after the fix)
- **Why by hand:** PRD story 2.
- **Do:** https://northwind.ray2.drive-247.com → log in as the renter → Agreements → Read and sign.
- **You should see:** no `{{` codes, no `{{#if`, one signature box, "1 day" not "1 days", no "(licence , )".
- **Claude saw (18 Dec, ray2):** R-f1adec, sent from the booking site: one signature box, no template codes, 200 km, $0.35 per km, Total $153.80. The first try failed with "We could not prepare the agreement just now" (our mistake in the Total line, fixed in a7c99c1a6). Hamza signed through the email-style link, so signing through Read and sign is still to do.
- [ ] Checked

### 4. The renter returns to a signed list (after the fix)
- **Why by hand:** PRD story 2.
- **Do:** Finish item 3.
- **You should see:** you land on /portal/agreements and it says Signed, with no "signed=true" in the address.
- **Claude saw (18 Dec, ray2):** R-f1adec: landed on /portal/agreements, list says Signed, no BoldSign advert, no "signed=true". BoldSign adds the signer's name and email to the address. Read and sign's own return is still to do (item 3).
- [ ] Checked

### 5. The total paid is in the agreement
- **Why by hand:** PRD rule 1; money.
- **Do:** Open the PDF from item 1 or 3. Compare with the rental's invoice on the Payments step.
- **You should see:** a Total row under Rental Price equal to the invoice total (for R-1d8541: $153.80).
- **Claude saw (18 Dec, ray2):** Total $153.80 is in R-f1adec's PDF. Not yet compared with the invoice by a person.
- [ ] Checked

### 6. Distance in the company's unit
- **Why by hand:** PRD rule 2.
- **Do:** In the PDF from item 1, read the mileage lines.
- **You should see:** km, matching the preview on the rental page.
- **Claude saw (18 Dec, ray2):** km in R-d7e4bd's and R-f1adec's PDFs.
- [ ] Checked

### 7. Replacing an agreement asks first
- **Why by hand:** PRD story 3.
- **Do:** On a rental with a sent agreement, press Send an updated agreement. Press Cancel. Then on a signed one.
- **You should see:** "Send an updated agreement?" (or "Replace the signed agreement?") with Cancel and Send; Cancel sends nothing.
- **Claude saw (18 Dec, ray2):** asks first; Cancel sent nothing.
- [ ] Checked

### 8. Resend is a reminder
- **Why by hand:** PRD story 4.
- **Do:** Agreements page → a Pending rental row → Resend.
- **You should see:** the message says the renter gets a reminder for the same copy, no credit used.
- **Claude saw (18 Dec, ray2):** the Resend message on a Pending rental says it is a reminder.
- [ ] Checked

### 9. Template choice is remembered
- **Why by hand:** PRD story 5.
- **Do:** Rental → Agreement → Change → pick another template. Go to Rentals and back.
- **You should see:** the picked template still shown, with "Use the default".
- **Claude saw (18 Dec, ray2):** "Hamza test 1" stayed after leaving R-d7e4bd and coming back.
- [ ] Checked (ticked before by mistake: Claude checked it, not Hamza)

### 10. Staff signature in the company block
- **Why by hand:** PRD story 6.
- **Do:** Agreements → Templates → Edit a template → insert your signature without clicking in the text first.
- **You should see:** it lands under the company's "Signature:" line.
- [x] Checked · Hamza · 18 Dec 2026 · on https://northwind.portal.staging.drive-247.com (before the fix; placement fixed since)
- **They said:** "Signature saved"

### 11. Making a default keeps other dates
- **Why by hand:** PRD story 6 (needs the migration).
- **Do:** Note both templates' Last updated dates. Make the other one the default.
- **You should see:** the dates do not change.
- **Claude saw (18 Dec, ray2):** the dates did not change when the default changed.
- [ ] Checked

### 12. View-only staff cannot send
- **Why by hand:** PRD story 7.
- **Do:** Log in as the Hamza QA viewer → a rental → Agreement.
- **You should see:** Send greyed out; nothing sends.
- [x] Checked · Hamza · 18 Dec 2026 · on https://northwind.portal.staging.drive-247.com
- **They said:** "I have signed in. Please check it." (viewer test, document unchanged)

### 13. Manager with Rentals access
- **Why by hand:** roles.
- **Do:** Log in as the QA manager (Rentals editor) → a rental → Agreement.
- **You should see:** they can send rental agreements; there is no Agreements page.
- [x] Checked · Hamza · 18 Dec 2026 · on https://northwind.portal.staging.drive-247.com
- **They said:** "I have signed in now. So please check it." (send #9)

### 14. Trax answers
- **Why by hand:** needs the function deployed.
- **Do:** Edit a template → ask Trax "What does {{rental_days}} show?".
- **You should see:** an answer, not "could not reach my writing model".
- [ ] **Failed** · Hamza · 18 Dec 2026 · on ray2
- **They said:** Trax replied "I could not reach my writing model just now." (function not yet deployed; staging's OpenAI key to check)

### 15. On a phone
- **Why by hand:** a person has to see it.
- **Do:** Renter's Agreements list and signing on a phone.
- **You should see:** readable, Download reachable.
- [x] Checked · Hamza · 18 Dec 2026 · on https://northwind.staging.drive-247.com
- **They said:** "Yes, phone check"

### 16. The "xxxx" rows
- **Why by hand:** found while testing.
- **Do:** Open Agreements as the viewer and watch it load.
- **You should see:** grey shapes for a moment, then the real list.
- **Claude saw (18 Dec, ray2):** they are the loading placeholder; the real list follows.
- [ ] Checked (ticked before by mistake: Claude checked it, not Hamza)

### 20. An agreement not linked to a rental shows Signed by itself (found while testing)
- **Why by hand:** BoldSign's signing page; timing.
- **Do:** Portal on ray2 → Agreements → Send agreement → a hamza.shafique12123+ email. Open Review and sign in the email and sign. Keep the staff Agreements page open and do not reload it.
- **You should see:** the email comes from the rental company, not BoldSign. After signing you land on the company's Agreements page (or its login), with no BoldSign advert. The staff list says Signed within about 20 seconds.
- **Claude saw (18 Dec, ray2):** the first try (send 11) failed: it stayed Pending until a reload and ended on BoldSign's advert. After the fix (ceb303e23), Hamza signed send 13 ("Signed, check now"): recorded as Signed 3 seconds later, the staff list changed with no reload, and the signer landed on Northwind's Agreements page.
- [ ] Checked

### 21. The signed copy is emailed (found while testing)
- **Why by hand:** an email as received.
- **Do:** Send as in item 20 with a second hamza.shafique12123+ address in CC, and sign it.
- **You should see:** both addresses get "signed copy" from the company with the PDF attached, and nothing from BoldSign. The CC address gets nothing before signing.
- **Claude saw (18 Dec, ray2):** both emails were sent, the PDF is attached, and BoldSign sent none. The PDF in the email was not opened.
- [ ] Checked

Ticked above: items 1, 10, 12, 13 and 15. Item 14 failed.

**Open, for Ghulam**
- A signed agreement opens for anyone who has its link, with no login. It shows the customer's name, email, phone and licence number. Seen on staging; production not checked.
- BoldSign's signing page names the sender as "Drive-247 Team (neema@cortek.uk)", not the rental company.
- Our signed-copy email does not include BoldSign's audit trail PDF. BoldSign's own email did.

## Part 2 · Staging look

### 17. A rental agreement sends and shows Signed by itself
- [ ] Checked

### 18. The PDF shows the Total row
- [ ] Checked

## Part 3 · Production check

### 19. One real send on northwind to a Hamza alias, signed, shows Signed by itself
- [ ] Checked
