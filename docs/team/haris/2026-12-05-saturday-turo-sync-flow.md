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

## The operator chooses what comes in (added 5 Dec)

Ghulam: "if he wants to sync 9 out of 10 things and not 1, that's up to him". On the Turo Sync page, the **What to sync** button (sliders icon) has two choices, and each trip row has the third:

| Choice | Where | What it does |
|---|---|---|
| Import new trips automatically | What to sync | On (default, as today): after each sync the extension imports every Ready trip. Off: trips wait until someone presses Import. Only the extension is held back; Import in the portal always works. |
| A Turo car on or off | What to sync | Off: that car's waiting trips, and every new one, are set aside as **Car not synced** and never imported. Rentals already imported stay. On again: they come back (Ready if the car is matched). |
| Skip this trip | The trip's row | Set aside as **Skipped**, and stays skipped on every later sync. **Put back** returns it. An imported trip can't be skipped; cancel its rental instead. |

Code: `supabase/migrations/20261205130000_turo_sync_choices.sql` (`tenants.turo_auto_import`, `turo_sync_car_exclusions`, the trigger now checks switched-off cars first), new edge function `turo-sync-choices`, the auto-import check in `turo-bridge-promote`, `apps/portal/src/hooks/use-turo-sync-choices.ts`, `components/turo-bridge-v2/sync-choices-v2.tsx`, `turo-sync-v2.tsx`.

Staging, 5 Dec: migration applied; car off / back on / skip tested in a rolled-back transaction; `turo-sync-choices` and `turo-bridge-promote` deployed; signed in as the staging northwind login: the switch saves both ways, the extension's plan gets nothing while it is off, the portal's plan still works, and a trip from another account is refused.

## Staging, 5 Dec

- Migration applied to staging. Trigger and the 5-minute job are there.
- Trigger tested in a rolled-back transaction: a new trip on a matched car went straight to Ready with the right car.
- The three functions deployed to staging one by one; each bundle carries the new code.

## Ray1 test with a real Turo account (5 Dec, evening)

Haris synced a real host's Turo account (NealCo's, read only) into staging northwind on ray1 with a staging copy of the extension. 7 trips came in; cars matched; Camaro skipped; Armada switched off; Import took 4 and held back 2 clashes ("overlaps an existing Drive247 booking"). Second sync with Import automatically on: no duplicates, nothing re-imported, clashes stay held back. Booking site refuses the Kia Telluride over an imported trip ("This vehicle is already booked for part of those dates"). Rentals carry Turo's local dates and times (e.g. Escalade Dec 28 9:00 PM to Jan 2 4:00 PM, New York). No ledger, payment or invoice rows. Nothing written to production.

Found and fixed:

| # | Problem | Fix |
|---|---|---|
| 10 | A trip set aside by switching its car off was still imported (rental created, then left unlinked). Import planned every row except imported ones. | The planner leaves set-aside trips out of every plan (portal and automatic import), and stops before the rental if a trip turns set-aside while being staged. Stray staging rental removed. |
| 11 | Trip dates in the Turo Sync table shifted into the viewer's time zone, so evening trips showed a day late. | Dates and times are shown in the trip's own local time, the same values the rental gets. Times added under the dates. |
| 12 | Before the first sync the card said "All caught up". | It says "Not synced yet". |
| 13 | After a sync with nothing new, the page still said "Synced 35 minutes ago" (it read when a trip last changed). | It shows when the last sync finished (`turo_sync_jobs.finished_at`). |
| 14 | After an undo, importing the same trips again failed: "Could not start the import". The undone batch kept the same plan fingerprint and the database allowed one per company for ever. | `supabase/migrations/20261205140000_turo_import_again_after_undo.sql`: the one-per-plan rule only counts batches not undone; promote looks up only live batches. Undo then re-import tested on staging. |
| 15 | The Import review and "Possibly cancelled" screens shifted trip times into the viewer's time zone. | Trip times there are shown in the trip's own local time too (`fmtTripDateTime`). |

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
12. **Import automatically off.** Switch it off in What to sync, sync from the extension: no trip is imported, they wait as Ready. Import from the portal works.
13. **Car off.** Switch a car off: its waiting trips show **Car not synced** and are not imported; a new trip on it arrives as Car not synced. Switch it on: they come back as Ready.
14. **Skip a trip.** Skip one Ready trip, sync again: it stays Skipped and is not imported. Put back: it is Ready again.
15. **Viewer.** A viewer login sees the choices but saving is refused with a clear message.
16. **Car off, then Import.** Switch a car off, then press Import: its trip is not imported and stays Car not synced.
17. **Dates.** An evening Turo trip shows the same day and time in Turo Sync, on the rental, and on Turo.

## Not in tonight's release (needs a Chrome Web Store update)

- Trip times are stored as local time marked UTC; the reader should store the true time plus the local date.
- Hosts with 50 or more trips are never treated as a complete read.
- The "unchanged" cache is not kept per company.
- The Turo account fingerprint is sent in the wrong length.
- Stop and account switch in the extension do not close their job (now cleaned up by the 5-minute job).

Also open: the booking-overlap check has no lock for two bookings saved in the same instant (platform-wide).
