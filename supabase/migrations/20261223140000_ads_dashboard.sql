-- Ads (Ghulam, 23 Dec 2026): a super admin tab with three connections and very
-- basic numbers.
--
--   Google Ads    OAuth (Google Ads API): visitors (clicks) per day
--   Meta Ads      OAuth (Marketing API): visitors (link clicks) per day
--   Landing page  our own visitor counter on drive-247.com: visitors per day
--
-- Tables:
--   ad_connections         one row per connected source: its status, the ad
--                          account it reads, the last sync and the last error.
--                          Super admins read it; the ads-connect function writes.
--   ad_connection_secrets  the OAuth token for a source (Google: refresh token,
--                          Meta: long-lived user token). Server only: no policy,
--                          revoked from every client role. The app keys (client
--                          id and secret, Google's developer token) are edge
--                          function env vars; only the per-account token, which
--                          is created by the Connect button, lives here.
--   ad_oauth_states        the one-time state of a Connect in progress (CSRF).
--   ad_daily_stats         the numbers fetched from Google and Meta, per day.
--   site_visitor_days      one row per visitor per day on the landing page,
--                          written by the site-visit function. A visitor is a
--                          random id kept in the browser; no IP, no name.
--
-- Functions:
--   site_visit_record(...)              server only: counts one page view
--   admin_landing_visitors(from, to)    super admins: visitors per day

create table if not exists public.ad_connections (
  provider       text primary key check (provider in ('google', 'meta', 'landing')),
  status         text not null default 'connected' check (status in ('connected', 'error')),
  account_id     text,
  account_name   text,
  currency       text,
  connected_by   uuid references public.app_users(id) on delete set null,
  connected_at   timestamptz not null default now(),
  last_sync_at   timestamptz,
  last_error     text,
  updated_at     timestamptz not null default now()
);
alter table public.ad_connections enable row level security;
drop policy if exists "Super admins read ad connections" on public.ad_connections;
create policy "Super admins read ad connections" on public.ad_connections
  for select to authenticated using (public.is_super_admin());
grant select on public.ad_connections to authenticated;

create table if not exists public.ad_connection_secrets (
  provider    text primary key check (provider in ('google', 'meta')),
  token       text not null,
  -- Meta: when the long-lived token runs out (about 60 days).
  expires_at  timestamptz,
  -- Accounts found at Connect, kept until one is picked.
  accounts    jsonb,
  updated_at  timestamptz not null default now()
);
alter table public.ad_connection_secrets enable row level security;
revoke all on public.ad_connection_secrets from public, anon, authenticated;

create table if not exists public.ad_oauth_states (
  state       text primary key,
  provider    text not null check (provider in ('google', 'meta')),
  created_by  uuid references public.app_users(id) on delete cascade,
  expires_at  timestamptz not null default now() + interval '15 minutes',
  created_at  timestamptz not null default now()
);
alter table public.ad_oauth_states enable row level security;
revoke all on public.ad_oauth_states from public, anon, authenticated;

create table if not exists public.ad_daily_stats (
  provider     text not null check (provider in ('google', 'meta')),
  day          date not null,
  visitors     integer not null default 0,
  impressions  bigint not null default 0,
  spend        numeric(14, 2) not null default 0,
  updated_at   timestamptz not null default now(),
  primary key (provider, day)
);
alter table public.ad_daily_stats enable row level security;
drop policy if exists "Super admins read ad stats" on public.ad_daily_stats;
create policy "Super admins read ad stats" on public.ad_daily_stats
  for select to authenticated using (public.is_super_admin());
grant select on public.ad_daily_stats to authenticated;

create table if not exists public.site_visitor_days (
  day         date not null,
  visitor_id  text not null check (length(visitor_id) between 8 and 64),
  -- Where the first visit of the day came from: google_ads, meta_ads,
  -- search, referral or direct.
  source      text not null default 'direct',
  first_path  text,
  referrer    text,
  pageviews   integer not null default 1,
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  primary key (day, visitor_id)
);
create index if not exists site_visitor_days_day on public.site_visitor_days (day);
alter table public.site_visitor_days enable row level security;
revoke all on public.site_visitor_days from public, anon, authenticated;

-- One page view. The first view of the day decides where the visitor came from.
create or replace function public.site_visit_record(
  p_visitor  text,
  p_source   text,
  p_path     text,
  p_referrer text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.site_visitor_days (day, visitor_id, source, first_path, referrer)
  values (
    (now() at time zone 'America/New_York')::date,
    p_visitor,
    coalesce(nullif(p_source, ''), 'direct'),
    left(p_path, 300),
    left(p_referrer, 300)
  )
  on conflict (day, visitor_id) do update
    set pageviews = public.site_visitor_days.pageviews + 1,
        last_at   = now();
$$;
revoke all on function public.site_visit_record(text, text, text, text) from public, anon, authenticated;
grant execute on function public.site_visit_record(text, text, text, text) to service_role;

-- Visitors per day, every day in the range (0 where nobody came), with the
-- split by where they came from.
create or replace function public.admin_landing_visitors(p_from date, p_to date)
returns table (day date, visitors integer, pageviews integer, google_ads integer, meta_ads integer, search integer, referral integer, direct integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only Drive247 super admins can see this' using errcode = '42501';
  end if;
  return query
  select
    d::date,
    count(v.visitor_id)::int,
    coalesce(sum(v.pageviews), 0)::int,
    count(*) filter (where v.source = 'google_ads')::int,
    count(*) filter (where v.source = 'meta_ads')::int,
    count(*) filter (where v.source = 'search')::int,
    count(*) filter (where v.source = 'referral')::int,
    count(*) filter (where v.source = 'direct')::int
  from generate_series(p_from, p_to, interval '1 day') d
  left join public.site_visitor_days v on v.day = d::date
  group by d
  order by d;
end;
$$;
revoke all on function public.admin_landing_visitors(date, date) from public, anon;
grant execute on function public.admin_landing_visitors(date, date) to authenticated;
