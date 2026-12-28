-- feat-022 · Vehicles: every line of a car's Activity carries its company.
--
-- dispose_vehicle, undo_vehicle_disposal and the expense trigger wrote their
-- vehicle_events rows without tenant_id. The Activity window reads by company, so
-- a retire, its undo, and every expense added or removed never showed there.
-- Filled in one place, so a function that forgets the company can't lose a line.

CREATE OR REPLACE FUNCTION public.vehicle_events_set_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.tenant_id IS NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM vehicles WHERE id = NEW.vehicle_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vehicle_events_set_company ON public.vehicle_events;
CREATE TRIGGER vehicle_events_set_company
  BEFORE INSERT ON public.vehicle_events
  FOR EACH ROW EXECUTE FUNCTION public.vehicle_events_set_company();

-- The lines already written without one.
UPDATE public.vehicle_events e
SET tenant_id = v.tenant_id
FROM public.vehicles v
WHERE v.id = e.vehicle_id
  AND e.tenant_id IS NULL
  AND v.tenant_id IS NOT NULL;
