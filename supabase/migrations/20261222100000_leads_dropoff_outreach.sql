-- =============================================================================
-- Leads, part 1 (Ghulam, 21 Dec 2026): Brian's lead flow.
--
-- A LEAD is someone who started the drive-247.com signup and has no portal
-- (no company) yet, whether or not they typed a card or made a login. Once a
-- portal exists they are a CUSTOMER and never a lead again.
--
-- What this adds:
--   1. signup_leads: the PostHog ids of the visit (so admin opens that
--      person's own recording) and when the drop-off messages went out.
--   2. lead_outreach_settings: ONE editable drop-off email + SMS, the delay,
--      who on our side is told, and the lead line number (a placeholder until
--      Drive247 has its own number: SMS is logged "not sent" until then).
--   3. lead_events: everything that happened to a lead, one row each (step
--      reached, email/SMS sent with the provider's status, team alerts, call
--      booked). Steps are logged by a trigger on signup_leads.
--   4. lead_call_bookings: a call a lead booked on Brian's calendar from the
--      public page. onboarding_call_slot_problem now treats these as taken,
--      so the portal's own booking and a lead's booking never overlap.
--   5. admin_leads(): the leads list. lead_call_calendar() / book_lead_call():
--      the public booking page.
--   6. pg_cron: lead-dropoff-run every 10 minutes.
--
-- Leads created before this migration ran are never messaged automatically
-- (lead_outreach_settings.starts_from), so the old backlog is not emailed.
-- =============================================================================

begin;

-- ── 1. signup_leads ─────────────────────────────────────────────────────────

alter table public.signup_leads
  add column if not exists posthog_distinct_id text,
  add column if not exists posthog_session_ids text[] not null default '{}',
  add column if not exists dropoff_sent_at timestamptz;

comment on column public.signup_leads.posthog_distinct_id is
  'PostHog distinct id of the browser that saved this lead; admin links to that person''s recordings.';
comment on column public.signup_leads.posthog_session_ids is
  'PostHog session (replay) ids seen on this lead''s saves, oldest first, at most 20.';
comment on column public.signup_leads.dropoff_sent_at is
  'When lead-dropoff-run handled this lead (email/SMS/team alert). Null = not yet.';

-- ── 2. settings ─────────────────────────────────────────────────────────────

create table if not exists public.lead_outreach_settings (
  id               boolean primary key default true check (id),
  is_enabled       boolean not null default true,
  -- Minutes after the lead's last activity before the drop-off messages go.
  delay_minutes    integer not null default 60 check (delay_minutes between 10 and 10080),
  -- Leads created before this are never messaged automatically.
  starts_from      timestamptz not null default now(),
  email_subject    text not null default '{{first_name}}, can we help you finish setting up?'
                     check (length(email_subject) between 1 and 200),
  email_body       text not null default
'Hi {{first_name}},

You started setting up your Drive247 account but stopped at the {{step}} step. Did something get in the way?

If you have a question, or something didn''t work the way you expected, we''d love to help. Book a free call with {{host_name}} and we''ll set up your account with you, step by step. It only takes a few minutes.

You can also pick up where you left off at {{signup_link}}

Thanks,
The Drive247 team'
                     check (length(email_body) between 1 and 5000),
  sms_enabled      boolean not null default true,
  sms_body         text not null default
'Hi {{first_name}}, it''s {{host_name}} from Drive247. I saw you started setting up your account. Need a hand? Book a quick call with me: {{booking_link}}'
                     check (length(sms_body) between 1 and 640),
  -- Who on our side is emailed when a lead drops off.
  alert_emails     text[] not null default '{}',
  -- The US number lead texts and calls come from. A 555 number is a placeholder.
  lead_line_number text not null default '+15555550247' check (length(lead_line_number) <= 20),
  updated_at       timestamptz not null default now(),
  updated_by       uuid
);

insert into public.lead_outreach_settings (id) values (true) on conflict (id) do nothing;

alter table public.lead_outreach_settings enable row level security;
drop policy if exists "Super admins read lead outreach settings" on public.lead_outreach_settings;
create policy "Super admins read lead outreach settings" on public.lead_outreach_settings
  for select using (public.is_super_admin());
drop policy if exists "Super admins change lead outreach settings" on public.lead_outreach_settings;
create policy "Super admins change lead outreach settings" on public.lead_outreach_settings
  for update using (public.is_super_admin()) with check (public.is_super_admin());
grant select, update on public.lead_outreach_settings to authenticated;

-- ── 3. lead_events ──────────────────────────────────────────────────────────

create table if not exists public.lead_events (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.signup_leads(id) on delete cascade,
  -- started | step | dropoff_email | dropoff_sms | team_alert | team_push |
  -- call_booked | call_cancelled | test_email | test_sms | note
  kind        text not null check (length(kind) <= 40),
  channel     text check (channel is null or channel in ('email', 'sms', 'push', 'system', 'call')),
  recipient   text,
  status      text not null default 'ok' check (status in ('ok', 'sent', 'failed', 'skipped')),
  -- The provider's HTTP answer (Resend / Telnyx), when there was one.
  http_status integer,
  summary     text not null,
  detail      jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists lead_events_lead_idx on public.lead_events (lead_id, created_at);

alter table public.lead_events enable row level security;
drop policy if exists "Super admins read lead events" on public.lead_events;
create policy "Super admins read lead events" on public.lead_events
  for select using (public.is_super_admin());
grant select on public.lead_events to authenticated;

create or replace function public.lead_step_label(p_step text)
returns text
language sql
immutable
as $$
  select case p_step
    when 'details'  then 'Your details'
    when 'business' then 'Business'
    when 'card'     then 'Card'
    when 'done'     then 'Finished'
    else coalesce(p_step, 'Your details') end
$$;

-- Steps are logged as they happen, so the lead log needs no extra calls.
create or replace function public.signup_leads_log_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.lead_events (lead_id, kind, channel, summary, detail)
    values (new.id, 'started', 'system',
            'Started signup, reached ' || public.lead_step_label(new.last_step),
            jsonb_build_object('step', new.last_step));
  elsif new.last_step is distinct from old.last_step then
    insert into public.lead_events (lead_id, kind, channel, summary, detail)
    values (new.id, 'step', 'system',
            'Reached ' || public.lead_step_label(new.last_step),
            jsonb_build_object('from', old.last_step, 'step', new.last_step));
  end if;
  if tg_op = 'UPDATE' and new.auth_user_id is not null and old.auth_user_id is null then
    insert into public.lead_events (lead_id, kind, channel, summary)
    values (new.id, 'step', 'system', 'Made a login (no portal yet)');
  end if;
  return new;
end $$;

drop trigger if exists signup_leads_log_events on public.signup_leads;
create trigger signup_leads_log_events
  after insert or update of last_step, auth_user_id on public.signup_leads
  for each row execute function public.signup_leads_log_events();

-- ── 4. lead calls on Brian's calendar ───────────────────────────────────────

create table if not exists public.lead_call_bookings (
  id                uuid primary key default gen_random_uuid(),
  lead_id           uuid references public.signup_leads(id) on delete set null,
  name              text not null check (length(trim(name)) between 1 and 120),
  email             text not null check (position('@' in email) > 1 and length(email) <= 254),
  phone             text check (phone is null or length(phone) <= 40),
  notes             text check (notes is null or length(notes) <= 1000),
  starts_at         timestamptz not null,
  ends_at           timestamptz not null,
  customer_timezone text,
  status            text not null default 'booked' check (status in ('booked', 'cancelled', 'completed', 'missed')),
  cancelled_at      timestamptz,
  created_at        timestamptz not null default now(),
  check (ends_at > starts_at)
);

create unique index if not exists lead_call_bookings_one_per_slot
  on public.lead_call_bookings (starts_at) where status = 'booked';
create index if not exists lead_call_bookings_lead_idx on public.lead_call_bookings (lead_id);

alter table public.lead_call_bookings enable row level security;
drop policy if exists "Super admins read lead calls" on public.lead_call_bookings;
create policy "Super admins read lead calls" on public.lead_call_bookings
  for select using (public.is_super_admin());
grant select on public.lead_call_bookings to authenticated;

-- The one place that decides a free time now also counts lead calls as taken.
-- Body otherwise identical to 20261128100000 (checked against both projects).
create or replace function public.onboarding_call_slot_problem(
  s             public.onboarding_call_settings,
  p_starts_at   timestamptz,
  p_now         timestamptz,
  p_skip_notice boolean default false,
  p_exclude     uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_end   timestamptz := p_starts_at + make_interval(mins => s.duration_minutes);
  v_local timestamp   := p_starts_at at time zone s.timezone;
  v_fit   text;
begin
  if not s.is_accepting then return 'not_accepting'; end if;
  if p_starts_at <= p_now then return 'past'; end if;
  if not p_skip_notice and p_starts_at < p_now + make_interval(hours => s.min_notice_hours) then return 'too_soon'; end if;
  if p_starts_at > p_now + make_interval(days => s.max_days_ahead) then return 'too_far'; end if;
  if v_local::date = any (s.blocked_dates) then return 'day_off'; end if;
  v_fit := public.onboarding_call_fit(s, p_starts_at, v_end, true);
  if v_fit is not null then return v_fit; end if;
  -- A wall time that happens twice (clocks going back) is offered once:
  -- the occurrence Postgres reads the wall time as (spec 02.18).
  if (v_local at time zone s.timezone) <> p_starts_at then return 'off_grid'; end if;
  if exists (select 1 from public.onboarding_call_blocks k
              where k.starts_at < v_end and k.ends_at > p_starts_at) then
    return 'blocked';
  end if;
  if exists (select 1 from public.onboarding_call_bookings b
              where b.status = 'booked'
                and b.id is distinct from p_exclude
                and b.starts_at < v_end + make_interval(mins => s.buffer_minutes)
                and b.ends_at + make_interval(mins => s.buffer_minutes) > p_starts_at) then
    return 'taken';
  end if;
  -- Leads' calls from the public booking page (Leads, 21 Dec 2026).
  if exists (select 1 from public.lead_call_bookings b
              where b.status = 'booked'
                and b.id is distinct from p_exclude
                and b.starts_at < v_end + make_interval(mins => s.buffer_minutes)
                and b.ends_at + make_interval(mins => s.buffer_minutes) > p_starts_at) then
    return 'taken';
  end if;
  return null;
end $$;

-- The public booking page: Brian's card and his free times. Nothing private.
create or replace function public.lead_call_calendar()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s public.onboarding_call_settings;
begin
  select * into s from public.onboarding_call_settings where id;
  if s.id is null then
    return jsonb_build_object('accepting', false, 'slots', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'accepting',        s.is_accepting,
    'host_name',        s.host_name,
    'host_title',       s.host_title,
    'host_photo_url',   s.host_photo_url,
    'duration_minutes', s.duration_minutes,
    'timezone',         s.timezone,
    'slots', coalesce((select jsonb_agg(x order by x)
                         from public.onboarding_call_free_slots(s, now(), false, null) x), '[]'::jsonb));
end $$;

-- Book (or move) a lead's call. Called by the lead-call-book edge function
-- (service role) so it can send the emails; never by the browser directly.
create or replace function public.book_lead_call(
  p_lead      uuid,
  p_starts_at timestamptz,
  p_name      text,
  p_email     text,
  p_phone     text default null,
  p_notes     text default null,
  p_timezone  text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s       public.onboarding_call_settings;
  v_lead  uuid;
  v_old   public.lead_call_bookings;
  v_code  text;
  v_end   timestamptz;
  v_id    uuid;
  v_moved boolean := false;
begin
  if length(trim(coalesce(p_name, ''))) not between 1 and 120 then
    raise exception 'Please enter your name' using errcode = '22023';
  end if;
  if position('@' in coalesce(p_email, '')) < 2 or length(p_email) > 254 then
    raise exception 'Please enter a valid email' using errcode = '22023';
  end if;
  if length(coalesce(p_phone, '')) > 40 or length(coalesce(p_notes, '')) > 1000 then
    raise exception 'That is too long' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('onboarding_call_booking'));
  s := public.onboarding_call_settings_row();

  -- The lead: the one named in the link, else the latest with this email.
  select id into v_lead from public.signup_leads where id = p_lead;
  if v_lead is null then
    select id into v_lead from public.signup_leads
     where lower(email) = lower(trim(p_email))
     order by updated_at desc limit 1;
  end if;

  if v_lead is not null then
    select * into v_old from public.lead_call_bookings
     where lead_id = v_lead and status = 'booked' and starts_at > now()
     order by starts_at limit 1;
  end if;

  v_code := public.onboarding_call_slot_problem(s, p_starts_at, now(), false, v_old.id);
  if v_code is not null then perform public.onboarding_call_refuse(v_code); end if;
  v_end := p_starts_at + make_interval(mins => s.duration_minutes);

  if v_old.id is not null then
    update public.lead_call_bookings
       set starts_at = p_starts_at, ends_at = v_end, name = trim(p_name), email = lower(trim(p_email)),
           phone = nullif(trim(coalesce(p_phone, '')), ''), notes = nullif(trim(coalesce(p_notes, '')), ''),
           customer_timezone = coalesce(p_timezone, customer_timezone)
     where id = v_old.id;
    v_id := v_old.id;
    v_moved := true;
  else
    insert into public.lead_call_bookings (lead_id, name, email, phone, notes, starts_at, ends_at, customer_timezone)
    values (v_lead, trim(p_name), lower(trim(p_email)), nullif(trim(coalesce(p_phone, '')), ''),
            nullif(trim(coalesce(p_notes, '')), ''), p_starts_at, v_end, p_timezone)
    returning id into v_id;
  end if;

  if v_lead is not null then
    insert into public.lead_events (lead_id, kind, channel, summary, detail)
    values (v_lead, 'call_booked', 'call',
            case when v_moved then 'Moved their call with ' else 'Booked a call with ' end || s.host_name,
            jsonb_build_object('booking_id', v_id, 'starts_at', p_starts_at, 'old_starts_at', v_old.starts_at));
  end if;

  return jsonb_build_object(
    'id', v_id, 'lead_id', v_lead, 'starts_at', p_starts_at, 'ends_at', v_end, 'moved', v_moved,
    'host_name', s.host_name, 'host_email', s.host_email, 'meeting_url', s.meeting_url, 'timezone', s.timezone);
end $$;

-- ── 5. the leads list ───────────────────────────────────────────────────────

-- Has this lead got a portal (a company)? Then they are a customer.
create or replace function public.signup_lead_has_portal(p_auth_user uuid, p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from auth.users u
     where (u.id = p_auth_user or (p_email is not null and lower(u.email) = lower(p_email)))
       and (nullif(u.raw_app_meta_data->'d247_signup'->>'tenantId', '') is not null
            or exists (select 1 from public.app_users au where au.auth_user_id = u.id and au.tenant_id is not null))
  )
$$;

create or replace function public.admin_leads()
returns table (
  lead_id             uuid,
  email               text,
  full_name           text,
  phone               text,
  fleet_size          text,
  heard_about         text,
  heard_about_other   text,
  city_state          text,
  plan_id             text,
  last_step           text,
  has_login           boolean,
  in_app_browser      text,
  promo_code          text,
  utm                 jsonb,
  posthog_distinct_id text,
  posthog_session_ids text[],
  created_at          timestamptz,
  updated_at          timestamptz,
  dropoff_sent_at     timestamptz,
  dropoff_due_at      timestamptz,
  followup_status     text,
  next_call_at        timestamptz,
  event_count         bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  st public.lead_outreach_settings;
begin
  if not public.is_super_admin() then
    raise exception 'Super admin access required' using errcode = '42501';
  end if;
  select * into st from public.lead_outreach_settings where id;

  return query
  with latest as (
    -- One row per person (their latest), like admin_signups().
    select distinct on (lower(coalesce(sl.email, sl.id::text))) sl.*
      from public.signup_leads sl
     order by lower(coalesce(sl.email, sl.id::text)), sl.updated_at desc
  )
  select
    l.id, l.email, l.full_name, l.phone, l.fleet_size, l.heard_about, l.heard_about_other,
    l.city_state, l.plan_id, l.last_step,
    (l.auth_user_id is not null
      or exists (select 1 from auth.users u where lower(u.email) = lower(l.email))),
    l.in_app_browser, l.promo_code, l.utm, l.posthog_distinct_id, l.posthog_session_ids,
    l.created_at, l.updated_at,
    -- Sent for this person on any of their lead rows.
    (select max(x.dropoff_sent_at) from public.signup_leads x
      where x.id = l.id or (l.email is not null and lower(x.email) = lower(l.email))),
    case when st.is_enabled and l.created_at >= st.starts_from and l.email is not null
         then l.updated_at + make_interval(mins => st.delay_minutes) end,
    (select f.status from public.signup_followups f
      where f.signup_key in (lower(coalesce(l.email, '')), 'lead:' || l.id::text)
      order by f.updated_at desc limit 1),
    (select min(b.starts_at) from public.lead_call_bookings b
      where b.status = 'booked' and b.starts_at > now()
        and (b.lead_id = l.id or lower(b.email) = lower(coalesce(l.email, '')))),
    (select count(*) from public.lead_events e
      where e.lead_id in (select x.id from public.signup_leads x
                           where x.id = l.id or (l.email is not null and lower(x.email) = lower(l.email))))
  from latest l
  where coalesce(l.last_step, '') <> 'done'
    and not public.signup_lead_has_portal(l.auth_user_id, l.email)
  order by l.updated_at desc;
end $$;

-- Every lead row of one person, so the log shows all of them together.
create or replace function public.admin_lead_events(p_lead uuid)
returns setof public.lead_events
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if not public.is_super_admin() then
    raise exception 'Super admin access required' using errcode = '42501';
  end if;
  select email into v_email from public.signup_leads where id = p_lead;
  return query
  select e.* from public.lead_events e
   where e.lead_id in (select x.id from public.signup_leads x
                        where x.id = p_lead or (v_email is not null and lower(x.email) = lower(v_email)))
   order by e.created_at, e.id;
end $$;

-- Leads the drop-off run should handle now. Service role only.
create or replace function public.lead_dropoff_due(p_limit integer default 25)
returns setof public.signup_leads
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  st public.lead_outreach_settings;
begin
  select * into st from public.lead_outreach_settings where id;
  if st.id is null or not st.is_enabled then return; end if;
  return query
  with latest as (
    select distinct on (lower(sl.email)) sl.*
      from public.signup_leads sl
     where sl.email is not null
     order by lower(sl.email), sl.updated_at desc
  )
  select l.* from latest l
   where l.created_at >= st.starts_from
     and l.updated_at <= now() - make_interval(mins => st.delay_minutes)
     and coalesce(l.last_step, '') <> 'done'
     -- Once per person, whichever of their rows was handled.
     and not exists (select 1 from public.signup_leads x
                      where lower(x.email) = lower(l.email) and x.dropoff_sent_at is not null)
     and not public.signup_lead_has_portal(l.auth_user_id, l.email)
   order by l.updated_at
   limit greatest(1, least(coalesce(p_limit, 25), 100));
end $$;

revoke all on function public.lead_step_label(text) from public;
grant execute on function public.lead_step_label(text) to anon, authenticated, service_role;
revoke all on function public.signup_leads_log_events() from public, anon, authenticated;
revoke all on function public.signup_lead_has_portal(uuid, text) from public, anon, authenticated;
grant execute on function public.signup_lead_has_portal(uuid, text) to service_role;
revoke all on function public.lead_dropoff_due(integer) from public, anon, authenticated;
grant execute on function public.lead_dropoff_due(integer) to service_role;
revoke all on function public.book_lead_call(uuid, timestamptz, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.book_lead_call(uuid, timestamptz, text, text, text, text, text) to service_role;
revoke all on function public.lead_call_calendar() from public;
grant execute on function public.lead_call_calendar() to anon, authenticated, service_role;
revoke all on function public.admin_leads() from public, anon;
grant execute on function public.admin_leads() to authenticated, service_role;
revoke all on function public.admin_lead_events(uuid) from public, anon;
grant execute on function public.admin_lead_events(uuid) to authenticated, service_role;

-- ── 6. cron ─────────────────────────────────────────────────────────────────
-- Same pattern as card-reminder-run: the project's own URL, told apart by the
-- staging onboarding-call-reminder job.
do $cron$
declare
  v_url text := case
    when exists (select 1 from cron.job where jobname = 'onboarding-call-reminder' and command like '%csjouxrkblpsoihyejel%')
      then 'https://csjouxrkblpsoihyejel.supabase.co/functions/v1/lead-dropoff-run'
    else 'https://hviqoaokxvlancmftwuo.supabase.co/functions/v1/lead-dropoff-run'
  end;
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'lead-dropoff-run';
  perform cron.schedule(
    'lead-dropoff-run',
    '*/10 * * * *',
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

commit;
