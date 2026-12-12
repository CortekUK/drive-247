# Spec 05 · Bookings and a car's status

**Feature:** feat-022 · Vehicles · **PRD stories:** 5, 6 · **Status:** Built

## What this covers
How rentals change a car's status, and the database guard against two bookings of one car at the same time.

## Behaviour
- **05.1** A second rental of the same car that overlaps an existing one in time is refused.
- **05.2** A rental of the same car that starts after the first one ends is allowed.
- **05.3** When a rental becomes Active, the car becomes Rented.
- **05.4** When an Active rental becomes Closed, the car becomes Available. (A rental's status is one of Pending, Active, Closed, Rejected, Cancelled; there is no "Completed".)
- **05.5** A Cancelled rental does not block the car's dates.

## Worked examples
None.

## Database
Triggers on `rentals`: `prevent_rental_overlap` (`check_rental_overlap`, time-aware, ignores Cancelled, Rejected, Closed) and `trigger_update_vehicle_status_on_rental`.

## Functions
None.

## Screens
None (the portal also writes Rented at create and Available at key return; see gaps).

## Money and safety
Known gaps:
- The car's status is written in six places: this trigger, the portal at create and at key return, the Turo import, the swap function and the maintenance job.
- The portal marks a car Rented when a future booking is made, so screens have to show "Reserved".
- The trigger only frees a car when the rental was Active; a Pending rental that is Cancelled leaves the car as the portal set it (Rented at create), so a future booking that is cancelled can leave the car showing Rented.
- The trigger still names a "Completed" status that the rentals table no longer allows (dead branch).

## Proof
| Statement | Proved by |
|---|---|
| 05.1 – 05.5 | `evals/05-bookings-and-car-status.mjs` |

## Not in this spec
Prices, deposits, extensions, swaps.
