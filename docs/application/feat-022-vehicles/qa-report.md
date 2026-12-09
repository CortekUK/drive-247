# QA report · feat-022 · Vehicles

**Checked by:** Hamza (Claude helped test) · **Status:** 2 of 14 checked by a person · **Evals:** 23/23 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://hamza-qa-three-cars.portal.ray2.drive-247.com and https://hamza-qa-three-cars.ray2.drive-247.com | 2 of 12 |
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
- Not tested on a real phone, only at phone width in a browser.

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
- [ ] Checked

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
- [ ] Checked

### 5. VIN "abc" is refused
- **Do:** QAV 303 → Vehicle → VIN, type "abc", click away.
- **You should see:** "A VIN is 17 letters and digits…, so this wasn't saved." Reload: the old VIN is still there.
- [ ] Checked

### 6. Lockbox "ab 1" is refused
- **Do:** QAV 303 → Pickup & handover → lockbox code "ab 1".
- **You should see:** "Digits only, so this wasn't saved".
- [ ] Checked

### 7. Service with a 2030 date or −100 cost is refused
- **Do:** Compliance & servicing → log a service, date in 2030, then cost −100.
- **You should see:** a sentence for each; Log stays off.
- [ ] Checked

### 8. Add car refuses 1000.555
- **Do:** Vehicles → Add car. Daily rate 1000.555.
- **You should see:** "Use at most 2 decimal places". Add is refused. Cancel without saving.
- [ ] Checked

### 9. A view-only manager cannot change a car
- **Do:** Sign in as a manager with Vehicles set to viewer. Open QAV 303.
- **You should see:** every box greyed. Nothing can be saved.
- [ ] Checked

### 10. A car with bookings cannot be deleted
- **Do:** Open a car that has a booking, try Delete.
- **You should see:** a refusal. The car is still in the list.
- [ ] Checked

### 11. The booking site refuses a car that is not bookable
- **Do:** Put a car in repair in the portal. On the booking site open its direct link and go through checkout as a guest.
- **You should see:** "This vehicle is not bookable right now…". In the portal, no new customer was added. Put the car back to Available.
- [ ] Checked

### 12. Phone check
- **Why by hand:** not covered by an eval, only browser width was tried.
- **Do:** Open the car page and the booking site on a real phone.
- **You should see:** nothing cut off, all buttons reachable.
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
