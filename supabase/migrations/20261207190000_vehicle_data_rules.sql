-- feat-022 · Vehicles · the rules the database must keep, whatever screen or API call writes.
-- Findings 1–40 of docs/application/feat-022-vehicles/findings-7-dec.md. Staging first.

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Who may change a car (findings 1, 40)
--    The portal's rule: viewer never writes; ops, admin and head_admin do; a
--    manager edits cars only with "vehicles" = editor. Rental screens also write
--    a car's status, lockbox code and mileage, so a manager who may edit rentals
--    but only view cars keeps exactly those columns.
-- ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.can_edit_vehicles(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(public.is_super_admin(), false) OR EXISTS (
    SELECT 1
    FROM public.app_users au
    WHERE au.auth_user_id = auth.uid()
      AND au.is_active = true
      AND au.tenant_id = p_tenant_id
      AND (
        au.role IN ('head_admin', 'admin', 'ops')
        OR (au.role = 'manager' AND EXISTS (
              SELECT 1 FROM public.manager_permissions mp
              WHERE mp.app_user_id = au.id
                AND mp.tab_key = 'vehicles'
                AND mp.access_level = 'editor'))
      )
  );
$$;
REVOKE ALL ON FUNCTION public.can_edit_vehicles(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_edit_vehicles(uuid) TO authenticated, service_role;

-- The ALL policy let every staff role do everything; the per-command policies below replace it.
DROP POLICY IF EXISTS tenant_isolation_vehicles ON public.vehicles;

DROP POLICY IF EXISTS "Users can insert vehicles for their tenant or super admin" ON public.vehicles;
CREATE POLICY "Users can insert vehicles for their tenant or super admin" ON public.vehicles
  FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_vehicles(tenant_id));

DROP POLICY IF EXISTS "Users can delete vehicles for their tenant or super admin" ON public.vehicles;
CREATE POLICY "Users can delete vehicles for their tenant or super admin" ON public.vehicles
  FOR DELETE TO authenticated
  USING (public.can_edit_vehicles(tenant_id));

DROP POLICY IF EXISTS "Users can update vehicles for their tenant or super admin" ON public.vehicles;
CREATE POLICY "Users can update vehicles for their tenant or super admin" ON public.vehicles
  FOR UPDATE TO authenticated
  USING (
    COALESCE(public.is_super_admin(), false)
    OR (tenant_id = public.get_user_tenant_id()
        AND COALESCE(public.get_user_role(auth.uid()), '') <> 'viewer')
  )
  WITH CHECK (
    COALESCE(public.is_super_admin(), false)
    OR (tenant_id = public.get_user_tenant_id()
        AND COALESCE(public.get_user_role(auth.uid()), '') <> 'viewer')
  );

-- A manager without car edit rights may still move status, lockbox code and mileage
-- (rental screens do that); anything else on the car is refused.
CREATE OR REPLACE FUNCTION public.vehicles_guard_operational_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_ops_cols text[] := ARRAY['status', 'lockbox_code', 'current_mileage', 'updated_at',
                             'last_service_date', 'last_service_mileage'];
BEGIN
  -- Server code (service role, SECURITY DEFINER functions) is not a person editing a car.
  IF current_user NOT IN ('authenticated', 'anon') OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF public.can_edit_vehicles(OLD.tenant_id) THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - v_ops_cols) IS DISTINCT FROM (to_jsonb(OLD) - v_ops_cols) THEN
    RAISE EXCEPTION 'You can view this car but not change it. Ask an admin for edit access to Vehicles.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS vehicles_guard_operational_update ON public.vehicles;
CREATE TRIGGER vehicles_guard_operational_update
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_guard_operational_update();

-- ───────────────────────────────────────────────────────────────────────────
-- 2. What strangers can read (finding 2)
--    A visitor reads only what the booking site shows. Staff of another company
--    no longer read this company's cars at all. (A signed-in renter still matches
--    the booking-site rule; columns cannot tell a renter from staff. See report.)
-- ───────────────────────────────────────────────────────────────────────────
REVOKE SELECT (purchase_price, acquisition_date, acquisition_type, balloon, initial_payment,
               monthly_payment, term_months, finance_start_date, sale_proceeds, disposal_buyer,
               disposal_notes, disposal_date, commission_type_override, commission_value_override,
               flat_fee_period_override, owner_id, ownership_assigned_at, paused_by, paused_reason,
               vin, warranty_start_date, warranty_end_date, has_service_plan,
               last_service_date, last_service_mileage, tesla_fleet_vehicle_id)
  ON public.vehicles FROM anon;

DROP POLICY IF EXISTS public_can_read_bookable_vehicles ON public.vehicles;
CREATE POLICY public_can_read_bookable_vehicles ON public.vehicles
  FOR SELECT TO anon
  USING (COALESCE(status, '') <> ALL (ARRAY['Disposed', 'Sold']));
CREATE POLICY renters_can_read_bookable_vehicles ON public.vehicles
  FOR SELECT TO authenticated
  USING (public.get_user_tenant_id() IS NULL
         AND COALESCE(status, '') <> ALL (ARRAY['Disposed', 'Sold']));

-- ───────────────────────────────────────────────────────────────────────────
-- 3. Plates (findings 3, 7, 8): one per company, compared trimmed and upper-case.
--    The index keeps the old name so every screen's duplicate message still matches.
-- ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.vehicles_normalise_reg()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.reg IS DISTINCT FROM OLD.reg THEN
    NEW.reg := upper(btrim(NEW.reg));
    IF NEW.reg IS NULL OR NEW.reg = '' THEN
      RAISE EXCEPTION 'A plate is required.' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS vehicles_normalise_reg ON public.vehicles;
CREATE TRIGGER vehicles_normalise_reg
  BEFORE INSERT OR UPDATE OF reg ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_normalise_reg();

ALTER TABLE public.vehicles DROP CONSTRAINT IF EXISTS vehicles_reg_key;
CREATE UNIQUE INDEX vehicles_reg_key ON public.vehicles (tenant_id, upper(btrim(reg)));

-- ───────────────────────────────────────────────────────────────────────────
-- 4. Pickup location must be this company's (finding 33)
-- ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.vehicles_check_pickup_location()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.pickup_location_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM pickup_locations p
       WHERE p.id = NEW.pickup_location_id AND p.tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'That pickup location belongs to another company.' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS vehicles_check_pickup_location ON public.vehicles;
CREATE TRIGGER vehicles_check_pickup_location
  BEFORE INSERT OR UPDATE OF pickup_location_id, tenant_id ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_check_pickup_location();

-- ───────────────────────────────────────────────────────────────────────────
-- 5. No negative money (findings 6, 36, 38)
-- ───────────────────────────────────────────────────────────────────────────
ALTER TABLE public.vehicles
  ADD CONSTRAINT vehicles_money_not_negative CHECK (
    COALESCE(daily_rent, 0) >= 0 AND COALESCE(weekly_rent, 0) >= 0 AND COALESCE(monthly_rent, 0) >= 0
    AND COALESCE(security_deposit, 0) >= 0 AND COALESCE(purchase_price, 0) >= 0
    AND COALESCE(excess_mileage_rate, 0) >= 0 AND COALESCE(initial_payment, 0) >= 0
    AND COALESCE(monthly_payment, 0) >= 0 AND COALESCE(balloon, 0) >= 0
    AND COALESCE(term_months, 0) >= 0 AND COALESCE(sale_proceeds, 0) >= 0
    AND COALESCE(unlimited_mileage_price_daily, 0) >= 0
    AND COALESCE(unlimited_mileage_price_weekly, 0) >= 0
    AND COALESCE(unlimited_mileage_price_monthly, 0) >= 0);

ALTER TABLE public.vehicle_pricing_overrides
  ADD CONSTRAINT vehicle_pricing_overrides_not_negative CHECK (
    COALESCE(fixed_price, 0) >= 0 AND COALESCE(custom_percent, 0) >= -100);

ALTER TABLE public.service_records
  ADD CONSTRAINT service_records_not_negative CHECK (
    COALESCE(cost, 0) >= 0 AND COALESCE(mileage, 0) >= 0);

ALTER TABLE public.rental_extras_vehicle_pricing
  ADD CONSTRAINT rental_extras_vehicle_pricing_not_negative CHECK (COALESCE(price, 0) >= 0);

-- ───────────────────────────────────────────────────────────────────────────
-- 6. What a car cost (finding 32): Lease is a contract like Finance; Other is its
--    price like Purchase. Changing the type swaps the line, never drops it.
-- ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.calculate_vehicle_book_cost(p_vehicle_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v record;
BEGIN
  SELECT acquisition_type, purchase_price, initial_payment, monthly_payment, term_months, balloon
    INTO v FROM vehicles WHERE id = p_vehicle_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;
  IF v.acquisition_type IN ('Finance', 'Lease') THEN
    RETURN COALESCE(v.initial_payment, 0)
         + COALESCE(v.monthly_payment, 0) * COALESCE(v.term_months, 0)
         + COALESCE(v.balloon, 0);
  END IF;
  RETURN COALESCE(v.purchase_price, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.pnl_post_acquisition(v_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v record;
BEGIN
  SELECT id, tenant_id, acquisition_date, purchase_price, acquisition_type,
         monthly_payment, initial_payment, term_months, balloon, finance_start_date
    INTO v FROM vehicles WHERE id = v_id;

  -- One acquisition line per car: clear whichever kind is there, then post the current one.
  DELETE FROM pnl_entries
   WHERE vehicle_id = v.id AND category = 'Acquisition'
     AND source_ref IN (v.id::text, 'FIN-UPFRONT:' || v.id::text);

  IF v.acquisition_type IN ('Purchase', 'Other')
     AND v.purchase_price IS NOT NULL AND v.purchase_price > 0 AND v.acquisition_date IS NOT NULL THEN
    INSERT INTO pnl_entries (vehicle_id, tenant_id, entry_date, side, category, amount, source_ref)
    VALUES (v.id, v.tenant_id, v.acquisition_date, 'Cost', 'Acquisition', v.purchase_price, v.id::text);
  ELSIF v.acquisition_type IN ('Finance', 'Lease')
     AND calculate_vehicle_book_cost(v.id) > 0 THEN
    INSERT INTO pnl_entries (vehicle_id, tenant_id, entry_date, side, category, amount, source_ref)
    VALUES (v.id, v.tenant_id, COALESCE(v.finance_start_date, v.acquisition_date, CURRENT_DATE),
            'Cost', 'Acquisition', calculate_vehicle_book_cost(v.id), 'FIN-UPFRONT:' || v.id::text);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_post_acquisition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT'
     OR OLD.acquisition_type IS DISTINCT FROM NEW.acquisition_type
     OR OLD.purchase_price IS DISTINCT FROM NEW.purchase_price
     OR OLD.acquisition_date IS DISTINCT FROM NEW.acquisition_date
     OR OLD.monthly_payment IS DISTINCT FROM NEW.monthly_payment
     OR OLD.initial_payment IS DISTINCT FROM NEW.initial_payment
     OR OLD.term_months IS DISTINCT FROM NEW.term_months
     OR OLD.balloon IS DISTINCT FROM NEW.balloon
     OR OLD.finance_start_date IS DISTINCT FROM NEW.finance_start_date THEN
    PERFORM pnl_post_acquisition(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 7. Selling a car (findings 14, 15, 17)
--    The cost is already in the ledger as the acquisition line, so the sale books
--    only the money received. Booking the loss as a cost counted the price twice.
-- ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.dispose_vehicle(p_vehicle_id uuid, p_disposal_date date, p_sale_proceeds numeric,
                                                  p_buyer text DEFAULT NULL, p_notes text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v           vehicles%ROWTYPE;
  v_book_cost numeric;
  v_result    numeric;
  v_reference text := 'dispose:' || p_vehicle_id::text;
BEGIN
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vehicle not found';
  END IF;
  IF auth.uid() IS NOT NULL AND NOT can_edit_vehicles(v.tenant_id) THEN
    RAISE EXCEPTION 'Not authorized to retire this vehicle' USING ERRCODE = '42501';
  END IF;
  IF p_disposal_date IS NULL OR p_disposal_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'The sale date can''t be in the future.' USING ERRCODE = '22023';
  END IF;
  IF v.acquisition_date IS NOT NULL AND p_disposal_date < v.acquisition_date THEN
    RAISE EXCEPTION 'The sale date can''t be before the car was acquired (%).', v.acquisition_date
      USING ERRCODE = '22023';
  END IF;
  IF p_sale_proceeds IS NULL OR p_sale_proceeds < 0 THEN
    RAISE EXCEPTION 'The sale price can''t be negative.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM rentals r WHERE r.vehicle_id = p_vehicle_id AND r.status IN ('Pending', 'Active')) THEN
    RAISE EXCEPTION 'A customer has an upcoming or current booking on this car. Cancel it or move it to another car first.'
      USING ERRCODE = '23P01';
  END IF;

  v_book_cost := calculate_vehicle_book_cost(p_vehicle_id);
  v_result := p_sale_proceeds - v_book_cost;

  UPDATE vehicles
     SET is_disposed = true, disposal_date = p_disposal_date, sale_proceeds = p_sale_proceeds,
         disposal_buyer = p_buyer, disposal_notes = p_notes, status = 'Disposed'
   WHERE id = p_vehicle_id;

  DELETE FROM pnl_entries WHERE reference = v_reference;
  IF p_sale_proceeds > 0 THEN
    INSERT INTO pnl_entries (vehicle_id, tenant_id, entry_date, side, category, amount, reference)
    VALUES (p_vehicle_id, v.tenant_id, p_disposal_date, 'Revenue', 'Disposal', p_sale_proceeds, v_reference);
  END IF;

  INSERT INTO vehicle_events (vehicle_id, event_type, summary, event_date)
  VALUES (p_vehicle_id, 'disposal',
          'Vehicle sold for ' || p_sale_proceeds ||
          CASE WHEN v_result > 0 THEN ' (gain ' || v_result || ')'
               WHEN v_result < 0 THEN ' (loss ' || abs(v_result) || ')'
               ELSE ' (break-even)' END,
          p_disposal_date);

  RETURN jsonb_build_object('success', true, 'book_cost', v_book_cost,
                            'sale_proceeds', p_sale_proceeds, 'gain_loss', v_result);
END;
$$;

-- Undo had no company check at all: anyone signed in could un-retire any car.
DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.undo_vehicle_disposal(uuid)'::regprocedure) INTO v_def;
  IF position('can_edit_vehicles' IN v_def) = 0 THEN
    v_def := replace(v_def,
      E'BEGIN\n  v_reference := ''dispose:'' || p_vehicle_id::text;',
      E'BEGIN\n  IF auth.uid() IS NOT NULL AND NOT can_edit_vehicles((SELECT tenant_id FROM vehicles WHERE id = p_vehicle_id)) THEN\n    RAISE EXCEPTION ''Not authorized to change this vehicle'' USING ERRCODE = ''42501'';\n  END IF;\n  v_reference := ''dispose:'' || p_vehicle_id::text;');
    IF position('can_edit_vehicles' IN v_def) = 0 THEN
      RAISE EXCEPTION 'undo_vehicle_disposal did not have the expected shape; not patched';
    END IF;
    EXECUTE v_def;
  END IF;
END;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 8. Deleting a car (findings 4, 34)
--    A car with any booking is retired, not deleted, so the booking keeps its car.
--    The file log tried to write an event for a car already gone.
-- ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.vehicles_refuse_delete_with_bookings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM rentals WHERE vehicle_id = OLD.id;
  IF n > 0 THEN
    RAISE EXCEPTION 'This car has % booking(s), so it can''t be deleted. Retire it instead: its bookings keep their car.', n
      USING ERRCODE = '23503';
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS vehicles_refuse_delete_with_bookings ON public.vehicles;
CREATE TRIGGER vehicles_refuse_delete_with_bookings
  BEFORE DELETE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_refuse_delete_with_bookings();

CREATE OR REPLACE FUNCTION public.log_vehicle_file_event()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_row    vehicle_files%ROWTYPE;
  v_tenant uuid;
BEGIN
  v_row := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  -- Deleting a whole car cascades to its files; the car is gone, so there is no Activity to write to.
  SELECT tenant_id INTO v_tenant FROM vehicles WHERE id = v_row.vehicle_id;
  IF NOT FOUND THEN
    RETURN v_row;
  END IF;
  INSERT INTO vehicle_events (vehicle_id, event_type, summary, reference_id, reference_table, tenant_id)
  VALUES (v_row.vehicle_id,
          CASE WHEN TG_OP = 'DELETE' THEN 'file_deleted' ELSE 'file_uploaded' END::vehicle_event_type,
          CASE WHEN TG_OP = 'DELETE' THEN 'Deleted file: ' ELSE 'Uploaded file: ' END || v_row.file_name,
          v_row.id, 'vehicle_files', COALESCE(v_row.tenant_id, v_tenant));
  RETURN v_row;
END;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 9. Bookings and the car's status (findings 5, 9)
-- ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.rentals_refuse_retired_vehicle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.vehicle_id IS NULL OR COALESCE(NEW.status, '') IN ('Cancelled', 'Rejected', 'Closed') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.vehicle_id IS NOT DISTINCT FROM OLD.vehicle_id THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM vehicles v WHERE v.id = NEW.vehicle_id
              AND (v.is_disposed OR v.status IN ('Disposed', 'Sold'))) THEN
    RAISE EXCEPTION 'This car has been retired and can''t be booked.' USING ERRCODE = '23P06';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS rentals_refuse_retired_vehicle ON public.rentals;
CREATE TRIGGER rentals_refuse_retired_vehicle
  BEFORE INSERT OR UPDATE OF vehicle_id ON public.rentals
  FOR EACH ROW EXECUTE FUNCTION public.rentals_refuse_retired_vehicle();

-- The car is Rented while ANY of its rentals is Active. Runs as definer so a rental
-- screen's user does not need car edit rights for the car's status to follow.
CREATE OR REPLACE FUNCTION public.update_vehicle_status_on_rental_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_id uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.vehicle_id ELSE NEW.vehicle_id END;
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.status = 'Active'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'Active' OR OLD.vehicle_id IS DISTINCT FROM NEW.vehicle_id) THEN
    UPDATE vehicles SET status = 'Rented'
     WHERE id = NEW.vehicle_id AND status IS DISTINCT FROM 'Rented' AND NOT COALESCE(is_disposed, false);
  END IF;

  -- A rental stopped holding a car: free it only if no other rental is Active on it.
  IF (TG_OP = 'DELETE' AND OLD.status = 'Active')
     OR (TG_OP = 'UPDATE' AND OLD.status = 'Active'
         AND (NEW.status IS DISTINCT FROM 'Active' OR OLD.vehicle_id IS DISTINCT FROM NEW.vehicle_id)) THEN
    UPDATE vehicles SET status = 'Available'
     WHERE id = OLD.vehicle_id AND status = 'Rented'
       AND NOT EXISTS (SELECT 1 FROM rentals r
                        WHERE r.vehicle_id = OLD.vehicle_id AND r.status = 'Active' AND r.id <> OLD.id);
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
