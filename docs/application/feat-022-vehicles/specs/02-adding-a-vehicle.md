# Spec 02 · Adding a vehicle

**Feature:** feat-022 · Vehicles · **PRD stories:** 1, 10, 11 · **Status:** Built

## What this covers
What happens when staff add a car: what is saved, what the database does on its own, and what is refused. The newer step-by-step form (`add-vehicle-dialog-v2.tsx`) and the older one (`add-vehicle-dialog.tsx`) both insert straight into `vehicles`.

## Behaviour
- **02.1** A new car is saved with its company, status Available, listed on the website, and day, week and month hire all switched on.
- **02.2** Adding a car with a purchase price records that price as an Acquisition cost in the car's profit and loss.
- **02.3** A second car with a plate already in use is refused as a duplicate (today this applies across all companies).
- **02.4** The newer form needs at least one photo before Add vehicle saves.
- ~~**02.5** The newer form asks, in order: the car; plate, VIN and fuel; how it was got; rates and card hold; miles; booking site; upkeep; paperwork; keys; photos.~~ Three steps since 29 December 2026: spec 07.
- **02.6** A car cannot be added while the company's subscription is paused.

## Worked examples
None.

## Database
- Triggers on insert: `vehicle_acquisition_trigger` (P&L), `activity_car_added`, `vehicles_rag_trigger`, `block_insert_while_paused` (raises `account_paused`).
- Photos: `vehicle-photos` bucket (public) and `vehicle_photos` rows.

## Functions
None (the portal writes directly).

## Screens
Portal → Vehicles → Add. The newer form ends "Toyota Corolla added. QA-VEH-1205 is ready to rent".

## Money and safety
Known gaps:
- No VIN format check: "ABC" is saved.
- Plan car limits (Starter 5, Growth 20, Scale 50 on the current plans) are not checked anywhere.
- The newer form saves the photo to `vehicle_photos` but leaves `vehicles.photo_url` empty.

## Proof
| Statement | Proved by |
|---|---|
| 02.1 – 02.3, 02.6 | `evals/02-adding-a-vehicle.mjs` (02.6 inside a rolled-back block) |
| 02.4, 02.5 | QA report (a screen) |

## Not in this spec
Editing after adding, prices beyond the three rates, retiring.
