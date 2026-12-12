-- Undo 20261211130000_vehicle_prices_admin_only.sql
DROP TRIGGER IF EXISTS vehicles_guard_price_update ON public.vehicles;
DROP FUNCTION IF EXISTS public.vehicles_guard_price_update();
