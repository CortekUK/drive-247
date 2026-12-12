# feat-022 · Vehicles · edge-case findings, 7 Dec 2026

Tested against staging, signed in as real users (Hamza QA Three Cars head admin, a northwind
viewer). Every test car, photo, rental and customer was removed afterwards; database tests ran inside rolled-back blocks.

## Serious

1. **A viewer can change a car's prices and delete cars.** The database lets every staff role
   (viewer, ops) update and delete any car in their company. The portal hides the buttons, but a
   direct call works. Tested: a northwind viewer set a car's daily rate to $1, then deleted it.
2. **Any logged-in user, and any visitor, can read every company's purchase prices and finance
   details.** Signed in as Hamza QA Three Cars, I read northwind's cars with their purchase
   prices ($20,400, $44,600). The public "bookable cars" rule exposes every column except the few
   that are locked (lockbox code is protected).
3. **A plate number is unique across all companies, not per company.** Hamza QA Three Cars
   cannot add plate `NWD-2087` because northwind has it. The error says the car "may still be in
   your fleet", which is wrong and also tells them another company owns that plate. Two states can
   issue the same plate text, so a real operator can be refused a real car.
4. **Deleting a car (old page) wipes its links to past and future bookings.** Its closed and
   pending rentals keep existing but lose their car; payments, invoices and ledger lines lose it
   too; P&L lines, expenses, photos and service records are deleted outright. Only an Active
   rental blocks the delete; a future Pending booking does not.

## Medium

5. **A sold car can still be booked.** Selling a car leaves its future Pending bookings in place,
   and a new booking on a sold car is accepted by the database. The booking site checkout only
   checks "paused", so a direct checkout link to a sold car or a car in repair still works.
6. **Negative and zero rates are accepted.** The database took a daily rate of -$50 and a weekly
   rate of -$1. The form allows $0, so a car can be listed free. No check that a week costs more
   than a day.
7. **A blank plate can be saved.** A plate of only spaces passes the form, is trimmed to empty,
   and saved.
8. **Near-duplicate plates.** `nwd-2087` and `NWD-2087 ` (trailing space) are accepted next to
   `NWD-2087`. The portal form uppercases and trims, but other entry points (API, imports) don't.
9. **Closing one rental frees the car while another is still Active.** With two Active rentals on
   one car, closing one sets the car to Available.
10. **The booking site marks a car "Rented" at checkout**, for a booking that may start weeks
    later.

## Small

11. **A same-day handover is refused.** A rental ending 5 March blocks one starting 5 March, so a
    morning return and an afternoon pickup can't both be booked.
12. **An absurd rate gives a database error** ("numeric field overflow") rather than a plain
    message. Year 3000 is caught by the form, not by the database.
13. **VIN** says "17 characters" but any length is accepted.


## Operator portal, by hand (7 Dec, afternoon)

Walked as the Hamza QA Three Cars head admin on localhost (staging data), plus a northwind viewer.
One test car, QAV 101, bought for $20,000.

### Serious

14. **Selling a car counts its price twice.** QAV 101 cost $20,000. Sold for $18,000, the page
    says **$22,000 behind**; it should say $2,000. Sold for $0, it says **$40,000 behind**; it
    should say $20,000. The sale writes a "Disposal" cost line for the loss, on top of the
    purchase line that is already a cost. The "Retired" card lower on the same page shows the
    right figure (-$20,000), so the page contradicts itself. This is the known "$22k" bug, now
    with its cause.
15. **A sale date is not checked.** A car bought on 7 Dec 2026 was retired as sold on 1 Jan 2020
    (six years before it was bought), and another time as sold on 1 June 2030. Both were saved.
    The loss line in the ledger is dated 2020.

### Medium

16. **All three hire lengths can be switched off and the car still saves as Available**, shown on
    the website in the database (it can never be booked, but nothing tells the operator).
17. **A negative sale price silently becomes $0.** Typing -500 saved $0 with no message. The same
    happens with a negative rate (-20 goes back to 0) and a negative odometer (ignored).
18. **The add form and the edit page disagree on a past inspection date.** Add refuses it; edit
    accepts it (and correctly takes the car off the site).
19. **A weekly rate below the daily rate is accepted.** $60/day with $5/week shows "$1/day ·
    99% off" as a hint, and the car goes live on the booking site at that price.
20. **The screen does not refresh after a money change.** After changing the purchase price, and
    after Undo on a retired car, the page kept the old numbers (and still said "Retired") until
    a reload. The database was right each time.
21. **A text file named .jpg is accepted as a photo** and saved broken. Real .txt files and files
    over 5 MB are refused.
22. **"Cars on rent today" disagrees with the list.** Northwind: the chart says 7 of 8, the list
    shows 6 Rented, 1 Paused, 1 Available.
23. **Pause without a reason does nothing and says nothing.** The button looks pressed; no
    message, no pause. With a reason it works.

### Small

24. **Make, model and colour accept only spaces** in the add form. A spaces-only plate passes the
    form and is stored blank (see 7).
25. **A 5-character VIN is accepted**, and the edit page says the VIN is "Never shown to a
    customer" though a visitor can read it through the API.
26. **"Price must be positive" shows, yet $0 is allowed.** $0/day, $5/week, $1/month are
    accepted with no warning.
27. **While a car loads, the side card shows made-up warnings** ("Inspection expired, ran out 126
    days ago", "Registration expired") as clickable buttons, for a car that has none.
28. **Typing past dates into a blocked period** turned them into 11–12 Dec and added nothing.
29. **Wording:** the add form says "Gas" and "Color", the car page "Petrol" and "Colour"; the
    success message says "hire length".
30. **For a viewer, Pickup's location cards look clickable.** Clicking does nothing (the code
    guards it), but they are not shown as disabled like every other control.
31. **"Open it" after adding a car** closed the box without opening the car (once; may be local
    slowness, recheck on ray2).

### Remaining gaps, checked the same afternoon

Second test car QAV 202 ($20,000), the northwind manager account at each permission level, and
the old car page (my test company switched to the old design for ten minutes, then back).

**Serious**

32. **Switching a car to Lease removes its whole cost from the ledger.** Purchase → Lease left the
    car with no P&L lines at all, so it shows as costing nothing, while the same screen says
    "$20,400 over the contract".
33. **A car can be pointed at another company's pickup location.** Hamza QA Three Cars set its car
    to a northwind location through a direct call, and it saved. The portal only lists your own
    locations; the database does not check.
34. **Delete on the old car page is broken.** It fails with a raw database error ("insert or update
    on table vehicle_events violates foreign key constraint…"), the dialog stays open, and nothing
    is deleted. It also offered Delete with a customer booked for February and did not mention it.
    The new page has no delete at all, so today an operator cannot delete a car anywhere.

**Medium**

35. **Finance dates and amounts are not checked.** A finance start in 2035 (car acquired 2026) and
    a $99,999,999 down payment were saved; the ledger line moved to 2035 at $100,019,399, and the
    screen counted the down payment as already paid. A negative term or monthly payment silently
    reverts.
36. **Per-car weekend/holiday overrides take negatives.** The database accepts a -$5 fixed price
    and a -150% surcharge (a negative day price); the screen has no check either. Per-car extra
    prices keep a minus sign too (checked in code only: staging has no extras to try it on).
37. **A huge day price is accepted.** $99,999,999,999 for 20 Dec saved with no warning.
38. **The service log takes anything.** Saved: a service dated 1 Jan 2030, no work described
    (spaces), cost -$100, odometer -5 (shown as "5 mi"). The negative one never reaches the ledger
    but still lowers the total on screen ("-$20 across 2"). A normal $80 service posts to the
    ledger, and removing it takes the line away again.
39. **There is no way to record an expense on the new car page.** Only the old page has expenses.
40. **A view-only manager can still write to cars through the database** (same cause as 1).

**Small**

41. **The lockbox code is free text**: "ab 1" (letters and a space) was saved, with no check
    against the company's code length. "Garaged in" saves spaces only.
42. **The lockbox shows "Set up"** while lockbox handover is switched off for the whole company
    (the warning above it does say so).
43. **Removing a service record is one click**, with no confirmation.
44. **"Next in 0 mi · at 22,000"** shows for a car with no odometer reading.

### Worked correctly (portal)

- Finance math: $2,000 + 36 × $400 + $5,000 balloon = $21,400, shown and booked to the cent;
  "$2,400 paid so far (1 of 36 months)" is right for a 1 Nov start.
- Day prices refuse a past day, letters, and $0.
- A manager with no permissions is sent to the Dashboard; with vehicles "viewer" every field is
  disabled; with "editor" they get Add Vehicle and can edit.

- Blank make or plate on the edit page is refused; a duplicate plate gets a clear message.
- A description containing HTML is shown as plain text.
- Daily hire on with $0 keeps the car hidden from the site.
- A blocked period ending before it starts is refused. Pause with a reason, and Resume, work.
- Retire is blocked while a customer has an upcoming booking, with a clear message.
- Undo retire puts the car back to Available and removes the sale line.
- A retired car is no longer readable by a visitor.
- A viewer sees no Add button, and every field and switch on the car page is disabled.
- Files over 5 MB and non-image files are refused as photos.
- On a 390px phone screen, the car list and all nine sections of the car page fit with no sideways scrolling.

## Worked correctly (database)

- A company cannot add a car into another company (refused).
- Overlapping bookings on one car are refused; a booking ending before it starts is refused.
- Lockbox code is not readable by visitors.
- Cars become Rented when a rental goes Active, and Available when it closes (single rental).
