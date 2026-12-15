# QA report · feat-027 · Remove pay as you go

**Checked by:** Haris · **Status:** 0 of 18 checked

| Part | Where | Checked |
|---|---|---|
| 1. Full check | ray1: the Northwind portal and booking site, and one old-portal (v1) test company | 0 of 15 |
| 2. Production check | after the relay, and after the database step | 0 of 3 |

**Before you start**
- The v1 test company has to be made on staging first (item 1). Northwind always opens as v2.
- Test card: 4242 4242 4242 4242, any future date, any CVC.
- Screenshots go in `docs/team/haris/2026-12-12-remove-pay-as-you-go/`. The items that need one say so.

## Part 1 · Full check

### 1. A new company can sign up
- **Why by hand:** the sign-up used to write a pay as you go setting
- **Do:** Sign up a new test company on the ray1 website. Then have it set to the old portal (`portal_experience` = `v1`).
- **You should see:** The company is made and its portal opens.
- [ ] Checked

### 2. New Rental has no pay as you go choice, v2 and v1 (screenshot 1)
- **Why by hand:** PRD story 1
- **Do:** Open New Rental on Northwind and on the v1 company.
- **You should see:** No "Pay As You Go" anywhere. Dates and auto-extension are still there.
- [ ] Checked

### 3. Settings have no pay as you go page, v2 and v1 (screenshot 2)
- **Why by hand:** PRD story 2, spec 01.4 and 01.5
- **Do:** Open Settings on both, click through every page, then open `/settings?tab=payg`.
- **You should see:** Every page loads, the Auto-extension page is still there, and the old link opens Settings, not an empty page.
- [ ] Checked

### 4. A new rental is charged and paid by card, v2 and v1 (screenshot 3)
- **Why by hand:** PRD story 5
- **Do:** Make a rental on both. Check its charges. Pay it by card with "Charge via Stripe".
- **You should see:** The right charges, then a balance of $0.00 on the rental, on the customer's page and in the customers list.
- [ ] Checked

### 5. Cash, payment link and saved card
- **Why by hand:** PRD story 5
- **Do:** On new unpaid rentals: record a cash payment, email a Stripe link and pay it, and charge a saved card.
- **You should see:** Each one lowers what is owed by its amount.
- [ ] Checked

### 6. Refund and deposit hold
- **Why by hand:** PRD story 5
- **Do:** Refund part of a card payment. On a rental with a deposit, place the hold and release it.
- **You should see:** The refund shows under the payment. The hold shows, then is gone.
- [ ] Checked

### 7. Extensions, by hand and automatic (screenshot 4)
- **Why by hand:** PRD story 5. Real companies renew on auto-extension
- **Do:** Extend a rental by hand. Make another one with auto-extension on and let it reach its renewal.
- **You should see:** Both get a new period with its own charge.
- [ ] Checked

### 8. Dates and extras
- **Why by hand:** the database functions behind them change later
- **Do:** On a rental that has not started, change the return date and add an extra.
- **You should see:** Both are saved and the price follows.
- [ ] Checked

### 9. No end date still means booked
- **Why by hand:** spec 01.3
- **Do:** Use a car on a Northwind rental with no end date. Look for it on the booking site and in New Rental.
- **You should see:** The car cannot be booked.
- [ ] Checked

### 10. Maintenance
- **Why by hand:** the database functions behind it change later
- **Do:** Book a car in for maintenance today, then finish the job.
- **You should see:** The car goes to Maintenance, then back.
- [ ] Checked

### 11. Keys and closing
- **Why by hand:** the upfront payment block was taken out of the key screen
- **Do:** On a v1 rental press "Confirm Collection", then take the keys back and close the rental.
- **You should see:** Nothing asks for an upfront payment. The rental becomes Active, then Closed.
- [ ] Checked

### 12. Agreements
- **Why by hand:** the pay as you go template was taken out
- **Do:** Send an agreement on both companies and sign it.
- **You should see:** The normal template, with no empty gaps or `{{ }}` in it, and it can be signed.
- [ ] Checked

### 13. Both booking sites load
- **Why by hand:** the site used to ask for a pay as you go setting by name
- **Do:** Open the booking site of the v1 company and of Northwind. Go as far as the price.
- **You should see:** Both load and show cars and a price.
- [ ] Checked

### 14. Super admin
- **Why by hand:** PRD story 3
- **Do:** Open the setup checklist and the new company form.
- **You should see:** No pay as you go.
- [ ] Checked

### 15. The search finds nothing (screenshot 5)
- **Why by hand:** Ghulam asked to see it
- **Do:** Run the search from section 5 of the brief.
- **You should see:** Nothing, apart from the generated types until the database step.
- [ ] Checked

## Part 2 · Production check

### 16. After the relay
- **Do:** Open a v1 and a v2 booking site, and one rental in each portal.
- **You should see:** All load. A card payment that day reaches its rental.
- [ ] Checked

### 17. RevTek
- **Do:** Read Ghulam's answer about `R-22530c` ($1,043.25) and `R-85f903` ($481.82).
- **You should see:** An answer, before the database step.
- [ ] Checked

### 18. After the database step
- **Do:** Make a rental and take a payment on our own test company.
- **You should see:** The rental gets its charges and the payment is saved.
- [ ] Checked
