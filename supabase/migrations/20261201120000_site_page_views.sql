-- Visits to the v2 booking website, for the Website dashboard in the portal.
-- One row per page a visitor opens. Written by the booking site's server
-- (service role); there is no insert policy, so the public key cannot write.
-- No names, emails or IP addresses are kept: a visitor is a random id from
-- their own browser.

create table if not exists public.site_page_views (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  visitor_id text not null,
  session_id text not null,
  path text not null,
  source text not null default 'direct',
  device text not null default 'desktop',
  signed_in boolean not null default false,
  created_at timestamptz not null default now(),
  constraint site_page_views_source_check check (source in ('google', 'maps', 'facebook', 'instagram', 'other_search', 'direct', 'other')),
  constraint site_page_views_device_check check (device in ('phone', 'tablet', 'desktop'))
);

create index if not exists site_page_views_tenant_time_idx on public.site_page_views (tenant_id, created_at desc);

alter table public.site_page_views enable row level security;

drop policy if exists "Tenant staff read their own site visits" on public.site_page_views;
create policy "Tenant staff read their own site visits" on public.site_page_views
  for select using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());

-- Everything the dashboard shows for one period, counted in the database so
-- the portal never downloads every visit. Runs as the caller, so the policy
-- above decides which tenant's visits it can see.
create or replace function public.site_analytics(p_tenant uuid, p_from timestamptz, p_to timestamptz, p_tz text default 'UTC')
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with v as (
    select * from public.site_page_views
    where tenant_id = p_tenant and created_at >= p_from and created_at < p_to
  ),
  named as (
    select *,
      case
        when path ~ '^/booking/[0-9a-fA-F-]{36}' then '/booking/car'
        when path like '/blog/%' then '/blog/post'
        else path
      end as page
    from v
  ),
  timed as (
    select page,
      extract(epoch from (lead(created_at) over (partition by session_id order by created_at) - created_at)) as secs
    from named
  )
  select jsonb_build_object(
    'visitors', (select count(distinct visitor_id) from v),
    'signed_in', (select count(distinct visitor_id) from v where signed_in),
    'looked', (select count(distinct visitor_id) from v where path like '/fleet%' or path like '/booking%'),
    'started', (select count(distinct visitor_id) from v where path ~ '^/booking/[0-9a-fA-F-]{36}'),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'visitors', n, 'signed_in', s) order by day), '[]'::jsonb)
      from (
        select (created_at at time zone p_tz)::date as day, count(distinct visitor_id) as n,
               count(distinct visitor_id) filter (where signed_in) as s
        from v group by 1
      ) d
    ),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('label', source, 'value', n) order by n desc), '[]'::jsonb)
      from (select source, count(distinct visitor_id) as n from v group by 1) s
    ),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('label', device, 'value', n) order by n desc), '[]'::jsonb)
      from (select device, count(distinct visitor_id) as n from v group by 1) s
    ),
    'pages', (
      select coalesce(jsonb_agg(jsonb_build_object('path', page, 'views', n, 'secs', secs) order by n desc), '[]'::jsonb)
      from (
        select n.page, count(*) as n,
               (select avg(least(t.secs, 1800)) from timed t where t.page = n.page and t.secs is not null) as secs
        from named n group by n.page order by count(*) desc limit 8
      ) p
    )
  );
$$;

grant execute on function public.site_analytics(uuid, timestamptz, timestamptz, text) to authenticated;
