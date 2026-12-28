# QA report · feat-046 · When a step fails

**Checked by:** Hamza · **Status:** 0 of 5 checked · **Evals:** 8 Vitest checks pass (01.4, 01.5, 02.1, 02.2, 03.1 to 03.3)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | the ray2 sites | 0 of 5 |

## Part 1 · Full check

### 1. "Try again" when the trial cannot start
- **Why by hand:** spec 01.1 to 01.3
- **Do:** 1. On `ray2.drive-247.com` start a signup with a new test email. 2. On step 2 fill in the business. 3. Turn the internet off, press Continue, and wait. 4. Turn it on and press "Try again" if it shows.
- **You should see:** the reason and "Try again" in place of the logo, then the signup carries on.
- **How to be sure:** you end in the new Portal, and Stripe's test dashboard has one subscription for that email.
- [ ] Checked

### 2. Correcting a wrong email
- **Why by hand:** spec 01.4, 01.6
- **Do:** 1. In a new account's Portal press "Verify", then "Wrong email?", and type another test email. 2. Open Settings and look at the company's email.
- **You should see:** the new email in Settings.
- **How to be sure:** the customer in Stripe's test dashboard has the new email.
- [ ] Checked

### 3. The internet drops while working
- **Why by hand:** spec 02.3
- **Do:** 1. Open a customer's Edit form in the Portal and type something. 2. Turn the internet off for a minute, then on.
- **You should see:** the form is still open with what you typed.
- **How to be sure:** save it, and the change is there after a refresh.
- [ ] Checked

### 4. A wrong address still says so
- **Why by hand:** spec 02.1
- **Do:** open `https://no-such-company.portal.ray2.drive-247.com`.
- **You should see:** "We couldn't find a portal at this address".
- **How to be sure:** the Northwind Portal still opens as normal.
- [ ] Checked

### 5. A normal booking and handover still work
- **Why by hand:** spec 03.1, 03.4: the fixes must change nothing when all goes well
- **Do:** 1. Book a car on the Northwind booking site and pay with `4242 4242 4242 4242`. 2. Approve it in the Portal and record the pickup.
- **You should see:** the rental becomes Active with the pickup time.
- **How to be sure:** the time is still there after a refresh.
- [ ] Checked
