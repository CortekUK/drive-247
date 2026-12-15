-- feat-024 privacy, phase 1 (docs/application/feat-024-customers/privacy-plan.md).
--
-- The public booking site needs to know when a car is taken, not who took it. Until now it read
-- the rentals table directly (vehicle_id, dates, times, status), which needed rentals to be open
-- to everyone. This function gives exactly those columns for one company and nothing about the
-- renter, so rentals can be closed.
--
-- Callers keep their PostgREST filters: supabase.rpc('public_vehicle_rentals', { p_tenant_id })
-- .eq('vehicle_id', id).in('status', [...]) works on a set-returning function.

create or replace function public.public_vehicle_rentals(p_tenant_id uuid)
returns table (
  id uuid,
  rental_number text,
  vehicle_id uuid,
  start_date date,
  end_date date,
  pickup_time text,
  return_time text,
  status text
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.rental_number::text, r.vehicle_id, r.start_date, r.end_date,
         r.pickup_time::text, r.return_time::text, r.status::text
  from public.rentals r
  where r.tenant_id = p_tenant_id
$$;

revoke all on function public.public_vehicle_rentals(uuid) from public;
grant execute on function public.public_vehicle_rentals(uuid) to anon, authenticated, service_role;

comment on function public.public_vehicle_rentals(uuid) is
  'feat-024: when each car of a company is booked (dates, times, status). No renter details. For the public booking site.';
