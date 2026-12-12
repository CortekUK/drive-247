# feat-022 · Vehicles · before and after, 7 Dec 2026

Branch `hamza/feat-022/vehicle-fixes` (from `staging`). Nothing committed or pushed yet.
Every "after" marked **checked** was redone by hand in Chrome on localhost (staging data,
Hamza QA Three Cars, test car QAV 303). "Code only" means the change is in and type-checks,
but was not walked by hand. Issue numbers match `findings-7-dec.md`.

## Summary

| | Count |
|---|---|
| Fixed in the portal and checked in Chrome | 27 |
| Fixed in the portal, code only | 4 |
| Need a database change (waiting for OK to touch staging) | 13 |
| Need a booking-site change | 2 |
| Not changed, with the reason | 6 |

## Fixed in the portal

| # | Before | After | Where | Result |
|---|---|---|---|---|
| 15 | Sale dated 2020 (before purchase) or 2030 was saved | "That day hasn't come yet" for a future date; "That's before the car was acquired" for an early one; Retire button disabled | `tab-money.tsx` | **Checked** (2030 and 2020 both refused) |
| 17 | -500 sale price, -20 rate, -5 odometer silently became 0 or were ignored | The refusal message stays on screen after leaving the box, so the operator sees nothing was saved | `kit.tsx` `NumberInput` | **Checked** (rate -20) |
| 12 / 35 | $99,999,999 down payment saved; huge rate gave "numeric field overflow" | Every money box refuses above $9,999,999 with "Can't be more than …, so this wasn't saved" | `kit.tsx` | **Checked** (down payment; database confirmed nothing saved) |
| 35 | Finance start in 2035 saved; down payment counted as already paid | Start more than a year ahead, or before 1990, refused; nothing is "paid" before the contract starts | `tab-money.tsx` | **Checked** (2035 refused) |
| 20 | After a purchase-price change, or Undo retire, the page kept old numbers until a reload | The car, its P&L and the side card refresh straight away | `use-vehicle-record.ts`, `vehicle-detail-v2.tsx` | **Checked** ($25,000 updated totals, ledger and side card live) |
| 19 / 6 | $60/day with $5/week accepted silently | Red warning: a week cheaper than a day; a month cheaper than a week | `tab-rates.tsx` | **Checked** |
| 6 / 26 / 16 | Add form allowed $0 rates, all hire lengths off, week below day | Add form refuses: no rate entered, a switched-on length at $0, all lengths off, a week below a day, a month below a week | `client-schemas/vehicles/add-vehicle-dialog.ts` | **Checked** (empty rates, $30 week vs $60 day). All-lengths-off: code only |
| 37 | $99,999,999,999 day price saved | "That is more than $100,000 for one day" and Add stays off | `tab-addons.tsx` | **Checked** |
| 37 | The older per-day calendar (also used elsewhere) allowed $0 and any amount | Refuses $0 for "Set", anything over $100,000, and a Decrease that would end a day at $0 | `vehicles/vehicle-daily-pricing-calendar.tsx` | Code only |
| 36 | Per-car weekend/holiday override took -$5 or -150% | Refused if the day price would be $0 or less, or a fixed price over $100,000 | `tab-addons.tsx` `RuleRow` | Code only (staging has no rules on the test company) |
| 36 | Per-car extra price kept a minus sign | Negative or over $100,000 refused, with a message | `tab-addons.tsx` `ExtraPriceInput` | Code only |
| 38 | Service dated 2030, cost -$100, odometer -5, work of only spaces all saved | Each refused with its own sentence; Log stays off | `tab-upkeep.tsx` | **Checked** (all four) |
| 38 | (normal case) | A valid $80 oil change logs and posts | `tab-upkeep.tsx` | **Checked** |
| 43 | Removing a service record was one click | Asks "Remove it and its cost?" with Remove / Keep | `tab-upkeep.tsx` | **Checked** (asked, then removed) |
| 44 | "Next in 0 mi · at 22,000" with no odometer | "Due at X · add the odometer…" | `tab-upkeep.tsx` | Code only |
| 41 | Lockbox code "ab 1" saved | "Digits only, so this wasn't saved"; wrong length says "Your lockbox codes are 4 digits"; saved only when right | `tab-pickup.tsx` | **Checked** ("ab 1" and "12") |
| 41 | "Garaged in" saved spaces | Spaces save as empty | `tab-pickup.tsx`, `use-vehicle-record.ts` | Code only |
| 42 | Pill said "Set up" while lockbox was off for the fleet | Pill says "Off for the fleet" | `tab-pickup.tsx` | **Checked** (warning shown with lockbox on) |
| 30 | For a viewer, location cards looked clickable | Shown disabled like every other control | `kit.tsx` `OptionCard`, `tab-pickup.tsx` | Code only (viewer walk not redone) |
| 23 | Pause without a reason did nothing and said nothing | Hint under the box: "Say why first…" | `tab-availability.tsx` | **Checked** |
| 13 / 25 | VIN "abc" or 5 characters accepted | "A VIN is 17 letters and digits (no I, O or Q)", on the car page and the add form | `use-vehicle-record.ts`, add schema | **Checked** (both places) |
| 25 | VIN hint said "Never shown to a customer" (a visitor can read it via the API) | Says "Not shown on the booking site." | `tab-vehicle.tsx` | **Checked** |
| 24 / 7 | Make, model, colour, plate of only spaces passed the add form | Trimmed first, so "Make is required" shows | add schema | **Checked** (make) |
| — | Colour could be cleared on the car page | "Color" is required | `use-vehicle-record.ts` | Code only |
| 18 | Add refused a past inspection date; edit accepted it | Both accept it (and the car goes off the site, as before) | add schema | Code only |
| 29 | Add said "Gas/Color", car page "Petrol/Colour" | Car page says "Gas" and "Color" too (values stored unchanged) | `tab-vehicle.tsx` | **Checked** |
| 21 | A text file renamed .jpg saved as a broken photo; edit allowed 10 MB | Checks the file's first bytes (JPEG, PNG, WebP, GIF, HEIC); 5 MB everywhere | `kit.tsx` `looksLikeImage`, `use-vehicle-record.ts`, `add-vehicle-dialog-v2.tsx` | Code only (needs a file upload by hand) |
| 3 (wording) | Duplicate plate said the car "may still be in your fleet" | Says plates are unique across Drive247 and to contact support | `add-vehicle-dialog-v2.tsx` | Code only. The real fix is in the database (below) |

## Waiting for a database change on staging

These cannot be fixed in the screen alone, because a direct call skips the screen. They need one
migration, applied to **staging only**, announced in the group first. Not done yet.

| # | Problem | Planned fix |
|---|---|---|
| 14 | Selling counts the price twice ($22,000 behind instead of $2,000) | `dispose_vehicle` books the sale money as Revenue, not the loss as a cost |
| 15 / 17 | Sale date and price checked only in the screen | Same function refuses a future date, a date before acquisition, a negative price |
| 32 | Purchase → Lease removes the whole cost from the ledger | Acquisition posting and book cost handle Lease and Other |
| 1 / 40 | Viewer, ops and view-only manager can change prices and delete cars | Car update/delete policies check the role |
| 2 | Anyone can read every company's purchase and finance figures | Visitor read limited to booking-site columns |
| 3 / 8 | Plates unique across all companies; `nwd-2087 ` slips past | Unique per company, on the trimmed upper-case plate |
| 33 | A car can point at another company's pickup location | Trigger checks the location's company |
| 6 / 36 / 38 | Negative rates, overrides, service costs accepted | Check constraints of 0 or more |
| 34 / 4 | Delete on the old page fails on `vehicle_events`; also wipes links to bookings | Fix the foreign key; refuse delete while bookings exist |
| 11 | Same-day handover refused | Booking overlap treats end day as free from the return time |
| 9 | Closing one of two Active rentals frees the car | Status set from all open rentals |
| 5 | A new booking on a sold car is accepted | Refuse bookings on retired cars |

## Booking site (not in this branch yet)

| # | Problem |
|---|---|
| 5 | Checkout only checks "paused", so a sold car or one in repair can be booked through a direct link |
| 10 | Checkout marks the car "Rented" for a booking that may start weeks later |

## Not changed

| # | Why |
|---|---|
| 27 | The side card's warnings while loading are placeholder layout. Seen again today on QAV 303; worth a separate look, but by design. |
| 22 | "Cars on rent today" vs the list: needs a look at the chart's query, not part of today's car page fixes |
| 28 | Past dates in a blocked period: the check already refuses them; the date box itself moved the dates. Not reproduced today |
| 31 | "Open it" after adding: recheck on ray2 |
| 39 | No expenses on the new car page: a missing feature, for Ghulam to decide |
| 29 (part) | Success message still says "hire length" |

## Second pass: remaining edge cases (7 Dec, evening)

Rules were run through scripts against the real code (the Add form's schema, the car page's
field rules, the photo check) for 63 cases; screen behaviour was checked in Chrome.

### New bugs found and fixed in this pass

| Before | After | Where | Result |
|---|---|---|---|
| Add form: all three hire lengths off passed the Booking step; the save then failed and jumped back to Rates, where the switches aren't | Refused on the Booking step itself, message under "Book by the day" | add schema, `add-vehicle-dialog-v2.tsx` | Script: refused with the new message |
| A cheap weekly price was refused even with weekly hire switched off | Compared only when both lengths are offered | add schema | Script: accepted |
| The photo check let an MP4 video renamed .jpg through (HEIC check only looked for "ftyp") | Checks the HEIC/AVIF brand too | `kit.tsx` | Script: 10 of 10 cases right (text, empty, PDF, SVG, MP4 refused; JPEG, PNG, WebP, GIF, HEIC accepted) |
| A rate of 59.999 was taken and rounded by the database without a word | "Up to 2 decimal places, so this wasn't saved." on every money box; same for service cost, day price, old calendar | `kit.tsx`, `tab-upkeep.tsx`, `tab-addons.tsx`, old calendar | **Checked** (59.999 refused, 59.99 saved) |
| Car page took a daily rate up to $9,999,999; the Add form stops at $100,000 | Same caps as the Add form: day and week $100,000, month $1,000,000 | `tab-rates.tsx` | Code only (10,000,000 refused in Chrome before the change) |
| Weekend/holiday rule and extra price read "5abc" as 5, "1e3" as 13, "abc" as $0, and allowed a +10,000% surcharge | Numbers only, 2 decimals, surcharge up to 500% | `tab-addons.tsx` | Code only |
| Lockbox: with the company's code length left blank ("any length"), the new check still demanded 4 digits | Length enforced only when the company has set one; never over 20 | `tab-pickup.tsx` | Code only |
| Lockbox: switching off and on cleared the saved code, but the box kept showing the typed one | Box empties with the code | `tab-pickup.tsx` | **Checked** (box empty, database null) |
| Service odometer of 99,999,999,999 (database overflow) allowed | Refused over 2,000,000 | `tab-upkeep.tsx` | **Checked** (3,000,000 refused, 2,000,000 accepted) |
| Finance "a year ahead" limit worked in UTC, a day off in US evenings | Local date, like every other date | `tab-money.tsx` | Code only |

### Edge cases that already behaved right

| Case | Result |
|---|---|
| Add form: exactly $100,000/day, exactly $10,000,000 purchase | Accepted; one cent more refused |
| $0.01 daily rate; a week equal to a day; a month equal to a week | Accepted |
| Only monthly on, day and week $0 | Accepted |
| Past inspection date on the Add form | Accepted |
| VIN in lower case | Accepted, saved in capitals; with I/O/Q or 16/18 characters refused; spaces only saved as empty |
| Plate " nwd-2087 " on the car page | Saved as `NWD-2087`; spaces only refused |
| Colour cleared or spaces | Refused on both pages |
| Year 2027 accepted; 2028, 1899, 2022.5, empty refused | Right |
| Acquired today accepted, tomorrow refused | Right |
| "1e5" or 10,000,000 in a money box | Refused with a message (Chrome) |
| Lockbox "0042" | Saved as `0042`, leading zero kept (database checked) |
| Sale dated today, or on the acquisition day | Allowed (checks are strictly before / after) |
| "Due at 22,000 mi · add the odometer…" with a logged service and no odometer | Shown (Chrome) |
| QAV 303 after Purchase → Finance → Purchase and a logged-then-removed service | One $25,000 Acquisition line, nothing else (database checked) |
| Viewer: location cards | Real disabled buttons, greyed and not clickable (code read) |

### Still not checked by hand

- **Phone width (390px) with the new messages showing.** The Chrome window is maximized and would not resize. The sections fitted at 390px this afternoon, and the new messages wrap, but nobody has looked. Check on ray2 from a phone.

## Third pass: checked locally in Chrome (7 Dec, evening)

The items left over from the second pass, except the phone width.

| What | Result |
|---|---|
| Northwind weekend rule: "5abc", "1e3", 10000%, -100% (manager with vehicles editor) | All refused with the right message. Nothing saved; rule put back to Fleet rule |
| Extra price box with letters | Not tried: northwind has no extras |
| Manager with no vehicles permission | Sent to the Dashboard |
| Manager as editor | Can edit |
| Manager as viewer | Every control disabled, location cards included. No Add photo button |
| Viewer role | Same read-only flag as a viewer manager (code read) |
| Add form: all hire lengths off | Refused on the Booking step with the message |
| Add form: a text file named fake.jpg | "fake.jpg isn't an image." |
| Add form: plate NWD-2087 (already used) | The new duplicate message. Nothing left in storage |
| "Open it" | Goes to the existing car's page |
| Add form: QAV 505 saved | VIN stored in capitals, weekly and monthly off, one photo |
| Old per-day calendar: $0 (Set) | "A day price must be more than $0…", Apply off |
| Old calendar: 100001 | "That is more than $100,000 for one day…", Apply off |
| Old calendar: 59.999 | "Up to 2 decimal places.", Apply off |
| Old calendar: $60 | No message, Apply on |
| Old calendar: Decrease by $60 on a $60 day | "2026-12-10 would end at $0… nothing was saved." No row written |

The test company was switched to the old page for the calendar and switched back afterwards. QAV 505,
its photo, its ledger line and its event were removed.

## Test data

QAV 303 (`ac3adbb4-…`) is still on staging with its ledger lines, for the database checks. It is
removed when those are done. The $80 service logged today was removed again.

## Fourth pass: migration on staging, re-checked on merged code (7 Dec, night)

- Migration `20261207190000_vehicle_data_rules.sql` applied to staging (announced in the group).
- Staging merged in first (5 commits from Haris and Ghulam, no shared files). Everything below ran on that code.
- Evals: 23/23. Database rule tests: all pass (rolled back). Permission tests with real viewer,
  manager and ops sign-ins: 13/13.
- Booking site: checkout now refuses a car that is paused, retired or not Available/Rented, and no
  longer writes the car's status from the browser.
- Two screen fixes found: a retired car counted its sale twice (+$11,000), now −$7,000 on a $25,000
  car sold for $18,000; the finance hint no longer shows on a Purchase car.
- New-design portal re-checked: the extra price refuses "5abc" and 11.999, the day price refuses
  59.999, Money shows one Acquisition line of −$25,000 with no finance hint.
- Still open: a signed-in renter can read cost columns (needs a view); phone widths; booking
  checkout screens to be checked on ray2.
- Test data removed: QAV 404 and the "QA test child seat" extra. QAV 303 stays for the database checks.
- Later the same night, also on the new design: retiring QAV 303 at $18,000 shows Behind by $7,000,
  a +$18,000 Disposal line and a Retired card at −$7,000; Undo puts it back to Listed with one
  −$25,000 line. Adding a car with plate "qav 303 " is refused with "You already have a vehicle with
  plate 'QAV 303'. It's in your vehicles list."; "nwd-7408 " (another company's plate) saves as
  NWD-7408; editing that car to "qav 303" is refused with "You already have a car with plate QAV 303.
  It's back to NWD-7408." The test car was deleted afterwards.
- Small thing noticed: after Undo, the Retire form opens again with the old $18,000 still filled in.
- Phone width could not be checked locally (Chrome would not shrink the window). Check on a phone on ray2.
- Viewer screen (real sign-in, new design): every field on the car page is read-only, typing changes
  nothing (the model stayed "Fix QA" in the database), and Money has no Retire section. The test
  viewer could not be deleted because its sign-in is in the audit log, so it is blocked from signing in instead.
- Found and fixed: the new-design booking site has its own checkout (`northwind-site/lib/booking/create-booking.ts`)
  that only refused paused cars. It now uses the same `isVehicleBookable` rule. A car set to
  "In Service" disappears from the fleet page. Not yet seen in a browser: the final "Book" press on a
  car that went out of service mid-booking (needs a renter with a verified ID). Check on ray2.

## Fifth pass: on ray2 (7 Dec, night, commit 468a95cb)

On hamza-qa-three-cars.portal.ray2.drive-247.com and hamza-qa-three-cars.ray2.drive-247.com:

- Extra price refuses "5abc" and "-5" ("Numbers only, up to 2 decimal places, so this wasn't saved."); day price refuses 59.999.
- Retire QAV 303 at $18,000: Disposal +$18,000, Behind by $7,000, Retired card −$7,000. Undo puts it back to Listed with one −$25,000 line.
- A car added with plate " nwd-7408 " is stored as NWD-7408; changing it to "qav 303" is refused with
  "You already have a car with plate QAV 303. It's back to NWD-7408."
- A car set to "In Service" does not show on the booking site's fleet page.
- Not done on ray2: the viewer screen (needs Hamza to sign in as a test viewer; done locally),
  the add-car wizard's duplicate message (done locally), the final Book press on a car that went out
  of service mid-booking (needs a verified renter), and phone width.
- Test data removed. QAV 303 is back to Available.

### Edge cases, ray2 (7 Dec, late)

- Checkout rule against staging, read the way a visitor's browser reads it: Available, Rented and
  lowercase "available" are bookable; In Service, Repair, blank status, paused, retired and a deleted
  car are refused (9/9). Fixed while testing: the rule was case-sensitive, so a lowercase status the
  fleet list shows would have been refused at checkout. Not covered: the Book button itself (needs a
  verified renter).
- Add-car form on ray2: blank and spaces-only plates refused ("Registration number is required");
  " qav 303 " refused with the duplicate message; "nwd-7408" saved as NWD-7408; a daily rate of -5
  refused. Small finding: a monthly rate of 1000.555 is not refused there, it is stored as 1000.56
  (the car's edit page refuses three decimals).
- Viewer on ray2 (real sign-in): no Add Vehicle button; no editable field on any of the nine car
  sections; Money has no Retire section; typing a new daily rate and clicking "Weekly hire" changed
  nothing in the database. The test viewer is blocked from signing in; test car removed.

### Sixth pass, ray2 (7 Dec, night)

- Add-car form: money now refuses more than 2 decimals ("Use at most 2 decimal places") on the
  rates, purchase price, contract total, pre-authorization and excess mileage rate. 1000.555 and
  10.001 refused; 1000.56, 19.99, 1234.5 accepted. Fixes the 1000.555 finding above.
- Lease/Finance on QAV 303: Purchase shows the $25,000 cost. Lease with no contract figures shows $0
  (by design: a lease costs its contract). $2,000 upfront + $500 x 24 months shows $14,000 and the
  hint "$14,000 over the contract · $2,000 paid so far (0 of 24 months)". Back to Purchase: $25,000,
  hint gone.
- Retire form: a future date is refused ("That day hasn't come yet..."); an upcoming booking and a
  car out on hire each block Retire with their own message. Found and fixed: typing -500 in Sale
  proceeds showed the refusal but kept $0, and Retire went ahead with a $0 sale. The Retire button
  now stays off while that refusal shows (to recheck on ray2 after this push).
- Deleting a car that has a booking, as the head admin: refused with "This car has 1 booking(s), so
  it can't be deleted. Retire it instead: its bookings keep their car." (No Delete button on the new
  car page.)
- Real sign-ins on ray2: manager with Vehicles = editor sees Add Vehicle, edits, and a daily-rate
  change saved; manager with Vehicles = viewer sees no Add Vehicle, no editable field, no Retire, and
  the database refuses a real change ("You can view this car but not change it..."); ops sees Add
  Vehicle, every field editable, and Retire. Test logins removed afterwards.
- Seen while testing: the first-rental tour forces new staff back to the dashboard and re-syncs
  itself as "required" after being dismissed in the browser.
- Still open: renters can read a car's cost columns (needs a staging migration; not applied); the
  Book press on a car that went out of service mid-booking; phone width.

### Last checks, ray2 (7 Dec, night), after dfa3d728 deployed

- Book press on a car that went out of service mid-booking: as a guest renter on the ray2 booking
  site, filled every step for QAV 303, then set the car to In Service and pressed "Continue to
  payment, $60.00". The page showed "This vehicle is not bookable right now. Please choose another
  from the fleet." No rental was saved. Small note: the renter's customer record is saved before this
  check runs, so a refused booking still leaves a customer row (test row removed).
- Retire fix live: typing -500 in Sale proceeds shows "Can't be less than 0, so this wasn't saved."
  and the Retire button is off; typing 18000 turns it back on.
- Phone width (375 px, built-in browser): booking site fleet page, car card and all four booking
  steps; portal vehicles list, car Money page and the Retire form. Nothing wider than the screen, no
  sideways scroll.
- Still open: renters can read a car's cost columns (needs a staging migration; the group must be
  told first).
- Add-car form on ray2, typed by hand: purchase price 15000.555, monthly rate 1000.555 and
  pre-authorization 250.125 each show "Use at most 2 decimal places" and the form will not move on;
  15000.55 is accepted. Nothing was saved.
- Cost columns, checked on staging: a visitor with no login is refused the cost columns. A signed-in
  renter can read the purchase price of every car at their own company (9 of 9 in the test), none at
  other companies. Still to fix; needs a staging migration and the group's OK.
- Fixed and checked on ray2 (76edfdcc): checkout now checks the car before saving the customer. The
  out-of-service booking above, run again as a guest, shows the same refusal and leaves no customer
  and no rental.
- For Ghulam, at the pull request: the renter cost-column gap is left open on purpose. The fix
  changes the shared staging database and about 31 portal and admin files that read cost columns.
