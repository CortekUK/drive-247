# Spec 07 · Add a car in three steps, finish it later

**Feature:** feat-022 · Vehicles · **PRD stories:** 1, 13 · **Status:** Built, on trial on ray2

## What this covers
The newer Add Vehicle form asks only for what a car needs to be rented. The car's own page says what is still missing. The older form (`components/vehicles/add-vehicle-dialog.tsx`) is unchanged.

## Behaviour
- **07.1** Add Vehicle has three steps: the car (make, model, year, color, plate, fuel), the rates (day, week, month, and the pre-authorization when it is set car by car), and photos.
- **07.2** Everything on the first two steps is required except the pre-authorization, and at least one photo is needed.
- **07.3** A plate already in use is refused on the first step.
- **07.4** A week cheaper than a day, or a month cheaper than a week, is refused on the second step.
- **07.5** The car is saved as bought ("Purchase") with no price and no date, unlimited mileage, no inspection or registration date and no VIN. No cost is posted until the price and the date are added on its page.
- **07.6** The car's page shows "Finish this car" with one line for each thing still missing: mileage included, inspection and registration dates, what you paid, and VIN. Each line opens the window that edits it.
- **07.7** A line goes as soon as its detail is saved. With none left, the box goes.
- **07.8** What you paid counts as added when a bought car has its price and its date, or a financed or leased car has its payments.
- **07.9** The registration date is enough for the dates line, because not every state inspects.
- **07.10** "Keep unlimited" removes the mileage line without setting a limit. "Not now" hides the box. Both are remembered in that browser only.
- **07.11** Cars added before 29 December 2026 never show the box, and neither does a retired car.
- **07.12** Staff see only the lines they may edit: mileage and what you paid need the right to change prices.
- **07.13** The first inspection or registration date put on a car makes its reminder, with the same words and stages as before.

## Worked examples
None. No amount is worked out here.

## Database
None. Every column left out already allows an empty value.

## Functions
None. `finishItems` and `dueReminder` in `vehicle-rules.ts` hold the rules.

## Screens
Portal → Vehicles → Add Vehicle (`add-vehicle-dialog-v2.tsx`); a car's page (`finish-car.tsx`), under its name and above the tabs.

## Money and safety
A new car's profit leaves out what it cost until the price and date are added; the Money tab already says so. Mileage is unlimited until it is set, so no extra miles are charged; the box says so.

## Proof
| Statement | Proved by |
|---|---|
| 07.6 to 07.9, 07.11, 07.13 (the rules) | `evals/07-three-step-add-car.test.ts` (Vitest) |
| 07.1 to 07.7, 07.10, 07.12 on screen | QA report item 28 (a person has to see it) |

## Not in this spec
A checklist on the dashboard. Hire lengths, pickup, papers, keys and notes: they are on the car's page (spec 06) and are not nagged about.
