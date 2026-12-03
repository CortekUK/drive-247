-- feat-018 · The Drive247 vehicle finder, version 1 (Bryan's document, item 3).
--
-- A renter enters a zip code on drive-247.com and sees cars from fully operational companies near it;
-- "Book" sends them to that car on the company's own booking site. No accounts, payments or reviews on
-- the Drive247 side. Distances are worked out in the browser from public Census zip centres.
--
-- Fully operational is the same as Health's first tab (feat-009): a live company, paying (subscription
-- active, not on trial), website published, at least one car, Stripe connected, Bonzah form sent, and
-- not paused. Only cars on the website with a daily price are listed. Nothing private leaves: names,
-- prices, one photo (the plate-hidden one where the company hides plates) and the company's zip.

create or replace function public.vehicle_finder_cars()
returns table (
  tenant_slug text, company_name text, booking_base_url text, operator_zip text, currency_code text,
  vehicle_id uuid, vehicle_name text, photo_url text, daily_rent numeric, car_url text
)
language sql stable security definer set search_path = public, pg_temp as $$
  with ops as (
    select t.*,
      coalesce(
        nullif(substring((select s.content->>'zip' from cms_pages p join cms_page_sections s on s.page_id = p.id
                          where p.tenant_id = t.id and p.slug = 'site-settings' and p.status = 'published' and s.section_key = 'contact'
                          limit 1) from '\d{5}'), ''),
        substring(coalesce(t.address, '') from '\d{5}')
      ) as zip,
      case when t.custom_domain_live_at is not null and t.custom_booking_domain is not null
           then 'https://' || regexp_replace(regexp_replace(t.custom_booking_domain, '^https?://', ''), '/.*$', '')
           else 'https://' || t.slug || '.drive-247.com' end as base
    from tenants t
    where t.tenant_type = 'production' and t.status = 'active'
      and public.tenant_pause_ends_at(t.id) is null
      and exists (select 1 from tenant_subscriptions s where s.tenant_id = t.id and s.status = 'active')
      and exists (select 1 from cms_pages p where p.tenant_id = t.id and p.status = 'published')
      and exists (select 1 from bonzah_onboarding_submissions b where b.tenant_id = t.id and b.status in ('pending', 'approved'))
      and (t.own_stripe_account_id is not null or t.own_stripe_test_account_id is not null
           or (coalesce(t.stripe_onboarding_complete, false) and t.stripe_account_status = 'active'))
  )
  select o.slug, coalesce(o.company_name, o.slug), o.base, o.zip, coalesce(o.currency_code, 'USD'),
         v.id, trim(concat_ws(' ', v.year::text, v.make, v.model)),
         coalesce(
           (select case when coalesce(o.hide_vehicle_registration, false) and ph.redaction_status = 'redacted' and ph.redacted_url is not null
                        then ph.redacted_url else ph.photo_url end
              from vehicle_photos ph where ph.vehicle_id = v.id order by ph.display_order nulls last, ph.created_at limit 1),
           v.photo_url),
         v.daily_rent,
         case when o.portal_experience = 'v2' then o.base || '/booking/' || v.id else o.base end
  from ops o
  join vehicles v on v.tenant_id = o.id
  where o.zip is not null
    and coalesce(v.show_on_website, true) and not coalesce(v.is_disposed, false) and not coalesce(v.is_paused, false)
    and coalesce(v.daily_rent, 0) > 0;
$$;
revoke all on function public.vehicle_finder_cars() from public;
grant execute on function public.vehicle_finder_cars() to anon, authenticated;

-- Click-outs, so each company can be shown how many renters we sent them.
create table if not exists public.finder_clicks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  search_zip text check (search_zip ~ '^\d{5}$'),
  clicked_at timestamptz not null default now()
);
create index if not exists finder_clicks_tenant on public.finder_clicks (tenant_id, clicked_at desc);
alter table public.finder_clicks enable row level security;
drop policy if exists "staff and admins read finder clicks" on public.finder_clicks;
create policy "staff and admins read finder clicks" on public.finder_clicks
  for select to authenticated using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());

-- The page records a click through this; it only accepts a car the finder actually lists.
create or replace function public.record_finder_click(p_vehicle_id uuid, p_zip text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tenant uuid;
begin
  select v.tenant_id into v_tenant from vehicles v
   where v.id = p_vehicle_id and exists (select 1 from public.vehicle_finder_cars() f where f.vehicle_id = p_vehicle_id);
  if v_tenant is null then return; end if;
  insert into finder_clicks (tenant_id, vehicle_id, search_zip)
  values (v_tenant, p_vehicle_id, case when p_zip ~ '^\d{5}$' then p_zip end);
end $$;
revoke all on function public.record_finder_click(uuid, text) from public;
grant execute on function public.record_finder_click(uuid, text) to anon, authenticated;
