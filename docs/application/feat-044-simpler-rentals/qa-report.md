# QA report · feat-044 · Simpler rentals

**Checked by:** Hamza (Claude helped test) · **Status:** 0 of 33 checked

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

### 11. Refund a payment

- **Why by hand:** PRD story 8, spec 03.2, 03.3.
- **Do:** Use a rental of your own test customer. Payments → open its payment → Refund. Pick Everything, write a reason, press the button.
- **You should see:** Each charge listed with its amount, and together the whole payment. Afterwards the payment says refunded in full.
- [ ] Checked

### 12. Refund one charge, with a calculator

- **Why by hand:** money math, spec 03 rows 2 and 3.
- **Do:** On another test rental refund half of Everything (Partial, 50%). Work out half of each charge yourself.
- **You should see:** Your number, the window's and the payment's "refunded" agree to the cent.
- [ ] Checked

### 13. Cancel a rental paid in cash

- **Why by hand:** PRD story 9, spec 03.5, 03.6.
- **Do:** Cancel a test rental paid "in person" with Full Refund.
- **You should see:** The window says the refund is recorded and you give the money back yourself, and so does the message after.
- [ ] Checked

### 14. A mileage that is too low

- **Why by hand:** PRD story 10, spec 03.9.
- **Do:** Handover → type 1 as the pickup mileage → press Confirm collection.
- **You should see:** "Check the mileage first". The confirmation does not open.
- [ ] Checked

### 15. A payment's date

- **Why by hand:** spec 03.7.
- **Do:** Take a payment → look at Date, then press it.
- **You should see:** Today's date, and a calendar in front of the window that you can use.
- [ ] Checked

### 16. The customer's rental, in plain words

- **Why by hand:** spec 04.1, 04.3, 04.5, 04.6.
- **Do:** Sign in at https://northwind.ray2.drive-247.com/portal/rentals as Sara Test. Open R-89dcb2, then R-53f872.
- **You should see:** R-89dcb2: "Extra mileage · 26 km over" $9.10, "Fine" $10.00, "Gas", and "$5.00 was refunded to you" under the payment bar. R-53f872: "Paid so far", because $294.07 is still to come.
- [ ] Checked

### 17. The payment plan on a phone

- **Why by hand:** spec 04.7, 04.8, a layout.
- **Do:** On your phone, open Rentals, then R-53f872, and scroll to Payment plan.
- **You should see:** In the list, "Nissan Versa" on one line. In the plan, "Payment 1" with its days under it, the amount and "Paid" beside it.
- [ ] Checked

### 18. The staff cancel window

- **Why by hand:** spec 04.9.
- **Do:** Portal → open a Pending test rental that was fully refunded → Cancel rental. Close it without cancelling.
- **You should see:** "Everything paid on this rental has already been refunded", and "The customer sees this" under the reason.
- [ ] Checked

### 19. Every part of the rental page fits its cards

- **Why by hand:** spec 02.13, 02.14, a layout.
- **Do:** Open a rental on your computer and press each part in the left list, from Customer to Handover. Scroll down inside each one. Do the same on your phone.
- **You should see:** On Customer, the License front, License back and Selfie boxes inside the white Verification card. On Vehicle, the photos inside the Photos card. The map, the agreement and the insurance upload box whole. Nothing hanging out of a card.
- [ ] Checked

### 20. Every window of the rental page on a phone

- **Why by hand:** spec 02.15, a layout.
- **Do:** On your phone open R-946201 → Payments. Tap the Charges card, then the Payments card. Then on R-53f872 look at Payment plan and tap Keep the car longer. Close each one without saving.
- **You should see:** "Charges" with a × beside it, and at the bottom "Take a payment" with "Add a charge" under it. In Add a charge: two dots, Next and Cancel at the bottom, each button on its own row. "Payment 1" with its days on one line, the amount and "Paid" under it. Every window with a gap on both sides.
- [ ] Checked
- [ ] **Failed** · Hamza · 28 Dec 2026, before the fix
- **They said:** a screenshot of the Charges window on a phone, with Close over the title and "Take a payment" off the edge.

### 21. One scroll on a phone

- **Why by hand:** spec 02.16, a screen
- **Do:** 1. On your phone open any rental. 2. Swipe up slowly on Customer. 3. Tap the round menu and go to Payments. 4. Swipe to the end.
- **You should see:** everything moves together in one swipe, the heading and the steps included. Payments opens at its top. The last card stops above the bottom menu.
- **How to be sure:** nothing on the page scrolls on its own inside a small window.
- [ ] Checked

### 22. No dead buttons on a phone

- **Why by hand:** spec 02.17, a screen
- **Do:** 1. On your phone open a cancelled rental (R-946201) and look under the heading of each part. 2. Open the same rental on a computer.
- **You should see:** on the phone, no grey "Clear customer", "Clear vehicle", "Locked" or "Send the agreement". On the computer they are there, grey, and hovering one says why.
- **How to be sure:** every action left under a heading on the phone does something when you tap it.
- [ ] Checked

### 23. ID pictures on a phone

- **Why by hand:** spec 02.18, a screen
- **Do:** 1. On your phone open a rental whose customer finished the ID check, on Customer. 2. Open a rental whose customer did not.
- **You should see:** licence front, licence back and selfie one under the other, each the full width of the card. For the customer who did not finish, three short boxes saying Not on file.
- **How to be sure:** tap a licence to unblur it. The whole card fits and can be read.
- [ ] Checked

### 24. Small text lines up

- **Why by hand:** spec 02.19, a screen
- **Do:** 1. On your phone open a rental. 2. Look at Mileage and Pricing on Vehicle. 3. Look at the fees on When & where. 4. Do the same on a computer.
- **You should see:** "Excess", "This rental", "Delivery fee" and "Collection fee" all start on the left, under the heading of their card.
- **How to be sure:** no small text sits alone on the right. On a wide screen it may share the row with the prices, and then it is on the right.
- [ ] Checked

### 25. Card titles on a phone

- **Why by hand:** spec 02.20, a screen
- **Do:** 1. On your phone open a rental, on Extras. 2. Look at Photos on Vehicle, and at Payments. 3. Open a new rental that is not paid yet, on Extras.
- **You should see:** Add-ons on its own row, its note under it, then the days and total. Additional drivers with its note under it. The same on Photos and Payments. On the new rental every add-on shows its full name, with the count and price under it.
- **How to be sure:** no small text sits beside a card's title, except a status like "Not verified".
- [ ] Checked

### 26. Pickup and drop-off on a phone

- **Why by hand:** spec 02.22, a screen
- **Do:** 1. On your phone open a rental, on When & where. 2. Read Pickup and Drop-off. 3. Tap the map's + and −.
- **You should see:** for each one the title, "At Northwind Downtown Depot", the address, then "Delivery fee: Free" (or "Collection fee: Free"), all starting on the left.
- **How to be sure:** both map buttons can be seen and tapped.
- [ ] Checked

### 27. The right side of the rental page on a computer

- **Why by hand:** spec 02.24, a screen
- **Do:** 1. On a computer open a rental. 2. On the right, click Management, Messages, Notifications, Activity and Trax.
- **You should see:** a line between the rental and the right side, from the top to the bottom, and a light tint to the right of it.
- **How to be sure:** the line does not move or go away when you change between the five.
- [ ] Checked

### 28. Notifications, Activity, Trax and the promo code on a phone

- **Why by hand:** spec 02.23 and 02.25, a screen
- **Do:** 1. On your phone open a rental. 2. In the bottom menu tap the bell, then the clock, then the sparkle. 3. On a rental that is not paid yet, open When & where and find Promo code.
- **You should see:** each notification in its own card; Activity in one white card per day; Trax with four questions, one per row; the promo code box under its title.
- **How to be sure:** nothing is cut off on the right, and the last row can be scrolled fully into view.
- [ ] Checked

### 29. Picking dates for a new rental on a phone

- **Why by hand:** spec 05, a screen
- **Do:** 1. On your phone tap the plus (Rental). 2. Tap Dates and times. 3. Scroll through the calendar and the times. 4. Tap "See … free cars". 5. Pick a car. 6. Tap "Continue to payment" and scroll to the end. Do not pay.
- **You should see:** the whole calendar and the times with nothing over them; the place and dates scroll away; after the button, the cars; "Continue to payment" at the bottom again. On the payment step, "Back" is fully visible under the small print.
- **How to be sure:** you can tap a day in the last week of the month without anything in the way.
- [ ] Checked

### 30. The filters of a new rental on a phone

- **Why by hand:** spec 05.8 and 05.9, a screen
- **Do:** 1. On your phone tap the plus (Rental), then Dates and times. 2. Scroll down slowly. 3. Under Cars, change Sort by, Type and Fuel.
- **You should see:** three named parts, Dates, Times and Cars, each clearly on its own; the four boxes under Cars fully in view.
- **How to be sure:** the list of cars changes with each choice, and "All types" and "All fuels" bring every car back.
- [ ] Checked

### 31. The payment bar on a computer

- **Why by hand:** spec 05.10, a screen
- **Do:** 1. On a computer open the booking site, Book a car, and pick dates. 2. Do the same in the portal with New rental.
- **You should see:** white space on the left of "4 cars are free here…" and on the right of "Continue to payment".
- **How to be sure:** the words start in line with the first car, and the button ends in line with the last one.
- [ ] Checked

### 32. The top card in Management on a phone

- **Why by hand:** spec 02.26, a screen
- **Do:** open a rental on your phone and tap the first icon after the arrow (Management).
- **You should see:** a small space under the title, and the thin line round the "Original booking" card on all four sides.
- **How to be sure:** the line at the top looks the same as the one at the bottom.
- [ ] Checked

### 33. New Rental's sides on a phone

- **Why by hand:** spec 02.27, a screen
- **Do:** on your phone open Rentals, then press New Rental. Pick dates and go on to the payment step.
- **You should see:** the title, the boxes and the button start at the same distance from the edge as on the Rentals page, and the cross is above the right end of the boxes.
- **How to be sure:** go back and forth between Rentals and New Rental: the left edge does not move.
- [ ] Checked
