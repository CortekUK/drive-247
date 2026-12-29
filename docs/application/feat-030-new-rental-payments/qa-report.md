# QA report · feat-030 · New Rental takes payment three ways, with extras

**Checked by:** Hamza · **Status:** 0 of 34 checked · **Evals:** 22/22 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://northwind.portal.ray1.drive-247.com | 0 of 32 |
| 2. Staging look | https://northwind.portal.staging.drive-247.com | 0 of 1 |
| 3. Production check | northwind, live | 0 of 1 |

Most of part 1 was walked on ray1 on 16 Dec 2026. The rental numbers from that walk are given with each item; each is ticked only with Hamza's own words.

## Part 1 · Full check

### 1. Card on this screen
- **Why by hand:** PRD story 1; Stripe's own card form.
- **Do:** Portal → Rentals → New Rental → Honda Civic, 2 days → a customer → Card on this screen → 4242 4242 4242 4242 → pay.
- **You should see:** $217.60 paid; the rental shows nothing owed. (16 Dec: R-3d8229)
- [ ] Checked

### 2. Paid in person, Cash, with a note and an extra
- **Why by hand:** PRD stories 2, 3, 9; spec 03.7, 03.9, 03.12.
- **Do:** New Rental → add a $10 extra → Paid in person → Cash → note "Receipt 1001" → double-click Record $X paid.
- **You should see:** "Payment recorded. The rental is paid."; one payment; history names you and the note. (16 Dec: R-d9ec66, $291.40)
- [ ] Checked

### 3. Paid in person, Card machine
- **Do:** as item 2, with Card machine and one child seat ($20).
- **You should see:** $237.60 recorded as Card, and an Extras charge of $20. (16 Dec: R-1654e0)
- [ ] Checked

### 4. Paid in person, Bank transfer
- **You should see:** $217.60 recorded as Bank Transfer, rental paid. (16 Dec: R-ed54a3)
- [ ] Checked

### 5. Extras stop at their maximum
- **Why by hand:** spec 03.11, a screen.
- **Do:** press + on Child seat ("2 free") three times.
- **You should see:** it stops at 2.
- [ ] Checked

### 6. Email a payment link, rental stays unpaid
- **Why by hand:** PRD story 4; a real email and Stripe's page.
- **You should see:** the email arrives; the rental shows "Unpaid · payment link sent X ago". (16 Dec: R-3560cd)
- [ ] Checked

### 7. Paying the link marks the rental paid by itself
- **Why by hand:** spec 03.1, 03.2; Stripe and the scheduled job.
- **You should see:** within about a minute the rental shows paid. (16 Dec: R-f4f527)
- [ ] Checked

### 8. Send a new link closes the old one
- **Why by hand:** spec 02.19, 03.10.
- **You should see:** the old link says it has expired; the new one works.
- [ ] Checked

### 9. Declined card keeps the rental unpaid
- **Do:** open the link and pay with 4000 0000 0000 0002.
- **You should see:** Stripe declines; the rental still owes $217.60. (16 Dec: R-496230)
- [ ] Checked

### 10. Cancel rental from the unpaid bar closes the link
- **Why by hand:** spec 03.5.
- **You should see:** the rental is Cancelled, and opening the old link says it has expired. (16 Dec: R-bc9671)
- [ ] Checked

### 11. Customer with no email
- **You should see:** "This customer has no email address. Add one, or choose another way to pay." and no rental made.
- [ ] Checked

### 12. A staff booking shows in the customer's own portal (found while testing)
- **You should see:** the rental in the customer's Rentals on the booking site within about 20 seconds. (16 Dec: R-542a5a, QA Demo Customer)
- [ ] Checked

### 13. A manager with view-only Rentals is refused
- **Why by hand:** spec 02.4, needs a manager login.
- [ ] Checked

### 14. A Square company has no link option
- **Why by hand:** spec 02.16, needs a Square company login.
- [ ] Checked

### 15. Money math by calculator
- **Why by hand:** money math, spec 01.
- **Do:** redo rows 1, 2 and 5 of the first table and rows 4 and 5 of the second; compare with a rental's bill on screen.
- [ ] Checked

### 18. The words on New Rental's payment step
- **Why by hand:** spec 03.13 and 03.14, a screen.
- **Do:** open New Rental, pick a car and dates, go to payment. Before picking a customer, press Email a payment link.
- **You should see:** "Invite a new customer" with "They sign up with a link, then you pick them here", and a grey "Select a customer first. We'll email the link to their saved address."
- **How to be sure:** pick a customer: the line now names the amount and their email.
- [ ] Checked

### 19. New Rental asks for payments first
- **Why by hand:** spec 04.1 and 04.8, a screen.
- **Do:** in a test company with nothing connected, press New Rental on the Rentals page.
- **You should see:** "Set up payments to add a rental", with Connect Stripe (Recommended) and Connect Square. No "Skip for now (testing)". "Not now" closes it.
- [ ] Checked

### 20. Each choice opens its own setup
- **Why by hand:** spec 04.2, two screens.
- **Do:** press Connect Stripe. Go back and press Connect Square. Do not finish either.
- **You should see:** Integrations opens with that one's setup on top.
- [ ] Checked

### 21. Every way in asks
- **Why by hand:** spec 04.7.
- **Do:** in the same company, try the + button at the bottom on a phone, and search for "New rental".
- **You should see:** the same window both times, never the form.
- **How to be sure:** on northwind, which has a test Stripe, New Rental opens as before.
- [ ] Checked

### 22. Choosing cash
- **Why by hand:** PRD story 12, spec 05.1 and 05.2, a screen.
- **Do:** in a test company with nothing connected, press New Rental → I'll take cash for now → read the window → Continue with cash.
- **You should see:** New Rental opens. Press New Rental again: no window.
- [ ] Checked

### 23. A rental paid in cash
- **Why by hand:** spec 05.5.
- **Do:** make a rental and choose Cash.
- **You should see:** Cash, Card machine, Bank transfer and Not paid yet; no card form, link or payment in parts. "Record $X paid" makes a rental that owes nothing.
- [ ] Checked

### 24. A rental that is not paid yet
- **Why by hand:** PRD story 13, spec 05.6 and 05.7.
- **Do:** make a rental, choose Not paid yet, press "Save rental, not paid yet". Then open Payments, press Take a payment and record the cash.
- **You should see:** first "$X owed" and the car booked; the payment window has only Record Payment; after it, Settled, and Keep the car longer opens.
- [ ] Checked

### 25. The line on the dashboard
- **Why by hand:** spec 05.11, a screen, also on a phone.
- **You should see:** "You're taking cash for now. Want to take cards too?" and Set up payments, which opens Integrations.
- [ ] Checked

### 26. Back to cards
- **Why by hand:** PRD story 14, spec 05.4.
- **Do:** connect a test Stripe account in that company, then open New Rental.
- **You should see:** the dashboard line is gone, and Card on this screen and Email a payment link are offered.
- [ ] Checked

### 27. Sending a request
- **Why by hand:** PRD story 15, spec 06.2 to 06.4, screens.
- **Do:** on the website of a company on cash, pick a car and dates, press Continue, fill in your details, press Send request, type the code from the email. Do it once on a phone and once on a computer.
- **You should see:** no card form anywhere. "Your car is held for now", then "Request sent" with Pay $X at pickup as the last line. The customer gets "We got your request", and the company "Booking request to answer".
- **How to be sure:** reload the last page: no second email comes.
- [ ] Checked

### 28. Accepting it
- **Why by hand:** PRD story 16, spec 06.7, a screen and an email.
- **Do:** open that rental in the portal, press Accept, then Accept request.
- **You should see:** the bar goes away. The customer gets "Your booking is confirmed" with the amount to pay at pickup. The rental still shows it as owed.
- [ ] Checked

### 29. Declining it
- **Why by hand:** PRD story 17, spec 06.8.
- **Do:** send another request, press Decline and write a note.
- **You should see:** the rental is Cancelled, the customer gets the note by email, and the car can be booked for those days again.
- [ ] Checked

### 30. Nobody answers
- **Why by hand:** PRD story 18, spec 06.11, a timer.
- **Do:** send a request and leave it for 24 hours.
- **You should see:** it is declined by itself within an hour after that. The company and the customer both get an email.
- [ ] Checked

### 31. The customer takes it back
- **Why by hand:** PRD story 19, spec 06.9.
- **Do:** sign in as the customer, open the rental, press Take back my request.
- **You should see:** the rental is cancelled and the company is told. Accept in the portal then says it has already been answered.
- [ ] Checked

### 32. Paying in the customer's account
- **Why by hand:** spec 06.15, screens on a phone and a computer.
- **Do:** after an accept, open the rental, Payments and Home as the customer.
- **You should see:** "Pay <company> directly" and no Pay button. "Finish your booking" shows ID, protection and agreement.
- [ ] Checked

### 33. A card company is unchanged
- **Why by hand:** spec 06.2.
- **Do:** open northwind's website and go to payment.
- **You should see:** "Your details and payment", the card form and "Pay $X", as before.
- [ ] Checked

### 34. Some of the money is already taken
- **Why by hand:** spec 06.17.
- **Do:** on a request that is waiting, take $40 of the $100 in cash, without accepting it.
- **You should see:** the bar says "You have taken a payment. Accept it so the customer knows it is confirmed.", with Accept only. The customer pressing "Take back my request" is told to ask the company. After Accept, the email asks for the $60 that is left.
- [ ] Checked

## Part 2 · Staging look
### 16. New Rental shows the three choices, and Paid in person records once
- [ ] Checked

## Part 3 · Production check
### 17. One Paid in person rental on northwind, then cancel it
- [ ] Checked
