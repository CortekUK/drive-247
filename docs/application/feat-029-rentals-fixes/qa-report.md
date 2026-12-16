# QA report · feat-029 · Rentals fixes

**Checked by:** Hamza · **Status:** 0 of 9 checked · **Evals:** see `evals/RESULTS.md`

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://northwind.ray1.drive-247.com and northwind.portal.ray1.drive-247.com | 0 of 7 |
| 2. Staging look | staging sites | 0 of 1 |
| 3. Production check | northwind, live | 0 of 1 |

Retested on ray1 on 16 Dec 2026; each item is ticked only with Hamza's own words.

## Part 1 · Full check
### 1. A promo code on the pay screen does not crash it
- **Do:** book a car on the booking site, type a promo code on the pay screen.
- **You should see:** the price drops and the card form and Klarna still work.
- [ ] Checked
### 2. Failed-payment drafts are hidden from Rentals
- **Do:** start a booking, pay with 4000 0000 0000 0002, then open the portal's Rentals list.
- **You should see:** that draft is not listed.
- [ ] Checked
### 3. Customer pages refresh by themselves
- **Do:** with the customer's rental open, change it in the portal.
- **You should see:** the customer's page updates without a refresh.
- [ ] Checked
### 4. The cancel dialog scrolls on a small screen
- **Do:** open Cancel on a rental in a short browser window.
- **You should see:** the whole dialog can be scrolled to its buttons.
- [ ] Checked
### 5. "Almost there" shows the right state
- [ ] Checked
### 6. The typed name is kept between steps
- [ ] Checked
### 7. Staff cancel reason shows on the rental
- **Do:** cancel a rental the renter asked to cancel, typing a reason.
- **You should see:** your reason on the rental, and the renter's request cleared.
- [ ] Checked

## Part 2 · Staging look
### 8. Promo code on staging's pay screen
- [ ] Checked

## Part 3 · Production check
### 9. One booking with a promo code on northwind, then cancel
- [ ] Checked
