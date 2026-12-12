-- feat-022 · Vehicles · ops staff can't change what a car is rented for or what it cost.
-- Hamza's recommendation, 11 Dec 2026, for Ghulam's open question "Ops can still
-- edit car prices. Is that intended?": ops run the day to day (handovers, status,
-- mileage, lockbox), setting prices is an admin's call.
--
-- Ops may still add a car (a new car needs its first rates) and change everything
-- else on an existing car. Head admin, admin, a manager with Vehicles = editor,
-- super admins and server code are not affected.

CREATE OR REPLACE FUNCTION public.vehicles_guard_price_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_price_cols text[] := ARRAY[
    -- what the car is rented for
    'daily_rent', 'weekly_rent', 'monthly_rent', 'security_deposit',
    'excess_mileage_rate', 'daily_mileage', 'weekly_mileage', 'monthly_mileage',
    'unlimited_mileage_price_daily', 'unlimited_mileage_price_weekly', 'unlimited_mileage_price_monthly',
    'commission_value_override',
    -- what the car cost
    'acquisition_type', 'acquisition_date', 'purchase_price', 'initial_payment',
    'monthly_payment', 'term_months', 'balloon', 'finance_start_date'];
  v_new jsonb := to_jsonb(NEW);
  v_old jsonb := to_jsonb(OLD);
  c text;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF COALESCE(public.is_super_admin(), false) THEN
    RETURN NEW;
  END IF;
  IF COALESCE(public.get_user_role(auth.uid()), '') <> 'ops' THEN
    RETURN NEW;
  END IF;
  FOREACH c IN ARRAY v_price_cols LOOP
    IF (v_new -> c) IS DISTINCT FROM (v_old -> c) THEN
      RAISE EXCEPTION 'Only an admin can change a car''s prices and costs.'
        USING ERRCODE = '42501';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vehicles_guard_price_update ON public.vehicles;
CREATE TRIGGER vehicles_guard_price_update
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_guard_price_update();
