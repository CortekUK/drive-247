# Spec 06 · The simpler car page and list

**Feature:** feat-022 · Vehicles · **PRD stories:** 3, 4, 7, 8, 12 · **Status:** Built

## What this covers
The page of one car in the portal, and the rows of the Vehicles list. Approved by Hamza on 27 Dec 2026 from a drawing, in the shape Ghulam liked for the customer page (feat-024 spec 10). It replaces nine sections in a side menu of their own, and a right-hand column, with one page and three tabs. What may be saved, retiring (spec 04) and bookings (spec 05) follow the same rules as before.

## Behaviour
- **06.1** The portal's normal side menu and top bar stay on screen on a car's page. There is no section menu, right-hand column or bottom bar of its own.
- **06.2** The page has three tabs: Details, Bookings and Money. It opens on Details.
- **06.3** The top is the same on every tab: a back arrow to Vehicles, the year, make and model, the plate, one status, and the ⋯ menu.
- **06.4** The status uses the same words in the list and on the page: Available, Rented, Reserved, Paused, Unavailable, Maintenance, Retired, or "Not on website" for an available car the booking site leaves out.
- **06.5** Pressing the status says what it means. For a car customers can't see it lists every reason, each with a button that opens the place to put it right.
- **06.6** The reasons are the booking site's own: retired; registration or inspection date passed; every length switched off; no price for a length it is offered for; paused; switched off in Website Content; a status other than Available or Rented. A car priced only by the week is on the website.
- **06.7** A coloured line shows under the name only when something is wrong. Red: a reason of 06.6 that is a date, a price or the lengths, and a car not brought back on time. Yellow: the other reasons, a date within 30 days, a service due, a lockbox with no code, no photos. A retired car shows none.
- **06.8** Details shows Photos, Price, The car and Pickup as plain text. Edit opens a window with those boxes. Nothing is saved until Save. A value that breaks a rule keeps the window open and says why. Cancel changes nothing.
- **06.9** Save writes only what really changed. A value typed and put back changes nothing.
- **06.10** Three parts start closed: "Extras, weekend and holiday prices", "Service, papers and keys", and "Google text".
- **06.11** Bookings is one table: customer, dates, status, total. Who has the car now is first, then what is next, soonest first, then the past, newest first. A row opens the rental.
- **06.12** Block dates and Pause are buttons on Bookings, each with its own window. A block needs a first day, a last day and a reason, and is refused when the days are the wrong way round, already past, or already blocked.
- **06.13** Money shows what the car brought in, its cost and the difference; what was paid for it; what came in and went out; and its expenses. A manager without Payments sees no totals, no amounts on Bookings, and no in and out.
- **06.14** The ⋯ menu has Activity, View on website and Retire. Staff who may only look have no Edit buttons and no Retire. Ops may edit the car but not its prices or its cost.
- **06.15** Every address the page ever had still opens the place its content moved to. One nobody knows opens Details.
- **06.16** The list shows photo, name with plate and color under it, price per day, and status. On a phone the status is on screen without scrolling sideways. A car rented only by the week or month shows that price. The owner shows only on a car that belongs to somebody else.
- **06.17** A car always keeps at least one photo. With one photo there is no remove button and a line says to add a new one first. A removal that would leave none is refused when it is saved.
- **06.18** On a phone an empty date box on the car page says "Select date" instead of being blank (the shared date box, feat-043).
- **06.19** The Description box under Google text is as tall as its text: it grows as text is added and shrinks as it is removed.
- **06.20** A plate another of the company's cars has is refused while it is being typed in: before leaving the plate step when adding a car, and with the window still open when editing one. Capitals and spaces around it make no difference.
- **06.21** A new car's first photo is saved as its cover, so the calendar and the car picker show it too.
- **06.22** Changing the inspection or registration date ends the reminders about the old date.
- **06.23** The list's search finds a car when every word typed is somewhere in its year, make, model, plate or color ("2023 ford", "fusion blue").
- **06.24** An expense belongs to the day it is on where the person is: 8 PM on the 28th in New York is the 28th on the car page, in the money and in the monthly chart.
- **06.25** A receipt that is not a JPG, PNG, WebP or PDF, or is over 10 MB, is refused when it is picked. An amount with more than 2 decimals, or of $10 million or more, is refused with a message under the box.
- **06.26** A sold car is called "Retired" everywhere: the message, the filter and the export. The money lists its price as "Sale". A removed service says "Removed service" in Activity.
- **06.27** Activity is read again each time it opens and lists the newest first, by the moment each thing happened.
- **06.28** Activity includes retiring the car, undoing that, and each expense added or removed.
- **06.29** On a phone the main button beside a page's title (Add Vehicle, Add Customer, New Rental and the like) is as wide as its words on every page.

## Worked examples
What the "What it cost" card says was paid on a contract (first payment + months × monthly + last payment):

| # | First | Monthly | Months | Last | Starts | Today | In all | Paid so far |
|---|---|---|---|---|---|---|---|---|
| 1 | $2,000 | $300 | 36 | $5,000 | 2026-01-15 | 2026-12-27 | 2,000 + 10,800 + 5,000 = $17,800 | 11 whole months: 2,000 + 3,300 = $5,300 |
| 2 | $2,000 | $300 | 36 | $0 | 2027-01-15 | 2026-12-27 | 2,000 + 10,800 = $12,800 | not started: $0 |
| 3 | $0 | $250 | 12 | $0 | 2024-01-01 | 2026-12-27 | 12 × 250 = $3,000 | never past 12 months: $3,000 |
| 4 | $500 | $400 | 24 | $0 | 2026-11-27 | 2026-12-27 | 500 + 9,600 = $10,100 | 1 whole month: $900 |
| 5 | $500 | $400 | 24 | $0 | 2026-11-28 | 2026-12-27 | $10,100 | a day short of a month: $500 |

## Database
`20261228130000_vehicle_events_company.sql`: a trigger puts the car's company on every Activity line, and fills in the lines that had none (06.28). Without it a retire, its undo and expenses never show in Activity.

## Functions
None. `vehicle-view.ts` knows the page's addresses; `vehicle-rules.ts` holds what may be saved, the reasons, the status, the order of bookings and `carCost`.

## Screens
Portal, `/vehicles` and `/vehicles/[id]`, for companies on the new Vehicles. In `components/vehicles-v2/`: `vehicle-detail-v2.tsx` (the page), `vehicle-head.tsx`, `vehicle-menu.tsx`, `vehicle-windows.tsx`, `edit-windows.tsx`, `tab-details.tsx`, `service-papers.tsx`, `extras-prices.tsx`, `tab-bookings.tsx`, `tab-money.tsx`. The list is in `app/(dashboard)/vehicles/page.tsx`.

## Money and safety
Retire and Undo do the same as before, in a window of their own. Removing a service or a file asks first. "Brought in" is the same number as before; it includes tax, which is an open question for Ghulam.

## Proof
| Statement | Proved by |
|---|---|
| 06.2 (the addresses), 06.4, 06.6, 06.8 (the rules), 06.9, 06.11 (the order), 06.12 (the refusals), 06.15, 06.17 (the rule), 06.20 (the words), 06.23, 06.24, 06.25 (the refusals), 06.26 (Activity's words), the worked examples | `evals/06-simpler-vehicle-page.test.ts` (Vitest) |
| 06.1 to 06.28 on screen | QA report items 15 to 26 (a person has to see it) |

## Not in this spec
The older car page. The Add Vehicle form (spec 02). Deleting a car: the new page has never had it.
