-- feat-024 privacy / feat-022 vehicles: Ghulam's answers of 12 Dec, on the side doors.
--   1. Nobody touches another company's data: car photos (rows and files) had no rule at all,
--      and an expense could be saved against another company's car.
--   2. Only an admin changes prices: a car's weekend and holiday prices live in their own
--      table, which any staff role could write.
-- Reading is unchanged: the booking site still shows photos and prices to visitors.
begin;

-- Who may change what a car costs to rent. The same people vehicles_guard_price_update allows.
create or replace function public.can_price_vehicle(p_vehicle_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from vehicles v
    where v.id = p_vehicle_id
      and public.can_edit_vehicles(v.tenant_id)
      and (coalesce(public.is_super_admin(), false) or coalesce(public.get_user_role(auth.uid()), '') <> 'ops'));
$$;

create or replace function public.can_edit_vehicle(p_vehicle_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from vehicles v where v.id = p_vehicle_id and public.can_edit_vehicles(v.tenant_id));
$$;

-- Expenses are written from the car's page and from the Expenses page, which managers are
-- given separately. The car must belong to the same company as the expense.
create or replace function public.can_write_vehicle_expense(p_tenant_id uuid, p_vehicle_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (p_vehicle_id is null or exists (select 1 from vehicles v where v.id = p_vehicle_id and v.tenant_id = p_tenant_id))
     and (public.can_edit_vehicles(p_tenant_id)
          or exists (select 1 from app_users au join manager_permissions mp on mp.app_user_id = au.id
                     where au.auth_user_id = auth.uid() and au.is_active and au.tenant_id = p_tenant_id
                       and au.role = 'manager' and mp.tab_key = 'expenses' and mp.access_level = 'editor'));
$$;

-- A photo file is named <car id>-<time>-<n>.<ext>.
create or replace function public.can_edit_vehicle_photo_file(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_super_admin(), false) or exists (
    select 1 from vehicles v where v.id::text = left(p_name, 36) and public.can_edit_vehicles(v.tenant_id));
$$;

create or replace function public.is_leftover_vehicle_photo(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-'
     and not exists (select 1 from vehicles v where v.id::text = left(p_name, 36))
     and exists (select 1 from app_users au where au.auth_user_id = auth.uid() and au.is_active
                 and au.role in ('head_admin', 'admin', 'ops', 'manager'));
$$;

revoke all on function public.can_price_vehicle(uuid), public.can_edit_vehicle(uuid),
  public.can_write_vehicle_expense(uuid, uuid), public.can_edit_vehicle_photo_file(text),
  public.is_leftover_vehicle_photo(text) from public;
grant execute on function public.can_price_vehicle(uuid), public.can_edit_vehicle(uuid),
  public.can_write_vehicle_expense(uuid, uuid), public.can_edit_vehicle_photo_file(text),
  public.is_leftover_vehicle_photo(text) to anon, authenticated, service_role;

-- Weekend and holiday prices
drop policy if exists "Tenant users can manage their vehicle pricing overrides" on public.vehicle_pricing_overrides;
drop policy if exists "Price editors write vehicle pricing overrides" on public.vehicle_pricing_overrides;
create policy "Price editors write vehicle pricing overrides" on public.vehicle_pricing_overrides
  for all to authenticated using (public.can_price_vehicle(vehicle_id)) with check (public.can_price_vehicle(vehicle_id));

-- Expenses ("tenant read vehicle_expenses" stays)
drop policy if exists "tenant manage vehicle_expenses" on public.vehicle_expenses;
drop policy if exists "Staff write their own cars' expenses" on public.vehicle_expenses;
create policy "Staff write their own cars' expenses" on public.vehicle_expenses
  for all to authenticated using (public.can_write_vehicle_expense(tenant_id, vehicle_id))
  with check (public.can_write_vehicle_expense(tenant_id, vehicle_id));

-- Photo rows: anyone looks, only the car's own staff change
drop policy if exists "Anyone can delete vehicle photos" on public.vehicle_photos;
drop policy if exists "Anyone can insert vehicle photos" on public.vehicle_photos;
drop policy if exists "Anyone can update vehicle photos" on public.vehicle_photos;
drop policy if exists "Car staff write vehicle photos" on public.vehicle_photos;
create policy "Car staff write vehicle photos" on public.vehicle_photos
  for all to authenticated using (public.can_edit_vehicle(vehicle_id)) with check (public.can_edit_vehicle(vehicle_id));
alter table public.vehicle_photos enable row level security;

-- Photo files
drop policy if exists "Anyone can delete vehicle photos" on storage.objects;
drop policy if exists "Anyone can update vehicle photos" on storage.objects;
drop policy if exists "Anyone can upload vehicle photos" on storage.objects;
drop policy if exists "vehicle-photos: car staff upload" on storage.objects;
drop policy if exists "vehicle-photos: car staff update" on storage.objects;
drop policy if exists "vehicle-photos: car staff delete" on storage.objects;
create policy "vehicle-photos: car staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'vehicle-photos' and public.can_edit_vehicle_photo_file(name));
create policy "vehicle-photos: car staff update" on storage.objects for update to authenticated
  using (bucket_id = 'vehicle-photos' and public.can_edit_vehicle_photo_file(name))
  with check (bucket_id = 'vehicle-photos' and public.can_edit_vehicle_photo_file(name));
-- The portal deletes a car first and its files after, so staff may also clear files whose car is gone.
create policy "vehicle-photos: car staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'vehicle-photos' and (public.can_edit_vehicle_photo_file(name) or public.is_leftover_vehicle_photo(name)));

commit;
