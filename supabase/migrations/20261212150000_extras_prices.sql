-- Follows 20261212130000. rental_extras had row security switched off, so anyone, with no login,
-- could change any company's extras and prices. And any staff role could set an extra's price on a car.
-- Reading is unchanged (the booking site shows extras to visitors).
begin;

-- The people Settings > Extras lets edit: owner, admin, ops, and a manager with the Extras grant.
create or replace function public.can_edit_extras(p_tenant_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_super_admin(), false) or exists (
    select 1 from app_users au
     where au.auth_user_id = auth.uid() and au.is_active and au.tenant_id = p_tenant_id
       and (au.role in ('head_admin', 'admin', 'ops')
         or (au.role = 'manager'
             and exists (select 1 from manager_permissions mp where mp.app_user_id = au.id
                          and mp.tab_key = 'settings' and mp.access_level = 'editor')
             and exists (select 1 from manager_permissions mp where mp.app_user_id = au.id
                          and mp.tab_key = 'settings.extras' and mp.access_level = 'editor'))));
$$;

-- An extra's price on one car: whoever may price the car, or edit extras in Settings. Never ops.
-- The extra and the car must belong to the same company.
create or replace function public.can_price_extra(p_extra_id uuid, p_vehicle_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rental_extras e join vehicles v on v.id = p_vehicle_id and v.tenant_id = e.tenant_id
     where e.id = p_extra_id
       and (public.can_price_vehicle(v.id)
         or (public.can_edit_extras(e.tenant_id) and coalesce(public.get_user_role(auth.uid()), '') <> 'ops')));
$$;
grant execute on function public.can_edit_extras(uuid), public.can_price_extra(uuid, uuid)
  to anon, authenticated, service_role;

drop policy if exists "Public read active extras" on public.rental_extras;
drop policy if exists "Tenant users manage own extras" on public.rental_extras;
drop policy if exists "Anyone can view extras" on public.rental_extras;
drop policy if exists "Extras editors write extras" on public.rental_extras;
create policy "Anyone can view extras" on public.rental_extras for select using (true);
create policy "Extras editors write extras" on public.rental_extras for all to authenticated
  using (public.can_edit_extras(tenant_id)) with check (public.can_edit_extras(tenant_id));
alter table public.rental_extras enable row level security;

drop policy if exists "Tenant users can manage vehicle pricing" on public.rental_extras_vehicle_pricing;
drop policy if exists "Price editors write extra prices" on public.rental_extras_vehicle_pricing;
create policy "Price editors write extra prices" on public.rental_extras_vehicle_pricing for all to authenticated
  using (public.can_price_extra(extra_id, vehicle_id)) with check (public.can_price_extra(extra_id, vehicle_id));

commit;
