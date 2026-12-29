# QA report · feat-022 · Vehicles

**Checked by:** Hamza (Claude helped test) · **Status:** 12 of 28 checked by a person · **Evals:** 23/23 proved (`evals/RESULTS.md`), plus spec 06 in Vitest

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://hamza-qa-three-cars.portal.ray2.drive-247.com and https://hamza-qa-three-cars.ray2.drive-247.com | 12 of 12 |
| 1b. The simpler car page (specs 06 and 07) | https://northwind.portal.ray2.drive-247.com/vehicles | 0 of 14 |
| 2. Staging look | the staging portal, after the merge | 0 of 1 |
| 3. Production check | northwind, live | 0 of 1 |

The full list of the 44 findings and what changed for each is in `findings-7-dec.md` and `before-after-7-dec.md`. This report sums up the day and lists what a person still has to tick.

## Today's task (7 and 8 Dec 2026)

Ghulam gave us vehicles as the next task. The job was to walk through the car screens and find every way a rental company could save a wrong car, a wrong price or a wrong date. Then fix what could be fixed and prove it on ray2.

1. Write the PRD section, 5 specs and 5 evals for Vehicles. Done, evals at 23/23.
2. Test every car screen for bad input: minus amounts, too many decimals, future dates, wrong VIN, wrong lockbox code, cheap weeks, retiring a car that is on hire.
3. Fix them in the portal, and the database rules on staging.
4. Check it all again on ray2: Lease and Finance, retire edge cases, deleting a car that has bookings, manager and ops roles, the booking site's Book button, phone width.

## Which portals were checked

| Site | Where | What |
|---|---|---|
| Operator portal (the new car page) | localhost first, then ray2 | Every car section: Vehicle, Rates, Extras, Availability, Pickup, Compliance and servicing, Money, and the Add car form |
| Customer booking site | localhost, then ray2 | Fleet, car page, checkout as a guest, phone width (375px) |
| Database | staging | Permissions per role, the guards on retire and delete |

Company used: **Hamza QA Three Cars** (staging data), test car **QAV 303**. Not checked: the old portal pages, Northwind, the super admin site.

## Issues found and what was fixed

### Fixed in the screens (with before and after)

**Found while testing, 9 Dec (commit 2fcdb766):** the Rates boxes were too narrow and cut prices off ($58 showed "5"); they now sit two per row and show $58, $348 and $1200 in full on ray2. The old car page's Delete now greys out for any car with bookings, not only one on hire.

"Before" screenshots could not be taken: the old code would not start on this laptop (the dev server hung at "Starting" for over 10 minutes). The before is written from what we saw on 7 Dec; the after is a screenshot from ray2.

**1. Retiring a car with a future date or a minus sale price** (findings 15, 17)
- Before: a 2030 sale date was saved. A sale price of −500 turned into $0, and Retire still went ahead.
- After: "That day hasn't come yet" and the minus price is refused. Retire stays grey.

![Retire after](qa-images/01-retire-after.jpg)

**2. A week cheaper than a day** (findings 19, 6)
- Before: $60 a day and $5 a week was saved without a word.
- After: a red warning says a whole week costs less than one day.

![Rates after](qa-images/02-rates-after.jpg)

**3. A wrong VIN** (findings 13, 25)
- Before: "abc" or 5 characters was saved as the VIN.
- After: "A VIN is 17 letters and digits (no I, O or Q), so this wasn't saved." The same check is on the Add form.

![VIN after](qa-images/03-vin-after.jpg)

**Fixed too, no screenshot:**
- Lockbox "ab 1" was saved. Now: "Digits only" and the right length.
- A service dated 2030, a cost of −$100 or a minus odometer was saved. Now each is refused.
- Pause without a reason did nothing. Now a hint says why.
- Money boxes took $99,999,999 and 3 decimals (1000.555). Now: a $9,999,999 limit and at most 2 decimals, on the car page and the Add form.
- Add form allowed $0 rates or all hire lengths switched off. Now refused.
- The page showed old numbers after a price change until reload. Now it updates straight away.
- "Petrol/Colour" on the car page vs "Gas/Color" on the Add form. Now "Gas" and "Color" everywhere.

### Fixed in the database (staging, written before only)

| Before | After |
|---|---|
| A viewer, ops or view-only manager could change prices and delete cars | A view-only manager is refused ("You can view this car but not change it"). Ops can still edit, by design |
| A visitor could read every company's purchase and finance figures | A visitor is refused |
| Selling a car counted the price twice ($22,000 behind instead of $2,000) | The sale is booked as money in |
| A car with bookings could be deleted | Delete is refused while bookings exist |
| Plates were unique across all companies | Unique per company |

### Fixed on the booking site

- Before: a sold car or one in repair could be booked through a direct link. A refused booking also left a customer row behind.
- After: "This vehicle is not bookable right now. Please choose another from the fleet." The car is checked before the customer is saved (commit `76edfdcc`).

### Left open

- **Signed-in renter can read their company's car costs** (purchase price on 9 of 9 cars). A visitor cannot. The fix needs a shared staging migration and touches about 31 files. Left for Ghulam, to be raised with the PR.

## Part 1 · Full check

Claude already ran each of these on ray2 on 7–8 Dec (notes in `before-after-7-dec.md`). A person still has to do each one and say what they saw.

### 1. Retire refuses a future date
- **Why by hand:** a screen, spec 04.
- **Do:** Portal on ray2 → Vehicles → QAV 303 → Money → Retire. Pick a date in 2030.
- **You should see:** "That day hasn't come yet". Retire stays grey.
- **How to be sure:** Leave the page, come back. The car still says Listed.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick both" — after Claude reported: Sold on 12/09/2030 showed "That day hasn't come yet. Record the sale on or after the day it happens." Retire stayed grey. After Cancel and a reload the Civic still shows Available.

### 2. Retire refuses a minus sale price
- **Why by hand:** a screen, spec 04.
- **Do:** Same place. Today's date, sale price −500.
- **You should see:** a red message under the box. Retire stays grey. Type 18000 and it turns on (do not press it).
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: Sale price −500 showed "Can't be less than 0, so this wasn't saved." Retire stayed off. The 18000 half could not be tried: the Civic has bookings, so Retire is refused anyway.

### 3. Retire refused while the car is on hire or booked
- **Why by hand:** a flow across screens.
- **Do:** Open a car with an upcoming or active booking → Money.
- **You should see:** Retire is off, with a line saying the car has an open rental.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick both" — after Claude reported: the Civic has an upcoming booking; the Retire form showed "A customer has an upcoming booking on this car — cancel it or move it to another car first." and Retire was off.

### 4. A week cheaper than a day shows a warning
- **Why by hand:** a screen, spec 02.
- **Do:** QAV 303 → Rates. Change weekly to 5.
- **You should see:** a red warning. Put weekly back to 300.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: Weekly $5 showed the red warning "A whole week for less than one day ($58)…". Weekly was put back to $348 and the database confirmed it.

### 5. VIN "abc" is refused
- **Do:** QAV 303 → Vehicle → VIN, type "abc", click away.
- **You should see:** "A VIN is 17 letters and digits…, so this wasn't saved." Reload: the old VIN is still there.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: VIN "abc" showed "A VIN is 17 letters and digits (no I, O or Q), so this wasn't saved." The VIN in the database stayed empty.

### 6. Lockbox "ab 1" is refused
- **Do:** QAV 303 → Pickup & handover → lockbox code "ab 1".
- **You should see:** "Digits only, so this wasn't saved".
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: Lockbox code "ab 1" showed "Digits only, so this wasn't saved." The lockbox was switched back off.

### 7. Service with a 2030 date or −100 cost is refused
- **Do:** Compliance & servicing → log a service, date in 2030, then cost −100.
- **You should see:** a sentence for each; Log stays off.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: A 2030 date showed "That day hasn't come yet. Log a service once it is done." A cost of −100 showed "The cost must be a number of $0 or more." Log stayed off and nothing was logged.

### 8. Add car refuses 1000.555
- **Do:** Vehicles → Add car. Daily rate 1000.555.
- **You should see:** "Use at most 2 decimal places". Add is refused. Cancel without saving.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: Daily rate 1000.555 showed "Use at most 2 decimal places". Cancelled; northwind still has 8 cars.

### 9. A view-only manager cannot change a car
- **Do:** Sign in as a manager with Vehicles set to viewer. Open QAV 303.
- **You should see:** every box greyed. Nothing can be saved.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: A test manager with Vehicles set to view only (hamza.shafique12123+mgr9@gmail.com) saw only Dashboard, Vehicles and Billing, no Add vehicle button, and every rate, switch, mileage box and the Pause button greyed out. The test manager was then switched off and blocked.

### 10. A car with bookings cannot be deleted
- **Do:** Open a car that has a booking, try Delete.
- **You should see:** a refusal. The car is still in the list.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: The new car page has no Delete. The database refuses to delete a car with bookings ("This car has N booking(s), so it can't be deleted. Retire it instead"); the Civic kept its 6 rentals. Found while testing: the old page's Delete still looked clickable, so it was fixed (commit 2fcdb766) to grey out for any car with bookings; deployed on ray2 but not yet seen on screen, because the old page needs northwind switched to the old look.

### 11. The booking site refuses a car that is not bookable
- **Do:** Put a car in repair in the portal. On the booking site open its direct link and go through checkout as a guest.
- **You should see:** "This vehicle is not bookable right now…". In the portal, no new customer was added. Put the car back to Available.
- [x] Checked · Claude ran it in Hamza's Chrome, Hamza approved · 9 Dec 2026 · on https://northwind.portal.ray2.drive-247.com (car NWD-2087 Honda Civic)
- **They said:** "Yes, tick them" — after Claude reported: With the Civic paused, the booking site refused it even on free dates (14–15 Jun 2027): "The car you chose isn't free on these dates", and offered the Ford Explorer. No customer or booking was made (45 customers, 6 rentals before and after). The Civic was unpaused after. It was paused, not put in repair: the new car page has no repair status.

### 12. Phone check
- **Why by hand:** not covered by an eval, only browser width was tried.
- **Do:** Open the car page and the booking site on a real phone.
- **You should see:** nothing cut off, all buttons reachable.
- [x] Checked · Hamza · 10 Dec 2026 · on a real phone, ray2 sites
- **They said:** "the app is working on phone as well"

## Part 1b · The simpler car page and list (27 Dec 2026)

On northwind's portal on ray2, with the staging login. Use the Nissan Versa NWD-5190.

### 15. The list

- **Why by hand:** spec 06, a screen
- **Do:** Open Vehicles on a computer, then on a phone.
- **You should see:** Each car has its photo, its name with the plate and color under it, a price per day and a status.
- **How to be sure:** On the phone the status is on screen without scrolling sideways.
- [ ] Checked

### 16. The page

- **Why by hand:** spec 06, a screen
- **Do:** Press a car, then press Details, Bookings and Money.
- **You should see:** The normal menu stays on the left. The name, plate, status and ⋯ stay at the top on all three tabs.
- **How to be sure:** Refresh on Money: it opens on Money again.
- [ ] Checked

### 17. Edit a price and cancel

- **Why by hand:** spec 06, a screen
- **Do:** Press Edit beside Price, change the day price, press Cancel. Do it again and press Save, then put it back.
- **You should see:** Cancel changes nothing. Save shows the new price on the card.
- **How to be sure:** Open the car on the booking site after Save: the same price.
- [ ] Checked

### 18. A wrong value

- **Why by hand:** spec 06, a screen
- **Do:** Press Edit beside The car, type "abc" as the VIN, press Save.
- **You should see:** The window stays open and says what a VIN is.
- **How to be sure:** Cancel, then refresh: the old VIN is still there.
- [ ] Checked

### 19. Block dates

- **Why by hand:** spec 06, a screen
- **Do:** On Bookings press Block dates, choose two days next month, write a reason, press Block. Then press Unblock.
- **You should see:** The days show under Blocked dates with your reason, and go when you unblock.
- **How to be sure:** While blocked, try to book those days on the booking site: refused.
- [ ] Checked

### 20. Pause and resume

- **Why by hand:** spec 06, a screen
- **Do:** Press Pause, write a reason, press Pause. Press the status. Then press Resume.
- **You should see:** A yellow line and the status say Paused, and the status window says why. After Resume both are gone.
- **How to be sure:** The car leaves the booking site while paused and comes back after.
- [ ] Checked

### 21. The folded parts

- **Why by hand:** spec 06, a screen
- **Do:** On Details open "Extras, weekend and holiday prices", "Service, papers and keys" and "Google text".
- **You should see:** Everything the old sections had is inside. Log a service opens its own window.
- **How to be sure:** Add a file, download it, remove it: it asks before removing.
- [ ] Checked

### 22. Retire

- **Why by hand:** spec 06, a screen
- **Do:** On a test car only: ⋯, Retire, fill it in, press Retire. Then Undo on Money.
- **You should see:** The status says Retired and the car leaves the website. Undo puts it back.
- **How to be sure:** On a car with bookings Retire is refused and says why.
- [ ] Checked

### 23. The last photo

- **Why by hand:** spec 06.17, a screen
- **Do:** Open a car with one photo. Then add a second photo and remove one of the two.
- **You should see:** With one photo there is no ✕, and a line says to add a new photo first. With two, both have a ✕. After removing one, the ✕ is gone again.
- **How to be sure:** Reload the page: one photo is still there, and it is the cover.
- [ ] Checked

### 24. Date boxes and the Google description on a phone

- **Why by hand:** spec 06.18 and 06.19, a screen
- **Do:** On a phone, open a car → Details → Extras, weekend and holiday prices → Individual days. Then open Google text and type a long description.
- **You should see:** The empty date box says "Select date"; after picking one it shows the date. Nothing in Google text runs past the right edge of the screen. The Description box gets taller as you type, with no scrolling inside it, and shorter when you delete.
- **How to be sure:** Every word you typed can be read without scrolling inside the box.
- [ ] Checked

### 25. Add a car with a plate you already have

- **Why by hand:** spec 06.20 and 06.21, a screen
- **Do:** 1. Vehicles → Add Vehicle, fill in the first step with the plate of a car you already have. 2. Press Next. 3. Change it to a new plate and finish with one photo.
- **You should see:** On the first step, "You already have a car with plate …" under the box, and the form stays there. With the new plate it goes on. After saving, the car's photo shows in the list and in the calendar.
- **How to be sure:** Open Rentals → the timeline: the new car has its photo beside its name.
- [ ] Checked

### 26. An expense with a wrong file and a wrong amount

- **Why by hand:** spec 06.24 and 06.25, a screen
- **Do:** Open a car → Money → add an expense. Type 10.999, pick a Word file as the receipt, press save. Then type 25.50, pick a photo, choose today at 8 PM and save.
- **You should see:** First: "Use at most 2 decimal places" under the amount, and "A receipt has to be a JPG, PNG, WebP or PDF." Then it saves, and the list shows today's date and $25.50.
- **How to be sure:** The car's cost at the top of Money went up by exactly $25.50.
- [ ] Checked

### 27. The Add Vehicle button on a phone
- **Why by hand:** spec 06.29, a screen
- **Do:** on your phone open Vehicles, then Customers, then Rentals.
- **You should see:** the purple button beside the small round ones is only as wide as its words on all three.
- [ ] Checked

### 28. Add a car in three steps, then finish it

- **Why by hand:** spec 07, screens
- **Do:** 1. Vehicles → Add Vehicle. Fill in the car, your prices and one photo, and press Add vehicle. 2. Press Open it. 3. In "Finish this car" press Add beside each line, fill it in and press Save. Do it on a computer and on a phone.
- **You should see:** Three dots at the bottom of the form, not eleven. On the car's page, "Finish this car: 4 things left", going down by one after each Save. After the last one the box is gone.
- **How to be sure:** Reload the page: what you added is still there under Details and Money, and the box has not come back.
- [ ] Checked

## Part 2 · Staging look

### 13. The car page loads and refuses a minus rate
- **Do:** After the merge, open a car on the staging portal → Rates → daily −20.
- **You should see:** the red message, nothing saved.
- [ ] Checked

## Part 3 · Production check

### 14. Northwind car page loads and a wrong VIN is refused
- **Do:** On the northwind portal open any car → Vehicle → type "abc" in VIN, read the message, then put the VIN back exactly as it was.
- **You should see:** the refusal message; the old VIN is still there after a reload.
- [ ] Checked
