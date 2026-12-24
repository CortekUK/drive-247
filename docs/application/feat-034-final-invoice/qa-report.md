# QA report · feat-034 · Final invoice

**Checked by:** (nobody yet) · **Status:** 0 of 9 checked · **Evals:** 20/20 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | a v1 company on a ray site, staging database | 0 of 7 |
| 2. Staging look | the same company on staging | 0 of 1 |
| 3. Production check | live, on a v1 company of our own | 0 of 1 |

**Before you start:** Northwind is on v2, and staging has no v1 company. Ask for one to be made, with your own inbox as the customer's address. The evals send to a test inbox, so no one has yet read the email in a real one: that is item 4.

## Part 1 · Full check

### 1. Where the button is
- **Why by hand:** stories 1, 10; spec 02.10.
- **Do:** Open a pending, an active, a completed and a cancelled rental. Then sign in as view-only staff and open the completed one.
- **You should see:** "Send Final Invoice" on the completed rental only, and never for view-only staff.
- [ ] Checked

### 2. The sums, on a calculator
- **Why by hand:** spec 01, worked examples.
- **Do:** Take three finished rentals: one with two or more extensions, one with a fine, one with a refund. Add up the charges yourself.
- **You should see:** Your total, the invoice's total and the rental page agree. The balance is the Balance Due card's.
- [ ] Checked

### 3. The warnings
- **Why by hand:** story 3; spec 02.11.
- **Do:** Open it for a rental that still owes money, and one whose last extension is after its end date.
- **You should see:** The yellow box says each thing in words you understand.
- [ ] Checked

### 4. The email as received
- **Why by hand:** story 5. The evals never open an inbox.
- **Do:** Press "Send to customer". Read it in Gmail and Outlook, on a phone and a laptop.
- **You should see:** The same email as the preview, from the company's name, easy to read, amounts in line.
- [ ] Checked

### 5. Send again
- **Why by hand:** story 6.
- **Do:** Open it again, then look at the company's history.
- **You should see:** "Last sent" with the time and address, and "Final Invoice Sent" in the history.
- [ ] Checked

### 6. A correction
- **Why by hand:** stories 4, 7.
- **Do:** Leave the window open. In a second tab add a fine. Press Send in the first.
- **You should see:** Nothing is sent, you are told it changed, and the new invoice has the fine.
- [ ] Checked

### 7. Your own words
- **Why by hand:** story 8; spec 02.12.
- **Do:** "Edit the wording", change it, move {{invoice}}, save, open the invoice again. Then take {{invoice}} out. Look at the template list on v2.
- **You should see:** Your wording, with the invoice where you put it, then at the end. v2 does not list it.
- [ ] Checked

## Part 2 · Staging look

### 8. It is there
- **Do:** Open a completed rental and press the button.
- **You should see:** The preview, with the right balance.
- [ ] Checked

## Part 3 · Production check

### 9. One real email
- **Do:** On a v1 company of our own, with our own address as the customer, send one.
- **You should see:** It arrives, and the figures match the rental.
- [ ] Checked
