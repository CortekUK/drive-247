-- feat-024 privacy, phase 1: the functions the closed tables need. Adds only, changes nothing
-- that exists, so it is safe to apply before the sites that use it are deployed.

begin;

-- ── who is asking ───────────────────────────────────────────────────────────────────────────
create or replace function public.rls_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where auth_user_id = auth.uid());
$$;

create or replace function public.rls_staff_of(p_tenant uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from app_users
     where auth_user_id = auth.uid() and (tenant_id = p_tenant or is_super_admin)
  );
$$;

create or replace function public.rls_my_customer_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select customer_id from customer_users where auth_user_id = auth.uid();
$$;

-- ── what the booking site may know without a login: stock taken by other bookings ───────────
create or replace function public.public_extras_in_use(p_tenant_id uuid)
returns table (extra_id uuid, quantity integer, start_date date, end_date date, status text)
language sql stable security definer set search_path = public as $$
  select s.extra_id, s.quantity::integer, r.start_date, r.end_date, r.status
    from rental_extras_selections s join rentals r on r.id = s.rental_id
   where r.tenant_id = p_tenant_id;
$$;
revoke all on function public.public_extras_in_use(uuid) from public;
grant execute on function public.public_extras_in_use(uuid) to anon, authenticated, service_role;

-- ── the one change a renter makes to a booking themselves ───────────────────────────────────
create or replace function public.customer_set_extension_request(p_rental_id uuid, p_new_end_date date)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  -- A date asks for an extension; null takes the request back.
  update rentals
     set is_extended = p_new_end_date is not null, previous_end_date = p_new_end_date
   where id = p_rental_id
     and status = 'Active'
     and customer_id in (select rls_my_customer_ids())
     and (p_new_end_date is null or p_new_end_date > end_date);
  return found;
end $$;
revoke all on function public.customer_set_extension_request(uuid, date) from public, anon;
grant execute on function public.customer_set_extension_request(uuid, date) to authenticated, service_role;

commit;
