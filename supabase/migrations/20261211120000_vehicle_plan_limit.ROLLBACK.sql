-- Undo 20261211120000_vehicle_plan_limit.sql
DROP TRIGGER IF EXISTS vehicles_enforce_plan_limit ON public.vehicles;
DROP FUNCTION IF EXISTS public.vehicles_enforce_plan_limit();
DROP FUNCTION IF EXISTS public.vehicle_plan_limit(uuid);
