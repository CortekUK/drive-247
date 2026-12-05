-- Turo Sync: the operator decides what comes in (5 Dec 2026).
--
-- Ghulam: "if he wants to sync 9 out of 10 things and not 1, that's up to him".
-- Three choices, all per company:
--
-- 1. tenants.turo_auto_import — after each sync the extension imports every
--    Ready trip by itself. Off: trips wait in Turo Sync until a person imports
--    them. Default ON, which is how it already behaves, so nobody's flow
--    changes until they choose. turo-bridge-promote reads it.
--
-- 2. turo_sync_car_exclusions — Turo cars the company does not want synced.
--    A trip on a switched-off car is set aside ('ignored', reason 'car not
--    synced') as it arrives, so it is never imported. Rentals already imported
--    are left as they are. Switching the car back on returns its set-aside
--    trips to the queue (turo-sync-choices does that).
--
-- 3. One trip skipped: sync_state 'ignored' with reason 'skipped by operator'.
--    Uses the existing state, which needs ignored_by + ignored_at (a person).
--    Ingest never rewrites sync_state on an existing row, so a skipped trip
--    stays skipped on every later sync. No schema change needed.
--
-- Writes go through the turo-sync-choices edge function (service role);
-- staff can read their own company's rows.
--
-- Safe to run twice.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS turo_auto_import boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.tenants.turo_auto_import IS
  'Turo Sync: true = the extension imports Ready trips after each sync; false = trips wait for a person to import them.';

CREATE TABLE IF NOT EXISTS public.turo_sync_car_exclusions (
  tenant_id       uuid        NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  turo_vehicle_id text        NOT NULL CHECK (btrim(turo_vehicle_id) <> ''),
  excluded_by     uuid        NOT NULL REFERENCES public.app_users (id),
  excluded_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, turo_vehicle_id)
);

ALTER TABLE public.turo_sync_car_exclusions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS turo_sync_car_exclusions_read ON public.turo_sync_car_exclusions;
CREATE POLICY turo_sync_car_exclusions_read ON public.turo_sync_car_exclusions
  FOR SELECT TO authenticated
  USING (tenant_id = public.get_user_tenant_id() OR public.is_super_admin());

REVOKE INSERT, UPDATE, DELETE ON public.turo_sync_car_exclusions FROM anon, authenticated;
GRANT SELECT ON public.turo_sync_car_exclusions TO authenticated;

-- The auto-stage trigger from 20261205120000, now also setting aside trips on
-- a switched-off car. The exclusion is checked FIRST: a switched-off car's
-- trip must not be staged even when the car is matched.
CREATE OR REPLACE FUNCTION public.turo_bridge_apply_vehicle_map()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_tid      text;
  v_map_id   uuid;
  v_vehicle  uuid;
  v_excl_by  uuid;
BEGIN
  v_tid := nullif(btrim(NEW.turo_vehicle_id), '');

  -- ---- 1. a switched-off car: set the trip aside ---------------------------
  -- Only trips still waiting (pending_match / staged / conflict). Imported and
  -- cancellation rows are never touched here, nor a trip that already has a
  -- rental and is only flagged "Needs a look" (Turo moved it or re-dated it).
  IF v_tid IS NOT NULL AND NEW.sync_state IN ('pending_match', 'staged', 'conflict')
     AND NEW.promoted_rental_id IS NULL THEN
    SELECT e.excluded_by INTO v_excl_by
      FROM public.turo_sync_car_exclusions e
     WHERE e.tenant_id = NEW.tenant_id
       AND lower(btrim(e.turo_vehicle_id)) = lower(v_tid);
    IF FOUND THEN
      NEW.sync_state   := 'ignored';
      NEW.ignored_by   := v_excl_by;
      NEW.ignored_at   := now();
      NEW.state_reason := 'car not synced';
      NEW.updated_at   := now();
      RETURN NEW;
    END IF;
  END IF;

  -- ---- 2. a car already matched: stage the trip -----------------------------
  IF NEW.sync_state IS DISTINCT FROM 'pending_match' OR NEW.vehicle_map_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF v_tid IS NULL THEN
    RETURN NEW;
  END IF;

  -- On UPDATE, only rows that were already waiting for a car, or an 'ignored'
  -- row being reopened (it goes back to pending_match, one legal step).
  IF TG_OP = 'UPDATE' THEN
    IF OLD.sync_state NOT IN ('pending_match', 'conflict', 'ignored') THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT m.id, m.vehicle_id
    INTO v_map_id, v_vehicle
    FROM public.turo_vehicle_map m
   WHERE m.tenant_id = NEW.tenant_id
     AND m.is_active
     AND m.match_key = 'tid:' || lower(v_tid);

  IF v_map_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- ignored -> staged is not a legal single step in the guard; a reopened row
  -- stays pending_match with its car attached, and turo-sync-choices stages it
  -- with a second update straight after (pending_match -> staged is legal).
  IF TG_OP = 'UPDATE' AND OLD.sync_state = 'ignored' THEN
    NEW.vehicle_map_id           := v_map_id;
    NEW.matched_vehicle_id       := v_vehicle;
    NEW.match_basis              := 'turo_vehicle_id';
    NEW.vehicle_match_method     := 'listing_map';
    NEW.vehicle_match_confidence := 1.0;
    NEW.updated_at               := now();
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
