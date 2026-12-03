# QA report · feat-012 · Exit offer

**Checked by:** Haris · **Status:** 0 of 3 checked · **Evals:** `evals/01-exit-offer.test.ts` (9 of 9)

Use a private window each time (the offer shows once per visitor).

### 1. On an earlier signup step
- **Do:** ray1.drive-247.com → Start free trial → on the account form press the X.
- **You should see:** the offer once. "Yes" closes it and you stay in the signup; at the card step the code is already applied. A second X closes the signup with no offer.
- [ ] Checked

### 2. On the website
- **Do:** a fresh private window on a laptop, stay 10 seconds on the home page, move the mouse off the top of the window.
- **You should see:** "Start your free trial" with 20% off your first 3 months. "Start my free trial" opens the signup; at the card step the code is applied. It does not come back on other pages.
- [ ] Checked

### 3. Tracking
- **Do:** PostHog → events exit_offer_shown / accepted / dismissed.
- **You should see:** `surface` and `page` on each (for example `signup:account`, `/pricing`).
- [ ] Checked
