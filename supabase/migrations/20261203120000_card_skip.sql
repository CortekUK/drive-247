-- feat-021 · "Skip for now" on the card step (Neema's build spec, 2 Dec 2026).
--
-- 1. admin_settings.card_skip_enabled: the one switch. Off = today's signup,
--    card page included. Read by the public site through card_skip_enabled()
--    (admin_settings is staff-only), and by signup-provision with the service
--    role. "On if any row says on", like landing_version().
-- 2. tenants.booking_site_held: a skipper's booking site shows "Opening soon"
--    to the public until a card is added (Haris, 3 Dec: the "Publish" gate).
--    The booking site's middleware reads it with the anon key, so the column
--    is granted to anon (it says nothing private).
--    tenants.booking_preview_token: the owner's private preview link while the
--    site is held. NOT granted to anon; checked by booking_preview_ok().
-- 3. card_reminder_sends: one row per reminder email (day 1, 7, 12, 13), unique
--    per account and per email address, so a person with two accounts gets
--    each email once.
-- 4. card_add_links: the emails' "Add card" button. A hashed token that signs
--    the person in with a fresh one-time link when pressed (magic links
--    themselves expire within a day; these emails are read days later).
-- 5. admin_signups() gains card_on_file and card_skipped (Bryan's list).
-- 6. pg_cron: card-reminder-run every hour.
--
-- Idempotent.

-- ---------------------------------------------------------------- 1. switch
alter table public.admin_settings
  add column if not exists card_skip_enabled boolean not null default false;

comment on column public.admin_settings.card_skip_enabled is
  'feat-021: show "Skip for now, I''ll add it later" on the signup card step. Off = today''s signup. Super admin → Settings → Signup.';

create or replace function public.card_skip_enabled()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(bool_or(card_skip_enabled), false) from public.admin_settings;
$$;

comment on function public.card_skip_enabled() is
  'feat-021: whether the signup card step offers "Skip for now". The public site reads this; admin_settings itself is staff-only.';

revoke all on function public.card_skip_enabled() from public;
grant execute on function public.card_skip_enabled() to anon, authenticated, service_role;

-- ---------------------------------------------------------- 2. site on hold
alter table public.tenants
  add column if not exists booking_site_held boolean not null default false,
  add column if not exists booking_preview_token text;

comment on column public.tenants.booking_site_held is
  'feat-021: true while a signup that skipped the card has no card. The booking site shows "Opening soon" to the public; cleared when the card is added.';
comment on column public.tenants.booking_preview_token is
  'feat-021: the owner''s private preview link token while the booking site is held. Never exposed to anon; checked by booking_preview_ok().';

grant select (booking_site_held) on public.tenants to anon;

create or replace function public.booking_preview_ok(p_slug text, p_token text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenants t
     where t.slug = p_slug
       and t.booking_preview_token is not null
       and length(coalesce(p_token, '')) >= 20
       and t.booking_preview_token = p_token
  );
$$;

comment on function public.booking_preview_ok(text, text) is
  'feat-021: true when p_token is the tenant''s preview token, so the owner can see their held booking site.';

revoke all on function public.booking_preview_ok(text, text) from public;
grant execute on function public.booking_preview_ok(text, text) to anon, authenticated, service_role;

-- ------------------------------------------------------- 3. reminder sends
create table if not exists public.card_reminder_sends (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  auth_user_id uuid,
  email text not null,
  day smallint not null check (day in (1, 7, 12, 13)),
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed', 'skipped')),
  detail text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create unique index if not exists card_reminder_sends_tenant_day on public.card_reminder_sends (tenant_id, day);
create unique index if not exists card_reminder_sends_email_day on public.card_reminder_sends (lower(email), day);

alter table public.card_reminder_sends enable row level security;
revoke all on public.card_reminder_sends from anon, authenticated;

comment on table public.card_reminder_sends is
  'feat-021: the "Add card" reminder emails (day 1, 7, 12, 13). A row is claimed before sending, so each goes once per account and once per email address.';

-- ----------------------------------------------------------- 4. card links
create table if not exists public.card_add_links (
  token_hash text primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  auth_user_id uuid not null,
  source text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index if not exists card_add_links_tenant on public.card_add_links (tenant_id);

alter table public.card_add_links enable row level security;
revoke all on public.card_add_links from anon, authenticated;

comment on table public.card_add_links is
  'feat-021: the reminder emails'' "Add card" button. sha256 of the token only; pressing it signs the person in with a fresh one-time link and opens the card form.';

-- ---------------------------------------------------- 5. Bryan's signups list
drop function if exists public.admin_signups();

create function public.admin_signups()
returns table (
  auth_user_id uuid,
  email text,
  full_name text,
  phone text,
  city_state text,
  fleet_size text,
  heard_about text,
  heard_about_other text,
  plan_id text,
  signup_status text,
  company_name text,
  tenant_id uuid,
  tenant_slug text,
  subscription_status text,
  trial_end timestamptz,
  signed_up_at timestamptz,
  email_verified_at timestamptz,
  paid_at timestamptz,
  last_sign_in_at timestamptz,
  exit_offer_seen_at timestamptz,
  lead_step text,
  lead_id uuid,
  email_confirmed boolean,
  password_set boolean,
  card_on_file boolean,
  card_skipped boolean
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_super_admin() then
    raise exception 'Super admin access required' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    u.email::text,
    nullif(trim(coalesce(m->>'fullName', u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', l.full_name, '')), ''),
    coalesce(nullif(trim(sa.phone), ''), nullif(trim(m->>'phone'), ''), nullif(trim(l.phone), ''), nullif(trim(t.contact_phone), ''), nullif(trim(t.phone), '')),
    coalesce(nullif(trim(sa.city_state), ''), nullif(trim(m->>'cityState'), ''), nullif(trim(l.city_state), '')),
    coalesce(nullif(trim(sa.fleet_size), ''), nullif(trim(m->>'fleetSize'), ''), t.fleet_size, l.fleet_size),
    coalesce(sa.heard_about, m->>'heardAbout', l.heard_about),
    coalesce(sa.heard_about_other, l.heard_about_other),
    m->>'planId',
    m->>'status',
    coalesce(t.company_name, nullif(trim(m->'business'->>'companyName'), '')),
    t.id,
    t.slug,
    s.status::text,
    s.trial_end,
    u.created_at,
    nullif(m->>'emailVerifiedAt', '')::timestamptz,
    nullif(m->>'paidAt', '')::timestamptz,
    u.last_sign_in_at,
    sa.exit_offer_seen_at,
    l.last_step,
    l.id,
    not coalesce((u.raw_app_meta_data ->> 'd247_signup_email_pending')::boolean, false),
    not coalesce((u.raw_app_meta_data ->> 'd247_signup_password_pending')::boolean, false),
    -- feat-021: a card is on file once the subscription row carries one.
    -- Null when there is no portal yet (nothing to have a card on).
    case when t.id is null then null else s.card_last4 is not null end,
    coalesce((m->>'cardSkipped')::boolean, false)
  from auth.users u
  cross join lateral (select u.raw_app_meta_data->'d247_signup' as m) j
  left join lateral (
    select a.phone, a.city_state, a.fleet_size, a.heard_about::text as heard_about, a.heard_about_other, a.exit_offer_seen_at
      from signup_attribution a
     where a.auth_user_id = u.id
     order by a.updated_at desc nulls last
     limit 1
  ) sa on true
  left join lateral (
    select sl.* from signup_leads sl
     where sl.auth_user_id = u.id or lower(sl.email) = lower(u.email)
     order by sl.updated_at desc
     limit 1
  ) l on true
  left join tenants t on t.id = nullif(m->>'tenantId', '')::uuid
  left join lateral (
    select ts.status, ts.trial_end, ts.card_last4 from tenant_subscriptions ts
     where ts.tenant_id = t.id
     order by ts.created_at desc
     limit 1
  ) s on true
  where m is not null and jsonb_typeof(m) = 'object'

  union all

  select
    null::uuid,
    l.email,
    l.full_name,
    l.phone,
    l.city_state,
    l.fleet_size,
    l.heard_about,
    l.heard_about_other,
    l.plan_id,
    'lead'::text,
    null::text,
    null::uuid,
    null::text,
    null::text,
    null::timestamptz,
    l.created_at,
    null::timestamptz,
    null::timestamptz,
    null::timestamptz,
    null::timestamptz,
    l.last_step,
    l.id,
    null::boolean,
    null::boolean,
    null::boolean,
    false
  from (
    select distinct on (lower(coalesce(sl.email, sl.id::text))) sl.*
      from signup_leads sl
     where sl.auth_user_id is null
     order by lower(coalesce(sl.email, sl.id::text)), sl.updated_at desc
  ) l
  where not exists (
    select 1 from auth.users u2
     where lower(u2.email) = lower(l.email)
       and u2.raw_app_meta_data ? 'd247_signup'
  )

  order by 16 desc;
end;
$function$;

revoke all on function public.admin_signups() from public, anon;
grant execute on function public.admin_signups() to authenticated;

-- ------------------------------------------------------------------ 6. cron
-- The function decides who is due and claims each email before sending, so
-- extra runs are harmless. The URL is this project's own: staging is told
-- apart by its existing onboarding-call-reminder job, which already calls the
-- staging project (both projects share Northwind's id, so that can't be used).
do $cron$
declare
  v_url text := case
    when exists (select 1 from cron.job where jobname = 'onboarding-call-reminder' and command like '%csjouxrkblpsoihyejel%')
      then 'https://csjouxrkblpsoihyejel.supabase.co/functions/v1/card-reminder-run'
    else 'https://hviqoaokxvlancmftwuo.supabase.co/functions/v1/card-reminder-run'
  end;
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'card-reminder-run';
  perform cron.schedule(
    'card-reminder-run',
    '17 * * * *',
    format($job$
      SELECT net.http_post(
        url := %L,
        headers := jsonb_build_object('Content-Type', 'application/json',
                     'x-platform-secret',
                     (SELECT value FROM private.platform_config WHERE key = 'platform_notify_secret')),
        body := '{}'::jsonb);
    $job$, v_url)
  );
end
$cron$;

notify pgrst, 'reload schema';
