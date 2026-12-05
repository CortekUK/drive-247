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

## Every remaining edge case (5 Dec, night)

Ghulam: fix every edge case today. What changed, and what was proved on staging:

| # | Edge case | Fix | Proved on staging |
|---|---|---|---|
| 16 | Turo moves an imported trip to a different car: the rental stayed on the old car, which stayed blocked. | Resync flags the trip **Needs a look** "Turo moved this trip to another car (…). The rental is still on the old car: move it to the right car, or cancel it." Nothing on the rental changes. The flag clears by itself once the rental is on the car Turo names. | Moved LaTrena's trip to the ARIYA: flagged, rental untouched. Moved back: flag cleared. |
| 17 | Turo changes an imported trip's dates onto a clash: the refusal lived only in a log line. | The trip is flagged **Needs a look** "Turo changed this trip's dates to … but those dates clash with another booking on this car. The rental still has the old dates." Clears when the dates fit again. | LaTrena moved onto Imani's dates: flagged, rental kept its dates. Put back: cleared. |
| 18 | The Import review counted clashing trips as ready, then imported fewer. | The planner applies the overlap rule (date + time, same as `check_rental_overlap`) before Import and names the booking: "Overlaps R-NW28 on NWD-5190 (2026-12-16 to 2026-12-23)". The trip row shows Needs a look with that reason, and goes back to Ready by itself if the other booking goes away. | Plan shows 0 ready, jaecob and ARIYA named with their clashing bookings. |
| 19 | A trip removed on the server was never re-sent by the extension until sign-out. | Ingest answers with `unknown_unchanged_ids`; extension 0.4.1 forgets those and sends them in full on the next sync. | Extension tests (155 pass). End-to-end test with the staging extension below. |
| 20 | The extension's "unchanged" memory was shared across companies (super admin syncing two companies from one browser could skip the second one's trips). | Extension 0.4.1 keeps it per company. Old memory is dropped once (every trip re-sent once). | Extension tests. |
| 21 | An imported Turo rental showed a red "… is not verified" box with Verify. | Hidden on rentals with `source = turo_import`. Turo checks its own guests; the placeholder guest has no email or phone. | Portal change. |
| 22 | Two bookings for the same car saved at the same instant could both pass the overlap check (platform-wide). | `supabase/migrations/20261205150000_rental_overlap_lock.sql`: `check_rental_overlap` takes a per-car transaction lock before its checks. Rest of the function unchanged (prod md5 2ac4e934… before). | Two overlapping 2030 bookings sent at once: the second waited for the first, then was refused naming R-b29296. Test rental deleted. |
| 23 | Skip this trip, or switching its car off, could set aside a trip that already has a rental once it is flagged. | `turo-sync-choices` and the trigger leave any trip with a rental alone; the screen hides Skip and shows Open rental on a flagged imported trip. | Skip on the flagged LaTrena trip: 409 "already imported". |

Corrected: after a sync that is not complete (St Rent, Jangram), imported rentals still follow Turo (dates, times, closing). Only "Gone from Turo" needs a complete read, which is right.

Not fixable from our side tonight:

- **Hosts with about 25+ upcoming trips never get a complete read** (St Rent: 50 raw items in 1 page; Jangram: 76). The reader treats a first page of 50+ items with no paging marker as possibly cut short (`SUSPECT_FIRST_PAGE` in `turo-read-contract.js`). Nothing in Turo's response proves the end of the list, so raising the limit would be guessing. Effect: Gone from Turo never shows for them; everything else works. Fix needs one real response from a big host, to learn Turo's paging fields.
- **Trip prices**: Turo's upcoming-trips feed has no amount for the host (checked on a real trip: `totalAmount` absent). Needs a different Turo page per trip; not tonight on a customer's account.
- **Times stored as local time marked UTC**: kept on purpose. Every reader (import, resync, screens) now treats it as the trip's local wall time; changing the stored format means changing the extension and all readers together.

Extension 0.4.1 (`turo-bridge-poc/extension`, manifest 0.4.0 → 0.4.1) has to be uploaded to the Chrome Web Store; Google reviews it in 1–3 days. The server works with 0.4.0 and 0.4.1.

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
18. **Clash before Import.** A Ready trip that overlaps a booking shows Needs a look with the booking number before anyone presses Import; Import's count matches.
19. **Moved car / clashing dates.** An imported trip Turo moves to another car, or re-dates onto a clash, shows Needs a look with the reason and Open rental; no Skip button.
20. **Removed trip comes back.** With extension 0.4.1: sync, remove one trip row on staging, sync twice: it is back.
21. **Turo rental page.** An imported Turo rental has no "not verified" box.

## Not in tonight's release (needs a Chrome Web Store update)

- Trip times are stored as local time marked UTC; the reader should store the true time plus the local date.
- Hosts with about 25+ upcoming trips (50+ feed items) are never treated as a complete read; see "Not fixable from our side tonight".
- ~~The "unchanged" cache is not kept per company.~~ Fixed in extension 0.4.1 (#20).
- The Turo account fingerprint is sent in the wrong length.
- Stop and account switch in the extension do not close their job (now cleaned up by the 5-minute job).
- The extension remembers every trip it sent (`syncDigests`) until sign-out, and after that only says "still there". If a trip row is removed on the server, the extension never sends it again until someone signs out of it (seen in ray1 testing: 7 seen, 0 sent in full, the deleted trip did not return). Fix: ingest returns the "unchanged" ids it has no row for, and the extension forgets those digests. Fixed: ingest + extension 0.4.1 (#19). Until 0.4.1 is installed: remove and re-add the extension.

~~Also open: the booking-overlap check has no lock for two bookings saved in the same instant.~~ Fixed (#22).
