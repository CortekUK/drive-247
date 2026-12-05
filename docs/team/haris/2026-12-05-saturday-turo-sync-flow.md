# Turo Sync · make the flow work end to end

For Haris, with Hamza testing. Written Saturday 5 Dec 2026. Ghulam asked for Turo Sync to fit the flow properly so it does not need revising again, and to reach `main` tonight.

Branch: `haris/fix/turo-sync-flow` (from `staging` 145f3cb18).

## How Turo Sync works

1. The operator signs in to turo.com in Chrome and adds the Drive247 Turo Bridge extension.
2. The extension signs in with the operator's Drive247 login. It only reads Turo, never writes to it.
3. Sync reads the host's upcoming and in-progress trips and cars, and sends them to `turo-bridge-ingest`. Each trip becomes a row in `turo_bridge_reservations`.
4. A trip on a car nobody has matched yet is **Needs a car**. The operator matches each Turo car to a Drive247 car once (`turo-bridge-confirm-vehicle-map`). Its trips become **Ready**.
5. **Import** (`turo-bridge-promote`) turns ready trips into rentals (`source = turo_import`) with a placeholder guest. Only an imported trip blocks the car's dates. No charges, emails, insurance or agreements are made for it.
6. After each full sync, `turo-bridge-reconcile` looks for trips Turo stopped showing (**Gone from Turo**), and (new) the imported rentals are brought in line with Turo: new dates and times, and closed once the trip is over.

## What was wrong, and what changed

| # | Problem (found 5 Dec) | Fix |
|---|---|---|
| 1 | New trips on a car that was already matched stayed **Needs a car** for ever, and the screen had no way out (rentalkingdom: 4 trips, one running 5–7 Dec, nothing blocked). | Database trigger `turo_bridge_auto_stage_trg` applies the car's existing match to every new trip and makes it Ready. One-off backfill for the stuck rows. |
| 2 | Imported rentals never followed Turo. Nothing closed them, so 7 stayed Active after the trip ended and their cars looked booked for a year on the booking site. | Ingest now runs promote's resync after every full sync: dates, times and closing follow Turo. The 7 were closed in production on 5 Dec. |
| 3 | Import ignored confirmed car matches and used only plates. 6 ready trips could not be imported; placeholder plates like `TEMPTAG` were refused as "another operator's car". | The planner uses the confirmed match first. Placeholder plates count as no plate. |
| 4 | Only northwind and car-rental-deal-hq could open the page; 5 companies sync without seeing it. | `V2_AREAS.turo` now also has rentalkingdom, st-rent, chloesenterprise, jangramrentals, nealcorentals. |
| 5 | One sync that lost its browser locked the company out of syncing for good (the clean-up was never scheduled). | Clean-up `turo_reap_stale_sync_jobs` runs every 5 minutes; ingest also retires a job with no heartbeat for 5 minutes. |
| 6 | Imported rentals had no pickup/return time, so they blocked whole days. | Import and resync set the times from Turo. |
| 7 | Undo of an import was refused every time. Replaced date blocks could be lost if Import stopped half-way. A rental could end up unlinked from its trip. | Undo compares against the rental's own creation time. Each replaced block is saved before it is removed. An existing rental is re-linked. |
| 8 | A sync with no changes did not count as a full read, and trips that simply ended were flagged as gone. | Unchanged trips count towards the read. Trips that ended over a day before the sync are not checked for absence. |
| 9 | Screen wording promised things the code does not do ("A Turo trip holds its car's dates here too", "paste the pairing code"). "Needs a look" and gone trips had no filter or action. | Wording fixed. New chips **Needs a look** (with the reason) and **Gone from Turo** (with "Open rental to cancel"). Import count matches what Import takes. The main card shows the most urgent thing first. |

Code: `supabase/migrations/20261205120000_turo_sync_flow_fixes.sql`, `supabase/functions/turo-bridge-ingest`, `-promote` (+ `index_test.ts`), `-reconcile`, `apps/portal/src/components/turo-bridge-v2/turo-sync-v2.tsx`, `integrations/_panels/_intros.ts`, `_panels/turo-sync.tsx`, `integrations-board.tsx`, `turo-bridge/page.tsx`, `lib/v2.ts`.

## Staging, 5 Dec

- Migration applied to staging. Trigger and the 5-minute job are there.
- Trigger tested in a rolled-back transaction: a new trip on a matched car went straight to Ready with the right car.
- The three functions deployed to staging one by one; each bundle carries the new code.

## Test plan (Hamza)

Use the northwind portal on staging and the extension signed in with a staging login.

1. **New trip on a matched car.** Match a Turo car, then sync a new trip on that car. It shows **Ready**, not Needs a car.
2. **Import with a confirmed match.** A car whose plate on Turo is a placeholder (e.g. `TEMPTAG`) but which is matched: Import takes it. The rental has the car you matched.
3. **Times.** An imported rental shows Turo's pickup and return times. A website booking can take the afternoon of the Turo return day.
4. **Trip changes on Turo.** Change an imported trip's end date (or use one that changed), sync: the rental's dates follow.
5. **Trip ended.** An imported trip more than 48 hours past its end: after a sync the rental is Closed and the car Available.
6. **Gone from Turo.** A trip that disappears shows under **Gone from Turo**. If it was imported, "Open rental to cancel" opens the rental.
7. **Needs a look.** A trip that clashes with an existing booking shows the reason on its row and is not imported.
8. **Stuck sync.** Start a sync and close the portal tab mid-way. Within 5 minutes a new sync works.
9. **Undo.** Import a trip, then undo the batch straight away: the rental is removed and any replaced block comes back.
10. **Wording.** Intro slides, setup step 3 and the switched-off screen say what the system does.
11. **Access.** Each of the five added companies can open Turo Sync (check one in production after the relay).

## Not in tonight's release (needs a Chrome Web Store update)

- Trip times are stored as local time marked UTC; the reader should store the true time plus the local date.
- Hosts with 50 or more trips are never treated as a complete read.
- The "unchanged" cache is not kept per company.
- The Turo account fingerprint is sent in the wrong length.
- Stop and account switch in the extension do not close their job (now cleaned up by the 5-minute job).

Also open: the booking-overlap check has no lock for two bookings saved in the same instant (platform-wide).
