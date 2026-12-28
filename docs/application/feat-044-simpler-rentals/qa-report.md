# QA report · feat-044 · Simpler rentals

**Checked by:** Hamza (Claude helped test) · **Status:** 0 of 10 checked

Where: https://northwind.portal.ray2.drive-247.com/rentals. Do not press "Add late days", "Close finished rentals" or a payment button on these seed rentals.

## Part 1 · Full check

### 1. Late cars

- **Why by hand:** PRD story 1, spec 01.1.
- **Do:** Rentals → press Late.
- **You should see:** Only cars that are not back, each with "N days late" in red. R-NW17 is one of them. None says "Completed".
- [ ] Checked

### 2. The status buttons

- **Why by hand:** PRD story 2, spec 01.5, 01.6.
- **Do:** Press each button above the list. Then search for a customer.
- **You should see:** The list shows only that status, and "All N rentals shown" under it matches the button's number. The numbers change with the search.
- [ ] Checked

### 3. What is owed (money, by hand)

- **Why by hand:** money math, spec 01.7.
- **Do:** Read Owed for R-NW17, R-NW25 and R-NW22. Open each and read Payments: add up what is left on each charge.
- **You should see:** $124.30, Paid and $50.85, the same as your own sum.
- [ ] Checked

### 4. The list on a phone

- **Why by hand:** spec 01.10.
- **Do:** Open Rentals on your phone.
- **You should see:** A shorter graph, the buttons slide sideways, and late or owing rentals say so under their number.
- [ ] Checked

### 5. The left list

- **Why by hand:** PRD story 4, spec 02.1 to 02.4.
- **Do:** Open R-NW17 on a computer.
- **You should see:** "27 days late" (or more) under the number, "$124.30 owed" beside Payments and "Not back yet" beside Handover. No questions.
- [ ] Checked

### 6. The bar at the top

- **Why by hand:** PRD story 5, spec 02.5 to 02.7.
- **Do:** Go through all eight parts of R-NW17. Press "Take a payment", then "Go to Handover" (it says "Mark as returned" on a rental whose pickup was recorded). Do not confirm anything there.
- **You should see:** The bar on every part. The first button opens the payment window, the second opens Handover. Close the window without paying.
- [ ] Checked

### 7. No bar when nothing is wrong

- **Why by hand:** spec 02.5.
- **Do:** Open R-NW26, which is out and not due back.
- **You should see:** No late words. No bar if it owes nothing.
- [ ] Checked

### 8. A rental on a phone

- **Why by hand:** PRD story 6, spec 02.8.
- **Do:** Open R-NW17 on your phone.
- **You should see:** The number and the customer at the top, and "N days late" once, in the bar under them.
- [ ] Checked

### 9. A manager without Payments

- **Why by hand:** spec 01.8, 02.9.
- **Do:** Sign in as a manager without Payments, open Rentals and then R-NW17.
- **You should see:** No Total, no Owed, no amount in the bar.
- [ ] Checked

### 10. New Rental's bottom bar

- **Why by hand:** PRD story 7, spec 02.10.
- **Do:** New Rental on a computer. Pick dates and scroll so a car's photo is behind the bar.
- **You should see:** The words at the bottom are easy to read.
- [ ] Checked
