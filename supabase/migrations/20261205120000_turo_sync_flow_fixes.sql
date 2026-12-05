-- Turo Sync data-in fixes (5 Dec 2026).
--
-- 1. New trips on a car that is ALREADY matched were stuck in 'pending_match'
--    for good. turo-bridge-confirm-vehicle-map re-stages only the rows that
--    exist at the moment the operator confirms the car; every later trip on
--    that Turo car arrived with vehicle_map_id NULL, stayed 'pending_match',
--    and the portal hides it from the match queue because the car is already
--    mapped. Live example: rentalkingdom, Turo vehicle 3913252, 4 trips.
--
--    Fixed in the database so it holds whatever extension version sends the
--    data: a small BEFORE INSERT OR UPDATE trigger applies the tenant's ACTIVE
--    mapping for that Turo vehicle id (turo_vehicle_map.is_active; every row
--    there carries a NOT NULL confirmed_by, so active = confirmed by a person)
--    and moves the row to 'staged', setting the same columns
--    confirm-vehicle-map sets when it stages a row. The basis is recorded as
--    turo_vehicle_id / listing_map (the mapping applied by Turo id, which is
--    what this is), not 'human' — no person looked at THIS trip.
--
--    Trigger order: Postgres fires BEFORE triggers alphabetically by name.
--    turo_bridge_auto_stage_trg sorts before turo_bridge_presence_guard_trg
--    and turo_bridge_reservations_guard_trg, so the guard sees the final
--    pending_match -> staged move, validates it against its state table
--    (allowed) and stamps state_changed_at.
--
--    Plus a one-off backfill for rows already stuck. Idempotent: a second run
--    matches nothing because the rows are no longer pending_match / unmapped.
--
-- 2. turo_reap_stale_sync_jobs() existed but nothing ran it, so a sync job
--    that lost its browser stayed 'running' and the one-running-per-kind index
--    locked the tenant out of syncing. Scheduled with pg_cron every 5 minutes
--    (unschedule-if-exists, then schedule).
--
-- Safe to run twice.

-- ------------------------------------------------------------ 1. auto-stage
CREATE OR REPLACE FUNCTION public.turo_bridge_apply_vehicle_map()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_tid     text;
  v_map_id  uuid;
  v_vehicle uuid;
BEGIN
  IF NEW.sync_state IS DISTINCT FROM 'pending_match' OR NEW.vehicle_map_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  v_tid := nullif(btrim(NEW.turo_vehicle_id), '');
  IF v_tid IS NULL THEN
    RETURN NEW;
  END IF;

  -- On UPDATE, only rows that were already waiting for a car — the same two
  -- states confirm-vehicle-map re-stages from. An 'ignored' row being reopened
  -- or a 'staged' row someone sent back is a person's decision; leave it.
  -- (OLD is referenced only inside this block: see the note in
  -- turo_bridge_reservations_guard about OLD during INSERT.)
  IF TG_OP = 'UPDATE' THEN
    IF OLD.sync_state NOT IN ('pending_match', 'conflict') THEN
      RETURN NEW;
    END IF;
  END IF;

  -- match_key is GENERATED as 'tid:' || lower(btrim(turo_vehicle_id)) and is
  -- UNIQUE per tenant, so this finds at most one mapping.
  SELECT m.id, m.vehicle_id
    INTO v_map_id, v_vehicle
    FROM public.turo_vehicle_map m
   WHERE m.tenant_id = NEW.tenant_id
     AND m.is_active
     AND m.match_key = 'tid:' || lower(v_tid);

  IF v_map_id IS NULL THEN
    RETURN NEW;
  END IF;

  NEW.vehicle_map_id           := v_map_id;
  NEW.matched_vehicle_id       := v_vehicle;
  NEW.match_basis              := 'turo_vehicle_id';
  NEW.vehicle_match_method     := 'listing_map';
  NEW.vehicle_match_confidence := 1.0;
  NEW.sync_state               := 'staged';
  NEW.state_reason             := 'vehicle matched by confirmed mapping ' || v_map_id::text;
  NEW.updated_at               := now();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.turo_bridge_apply_vehicle_map() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS turo_bridge_auto_stage_trg ON public.turo_bridge_reservations;
CREATE TRIGGER turo_bridge_auto_stage_trg
  BEFORE INSERT OR UPDATE ON public.turo_bridge_reservations
  FOR EACH ROW EXECUTE FUNCTION public.turo_bridge_apply_vehicle_map();

-- Backfill the rows already stuck. The trigger above returns early for these
-- (NEW.sync_state is 'staged'), and the guard accepts pending_match -> staged.
UPDATE public.turo_bridge_reservations r
   SET vehicle_map_id           = m.id,
       matched_vehicle_id       = m.vehicle_id,
       match_basis              = 'turo_vehicle_id',
       vehicle_match_method     = 'listing_map',
       vehicle_match_confidence = 1.0,
       sync_state               = 'staged',
       state_reason             = 'vehicle matched by confirmed mapping ' || m.id::text,
       updated_at               = now()
  FROM public.turo_vehicle_map m
 WHERE r.sync_state = 'pending_match'
   AND r.vehicle_map_id IS NULL
   AND nullif(btrim(r.turo_vehicle_id), '') IS NOT NULL
   AND m.tenant_id = r.tenant_id
   AND m.is_active
   AND m.match_key = 'tid:' || lower(btrim(r.turo_vehicle_id));

-- ------------------------------------------------------------ 2. reaper cron
-- Same staleness rule the function defaults to (5 minutes without a heartbeat).
DO $cron$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'turo-reap-stale-sync-jobs';
  PERFORM cron.schedule(
    'turo-reap-stale-sync-jobs',
    '*/5 * * * *',
    $job$SELECT public.turo_reap_stale_sync_jobs();$job$
  );
END
$cron$;
