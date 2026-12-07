# Spec 03 · Which cars the booking site shows

**Feature:** feat-022 · Vehicles · **PRD stories:** 2, 3, 7 · **Status:** Built

## What this covers
The rule that decides whether a car can be sold online on the Northwind booking site, and the filters applied before it. The rule lives in one function, `isSellableOnline` in `apps/booking/src/northwind-site/lib/vehicles/sellable.ts`.

## Behaviour
- **03.1** A car with a daily rate above 0 and at least one hire length switched on can be sold online.
- **03.2** A car with no daily rate, or a daily rate of 0, cannot be sold online.
- **03.3** A car with day, week and month hire all switched off cannot be sold online.
- **03.4** A car whose inspection or registration date has passed cannot be sold online.
- **03.5** The booking site shows only cars that are listed, not paused and not retired, then applies 03.1 – 03.4.
- **03.6** A rate change in the portal shows on the booking site on the next visit.

## Worked examples
| # | Daily rate | Day / week / month on | Certificates expired | Sellable |
|---|---|---|---|---|
| 1 | 65 | yes / yes / yes | no | yes |
| 2 | 0 | yes / yes / yes | no | no |
| 3 | null | yes / no / no | no | no |
| 4 | 65 | no / no / no | no | no |
| 5 | 65 | no / no / yes | no | yes |
| 6 | 65 | yes / yes / yes | yes | no |
| 7 | "65.00" (text) | yes / no / no | no | yes |

## Database
Reads `vehicles` with the anon key; `show_on_website`, `is_paused`, `is_disposed`, `status`, `daily_rent`, `available_*`, `mot_due_date`, `tax_due_date`.

## Functions
`isSellableOnline`, `certificatesExpired` (booking app, pure).

## Screens
Booking site → Fleet and Pricing: "Toyota Corolla · 2022 · White · $65 a day · Petrol · Unlimited miles · Choose this car".

## Money and safety
Known gap: the legacy booking site (`hooks/use-fleet-list.ts`) and `lib/vehicle-availability.ts` use their own rules and lists of open booking statuses, which differ from this one.

## Proof
| Statement | Proved by |
|---|---|
| 03.1 – 03.4 | `evals/03-booking-site-listing.test.ts` (every worked example) |
| 03.5, 03.6 | QA report (a screen) |

## Not in this spec
Prices and dates on the booking page, checkout.
