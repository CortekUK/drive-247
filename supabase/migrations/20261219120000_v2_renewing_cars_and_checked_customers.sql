-- feat-033 follow-up (Ghulam, 19 Dec 2026): two things a v1 company needs when it opens its v2 link.
-- v1 reads neither: no v1 screen, job or function uses what is added here.

-- 1. A rental that renews by itself keeps its car past the end of the week on paper.
-- public_vehicle_rentals gives only the dates, so v2 offered the car to the public from the
-- day the current week ends. This names the rentals that will renew; v2 reads them as having
-- no return date yet. A paused or finished renewal is not in the list: its end date is real.
create or replace function public.public_renewing_rentals(p_tenant_id uuid)
returns table(id uuid, vehicle_id uuid, start_date date)
language sql
stable security definer
set search_path to 'public'
as $function$
  select r.id, r.vehicle_id, r.start_date
  from public.rentals r
  where r.tenant_id = p_tenant_id
    and r.vehicle_id is not null
    and r.auto_extend_enabled is true
    and coalesce(r.auto_extend_paused, false) is false
    and coalesce(r.auto_extend_status, 'active') not in ('paused', 'ended')
    and (r.auto_extend_max_periods is null or coalesce(r.auto_extend_charge_count, 0) < r.auto_extend_max_periods)
    and r.status in ('Pending', 'Active')
$function$;
revoke all on function public.public_renewing_rentals(uuid) from public;
grant execute on function public.public_renewing_rentals(uuid) to anon, authenticated, service_role;

-- 2. v1 records an ID check in customers.identity_verification_status, v2 reads
-- customers.verification_status, and nothing carried the first to the second: every customer
-- checked in v1 read "Not verified" in v2. Only v2's own column is written, and only while v2
-- has never run a check of its own on that customer (verification_session_id is null).
create or replace function public.v2_carry_identity_status()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.verification_session_id is null then
    if new.identity_verification_status in ('verified', 'manually_verified') then
      if new.verification_status = 'not_verified' then new.verification_status := 'verified'; end if;
    elsif tg_op = 'UPDATE'
      and old.identity_verification_status in ('verified', 'manually_verified')
      and new.verification_status = 'verified' then
      new.verification_status := 'not_verified';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_v2_carry_identity_status on public.customers;
create trigger trg_v2_carry_identity_status
  before insert or update of identity_verification_status on public.customers
  for each row execute function public.v2_carry_identity_status();

-- The customers already checked. To undo: set verification_status back to 'not_verified' where
-- verification_session_id is null and verification_status = 'verified'.
update public.customers
   set verification_status = 'verified'
 where verification_status = 'not_verified'
   and verification_session_id is null
   and identity_verification_status in ('verified', 'manually_verified');
