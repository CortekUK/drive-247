# QA report · feat-045 · Unpaid bookings let go of the car

**Checked by:** Hamza · **Status:** 0 of 3 checked · **Evals:** the rule, Vitest

## Part 1 · Full check

### 1. A failed bank check frees the car by itself
- **Why by hand:** spec 01.1, 01.8, 01.9
- **Do:** 1. On the Northwind booking site choose a car and dates, and pay with `4000 0027 6000 3184`. 2. When the bank window opens, close the whole browser. 3. Wait 35 minutes.
- **You should see:** the car can be chosen again for those dates. The rental is Cancelled in the Portal and is not in the customer's list.
- **How to be sure:** the Portal's bell shows no "Refund processed" for it.
- [ ] Checked

### 2. A paid booking is never touched
- **Why by hand:** spec 01.4, 01.5
- **Do:** 1. Book and pay with `4242 4242 4242 4242`. 2. Look at the rental after 35 minutes.
- **You should see:** it is still there and still paid.
- **How to be sure:** the customer's Finances shows the amount as paid.
- [ ] Checked

### 3. An emailed link still has its 24 hours
- **Why by hand:** spec 01.5
- **Do:** 1. In the Portal make a rental with "Email a payment link". 2. Do not pay it. 3. Look after 35 minutes.
- **You should see:** the rental is still Pending and the link still opens.
- **How to be sure:** the Payments page still says how long the car is held.
- [ ] Checked
