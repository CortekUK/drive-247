# Spec 01 · Vehicle data and who can see it

**Feature:** feat-022 · Vehicles · **PRD stories:** 1, 2, 11 · **Status:** Built (described as found on staging, 5 Dec 2026)

## What this covers
The `vehicles` record and the rules on who may read, add, change and delete it: a company's staff, a visitor to a booking site, and a signed-in user of another company. It stops at the screens (spec 02) and the booking-site filter (spec 03).

## Behaviour
- **01.1** A company's staff can add a car for their own company and read it back.
- **01.2** A company's staff cannot add a car for another company.
- **01.3** A visitor who is not signed in can read a listed car's plate, make, model and daily rate, for any car that is not retired.
- **01.4** A visitor cannot read a car's lockbox code.
- **01.5** A visitor cannot read a car's security notes.
- **01.6** A visitor cannot add, change or delete a car.
- **01.7** A retired car (status Disposed or Sold) cannot be read by a visitor.
- **01.8** Fuel is one of Petrol, Diesel, Hybrid, Electric; anything else is refused.
- **01.9** Class is empty or one of economy, sedan, suv, luxury, van, electric; anything else is refused.

## Worked examples
None.

## Database
- `public.vehicles` (78 columns on staging). Constraints: `vehicles_fuel_type_check`, `vehicles_category_check`, `vehicles_acquisition_type_check` (Purchase, Finance, Lease, Other), `vehicles_reg_key UNIQUE(reg)`, `vehicles_id_tenant_key UNIQUE(id, tenant_id)`.
- RLS on (`20260908140000_vehicles_rls.sql`). Policies: tenant read/insert/update/delete (`get_user_tenant_id()` or super admin), `customers_read_vehicles_on_own_rentals`, `public_can_read_bookable_vehicles` (anon and authenticated, status not Disposed/Sold).
- Anon has column-level SELECT on 66 of 78 columns. `lockbox_code` and `security_notes` are not granted.

## Functions
None.

## Screens
None.

## Money and safety
Known gaps, not yet statements (decide with Ghulam, then they become statements here):
- A visitor can read `purchase_price`, `monthly_payment`, `balloon`, `initial_payment` and `vin` for every company's cars.
- `public_can_read_bookable_vehicles` is open to every signed-in user, so one company's staff can read another company's cars (not provable on staging today: only Northwind has cars).
- `vehicles_reg_key` is unique across all companies; it should be per company (`tenant_id, reg`).
- Anon holds `INSERT/UPDATE/DELETE/TRUNCATE` grants; RLS blocks the first three, TRUNCATE is not reachable through the API.

## Proof
| Statement | Proved by |
|---|---|
| 01.1 – 01.9 | `evals/01-vehicle-data-and-access.mjs` |

## Not in this spec
The add form (02), what the booking site shows (03), retiring (04), bookings and status (05).
