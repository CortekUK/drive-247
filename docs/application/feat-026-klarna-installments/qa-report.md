# QA report · feat-026 · Installments with Klarna

**Checked by:** Haris · **Status:** 0 of 20 checked · **Evals:** the 23 local tests pass; the staging ones (`01-the-switch.mjs`) wait for the deploy

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://northwind.portal.ray1.drive-247.com and the ray1 booking site | 0 of 16 |
| 2. Staging look | the staging sites | 0 of 2 |
| 3. Production check | northwind, live | 0 of 2 |

**Before you start**
- In super admin open Northwind → Integrations → Stripe Connect and choose the **US** test account. Klarna does not work on the UAE one. Choose UAE again when you need an older test rental's card, hold or refund.
- Stripe hides Klarna from people outside the US. Use a US VPN for every item that looks for Klarna on our own payment form.
- Klarna's test people. Approved: `customer@email.us`, +13106683312. Refused: `customer+denied@email.us`, +13106354386. Name Test Person-us, born 07-10-1970, 509 Amsterdam Ave, New York, NY 10024-3941. Any 6-digit code except 999999.
- Test card: 4242 4242 4242 4242.
- Screenshots go in `docs/team/haris/2026-12-12-klarna/`. The items that need one say so.

## Part 1 · Full check

### 1. Turning Klarna on and off (screenshot 1)
- **Why by hand:** PRD stories 1 and 10, spec 01.9
- **Do:** Portal → Integrations → Payments. Open "Installments with Klarna". Press Turn on. Close it, reload, open it again.
- **You should see:** Klarna's pink logo after Square, Off at first, then On. It stays On after the reload.
- [ ] Checked

### 2. Booking with Klarna, approved (screenshots 3 and 5)
- **Why by hand:** PRD story 3, spec 02.8, 02.11, 02.13
- **Do:** With Klarna on and a US VPN, book a car with no extras marked as pay as you go. At payment choose Klarna, press "Continue to Klarna", use the approved person.
- **You should see:** Klarna's own line by the total, Klarna beside Card, nothing about storing a card while Klarna is chosen, Klarna's test page with a plan, then a paid booking.
- [ ] Checked

### 3. The rental afterwards, both sides (screenshot 4)
- **Why by hand:** PRD story 8, spec 03.8
- **Do:** Open the rental from item 2 in the portal, then on the customer's side.
- **You should see:** "Paid in full with Klarna", one line, on both. No schedule.
- [ ] Checked

### 4. Adding a card afterwards
- **Why by hand:** PRD story 4, spec 03.6 and 03.7
- **Do:** On the customer's rental page press "Add a card" and save the test card. Use a rental whose company holds a deposit.
- **You should see:** The step is done, and the portal shows the deposit held.
- [ ] Checked

### 5. Klarna says no, then pay by card (screenshot 7)
- **Why by hand:** PRD story 5, spec 02.12
- **Do:** Book again, choose Klarna, use the refused person. Back on the booking, pay with the test card.
- **You should see:** "Klarna didn't go through, so nothing has been paid. Try again, or pay by card." Then the card works, and Stripe shows one payment.
- [ ] Checked

### 6. Turning back on Klarna's page
- **Why by hand:** PRD story 5
- **Do:** Book, choose Klarna, then press the browser's back button on Klarna's page.
- **You should see:** The payment form, ready to use. Nothing paid.
- [ ] Checked

### 7. Paying by card while Klarna is on
- **Why by hand:** PRD story 6, spec 02.7
- **Do:** Book and pay with the test card.
- **You should see:** The same as before: paid, the card saved on the customer, the deposit held. No "Add a card" step.
- [ ] Checked

### 8. The form with Klarna off (screenshot 6)
- **Why by hand:** PRD story 10, spec 02.5
- **Do:** Turn Klarna off. Open the payment form with the US VPN.
- **You should see:** Card. No Klarna, no Affirm, no Afterpay.
- [ ] Checked

### 9. A rental made by staff (screenshot 2)
- **Why by hand:** PRD story 7, spec 02.10
- **Do:** Klarna on. Portal → New Rental, finish it, open its payment page.
- **You should see:** Klarna beside Card on Stripe's page. After paying with Klarna the rental says "Paid in full with Klarna".
- [ ] Checked

### 10. Giving it all back (screenshot 8)
- **Why by hand:** PRD story 9, spec 03.9
- **Do:** Refund a Klarna payment in full from the portal. Open it in Stripe's test dashboard.
- **You should see:** Stripe shows one Klarna payment, refunded in full for the same amount.
- [ ] Checked

### 11. Payments that must not offer Klarna
- **Why by hand:** spec 02.1 and 02.3
- **Do:** With Klarna on, open the payment for an extension, for a part payment and for a pay as you go bill.
- **You should see:** Card only, in all three.
- [ ] Checked

### 12. When a bill is paid in full, by calculator
- **Why by hand:** money math, spec 02, rows 1, 2 and 4
- **Do:** Take the bill from item 2. Add its lines on a calculator. Compare with the total on the screen and the amount in Stripe.
- **You should see:** Three equal numbers.
- [ ] Checked

### 13. Both booking sites and both portals still load
- **Why by hand:** PRD story 11
- **Do:** Open the booking site and the portal of a company on the old portal and of Northwind. Make a card booking on the old one.
- **You should see:** Both load, the card is saved, nothing says installment.
- [ ] Checked

### 14. A new company can sign up, and a Turo trip imports
- **Why by hand:** both touch code that used to mention installments
- **Do:** Sign up a new test company. On Northwind import one Turo trip.
- **You should see:** The company opens its portal; the trip becomes a rental.
- [ ] Checked

### 15. An agreement with the old placeholder
- **Why by hand:** spec 04.4 on a real document
- **Do:** Send an agreement from a template that still has `{{installment_schedule}}`.
- **You should see:** The document has no curly brackets and reads normally.
- [ ] Checked

### 20. The test account switch
- **Why by hand:** spec 01.10, a screen
- **Do:** Super admin → Northwind → Integrations → Stripe Connect. Press US, then UAE, then US. Open another company's Stripe dialog.
- **You should see:** The chosen one stays marked after a reload. Moving to UAE turns Klarna off. The other company has no such switch.
- [ ] Checked

## Part 2 · Staging look

### 16. The card is there
- **Do:** Staging portal, Northwind → Integrations.
- **You should see:** "Installments with Klarna". Another company does not have it.
- [ ] Checked

### 17. A card booking works
- **Do:** Book on Northwind's staging site with the test card.
- **You should see:** Paid.
- [ ] Checked

## Part 3 · Production check

### 18. A real Klarna payment, refunded the same day
- **Do:** Northwind, live. A small booking paid with Klarna by someone in the US, then refunded from the portal. Only if Stripe has approved the live account.
- **You should see:** Stripe shows the full amount less 5.99% + $0.30, then the refund.
- [ ] Checked
- [ ] Refunded

### 19. The help assistant no longer describes the old plans
- **Do:** Ask Trax "How do installments work?"
- **You should see:** Klarna only.
- [ ] Checked
