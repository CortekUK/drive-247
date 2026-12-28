# QA report · feat-047 · A faster Portal

**Checked by:** Hamza · **Status:** 0 of 6 checked · **Evals:** Vitest (01.2 to 01.4, 01.8)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | the ray2 Portal | 0 of 6 |

## Part 1 · Full check

### 1. The dashboard shows the same
- **Why by hand:** spec 01.1
- **Do:** open the Northwind Dashboard.
- **You should see:** every card filled in, as before.
- **How to be sure:** the numbers match the staging site's Dashboard for Northwind.
- [ ] Checked

### 2. Searching rentals
- **Why by hand:** spec 01.4
- **Do:** on Rentals type a customer's name, then a plate, then clear it.
- **You should see:** the list follows as you type, with no loading in between.
- **How to be sure:** the count at the top goes back to what it was.
- [ ] Checked

### 3. A rental and New Rental open as before
- **Why by hand:** spec 01.5
- **Do:** open a rental, go through its parts, then press New Rental.
- **You should see:** the same pages as before.
- **How to be sure:** a refresh on each opens the same page again.
- [ ] Checked

### 4. A paid link shows by itself
- **Why by hand:** spec 01.6
- **Do:** 1. Make a rental with "Email a payment link" and leave its Payments part open. 2. Pay the link in another window with `4242 4242 4242 4242`. 3. Come back.
- **You should see:** the rental turns to paid without a refresh.
- **How to be sure:** the balance is $0.00 after a refresh too.
- [ ] Checked

### 5. A company on the old design
- **Why by hand:** spec 01.5
- **Do:** open a rental and New Rental in the Portal of a company still on the old design.
- **You should see:** the old pages, working.
- **How to be sure:** the page has the old layout, with its own New Rental form.
- [ ] Checked

### 6. Notifications
- **Why by hand:** spec 01.9
- **Do:** press the bell. Go through the filters, then mark one notification as read.
- **You should see:** a number beside each filter, and the number on the bell go down by one.
- **How to be sure:** close and open the panel again: the numbers stay the same.
- [ ] Checked
