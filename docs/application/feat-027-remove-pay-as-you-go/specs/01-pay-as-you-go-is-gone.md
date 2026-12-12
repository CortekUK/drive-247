# Spec 01 · Pay as you go is gone

**Feature:** feat-027 · Remove pay as you go · **PRD stories:** all · **Status:** Code built. Database step waiting

## What this covers
Removing pay as you go from both portals, both booking sites, super admin, the edge functions and the database. Every other kind of rental stays as it is.

## Behaviour
- **01.1** Searching the apps, the functions, `shared` and `scripts` for pay as you go finds only the generated types (until 01.7 has run) and one transcript of a recorded talk in `apps/web`, if it says it.
- **01.2** The 7 functions are gone from the code, and nothing calls them.
- **01.3** A rental with no end date still counts as booked, in both portals, both booking sites, the fleet quote and INSHUR.
- **01.4** The v2 settings pages still know when the real settings have loaded. The flag is now called `_loadedFromDatabase`.
- **01.5** An old link to `/settings?tab=payg` opens Settings.
- **01.6** What a customer owes comes from the ledger for every rental.
- **01.7** The database step runs only after the code has been live for a day and Ghulam has said yes to it. It stops by itself if any pay as you go rental is still open.
- **01.8** The database step changes no row in `payments` or `ledger_entries`.
- **01.9** The database step works in this order: jobs, triggers, functions that stay, functions that go, index, tables, columns, rows.
- **01.10** A copy is saved outside git before anything is dropped.

## Worked examples
| Rental | Customer's page before | After |
|---|---|---|
| RevTek `R-22530c` (closed) | $0.00 | $1,043.25 |
| RevTek `R-85f903` (closed) | $0.00 | $481.82 |
| Northwind `R-9e3437` (demo) | $50.85 | $50.85 |

The "before" numbers were read from the code and still have to be looked at on screen. Nobody writes these amounts off here: Ghulam asks RevTek first.

## Database
`supabase/migrations/PENDING_20261214_remove_pay_as_you_go.sql.txt`. Not a migration until Ghulam says so. `update_rental_extras_v1` and `get_tenant_value_summary` are identical in this file and in the installments one, so neither undoes the other. `check_rental_overlap` says PAYG in a comment and is left alone.

## Functions
Deleted: `accrue-payg-charges`, `finalize-payg-rental`, `sandbox-send-payg-reminders`, `simulate-payg-timelapse`, `send-payg-reminders`, `send-payg-manual-reminder`, `simulate-payg-days`.

## Money and safety
The two jobs run until the database step, and they call functions that are deleted from Supabase only after it. Close the demo rentals first so nothing is billed.

## Proof
| Statement | Proved by |
|---|---|
| 01.1, 01.2, 01.4, 01.8, 01.9 | `evals/01-pay-as-you-go-is-gone.test.ts` |
| 01.3, 01.5, 01.6, 01.7, 01.10 | QA report |

## Not in this spec
Old migrations, and the 142 charges whose reference starts with `payg-`. They are history and stay.
