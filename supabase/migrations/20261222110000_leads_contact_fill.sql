-- =============================================================================
-- Leads: fill a lead's name, email and phone from their login (22 Dec 2026).
--
-- 12 of 136 production leads were saved at the business or card step with no
-- answers on the lead row (Continue with Google, or a resumed signup); each has
-- a login. Their details are on the login and in signup_attribution, so the
-- Leads page showed "—" and the drop-off run skipped them for having no email.
--
-- signup_leads_contact: every lead row with email / full_name / phone filled
-- from the login when the row has none. Service role only (no grants to
-- anon/authenticated); the two functions below read it as security definer.
-- =============================================================================

begin;

create or replace view public.signup_leads_contact as
select
  l.id,
  coalesce(nullif(trim(l.email), ''), lower(u.email::text)) as email,
  coalesce(nullif(trim(l.full_name), ''),
           nullif(trim(coalesce(u.raw_app_meta_data->'d247_signup'->>'fullName',
                                u.raw_user_meta_data->>'full_name',
                                u.raw_user_meta_data->>'name', '')), '')) as full_name,
  coalesce(nullif(trim(l.phone), ''), nullif(trim(sa.phone), ''),
           nullif(trim(u.raw_app_meta_data->'d247_signup'->>'phone'), '')) as phone,
  coalesce(l.fleet_size, sa.fleet_size) as fleet_size,
  coalesce(l.heard_about, sa.heard_about) as heard_about,
  coalesce(l.heard_about_other, sa.heard_about_other) as heard_about_other,
  coalesce(nullif(trim(l.city_state), ''), nullif(trim(sa.city_state), '')) as city_state,
  l.plan_id, l.last_step, l.last_step_order, l.in_app_browser, l.auth_user_id,
  l.promo_code, l.utm, l.posthog_distinct_id, l.posthog_session_ids,
  l.dropoff_sent_at, l.created_at, l.updated_at
from public.signup_leads l
left join auth.users u on u.id = l.auth_user_id
left join lateral (
  select a.phone, a.city_state, a.fleet_size, a.heard_about::text as heard_about, a.heard_about_other
    from public.signup_attribution a
   where a.auth_user_id = l.auth_user_id
   order by a.updated_at desc nulls last
   limit 1
) sa on l.auth_user_id is not null;

revoke all on public.signup_leads_contact from public, anon, authenticated;
grant select on public.signup_leads_contact to service_role;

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
    select distinct on (lower(coalesce(c.email, c.id::text))) c.*
      from public.signup_leads_contact c
     order by lower(coalesce(c.email, c.id::text)), c.updated_at desc
  )
  select
    l.id, l.email, l.full_name, l.phone, l.fleet_size, l.heard_about, l.heard_about_other,
    l.city_state, l.plan_id, l.last_step,
    (l.auth_user_id is not null
      or exists (select 1 from auth.users u where lower(u.email) = lower(l.email))),
    l.in_app_browser, l.promo_code, l.utm, l.posthog_distinct_id, l.posthog_session_ids,
    l.created_at, l.updated_at,
    (select max(x.dropoff_sent_at) from public.signup_leads_contact x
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
      where e.lead_id in (select x.id from public.signup_leads_contact x
                           where x.id = l.id or (l.email is not null and lower(x.email) = lower(l.email))))
  from latest l
  where coalesce(l.last_step, '') <> 'done'
    and not public.signup_lead_has_portal(l.auth_user_id, l.email)
  order by l.updated_at desc;
end $$;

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
  select email into v_email from public.signup_leads_contact where id = p_lead;
  return query
  select e.* from public.lead_events e
   where e.lead_id in (select x.id from public.signup_leads_contact x
                        where x.id = p_lead or (v_email is not null and lower(x.email) = lower(v_email)))
   order by e.created_at, e.id;
end $$;

-- Now returns lead ids only; lead-dropoff-run reads the filled-in contact row.
drop function if exists public.lead_dropoff_due(integer);
create function public.lead_dropoff_due(p_limit integer default 25)
returns setof uuid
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
    select distinct on (lower(c.email)) c.*
      from public.signup_leads_contact c
     where c.email is not null
     order by lower(c.email), c.updated_at desc
  )
  select l.id from latest l
   where l.created_at >= st.starts_from
     and l.updated_at <= now() - make_interval(mins => st.delay_minutes)
     and coalesce(l.last_step, '') <> 'done'
     -- Once per person, whichever of their rows was handled.
     and not exists (select 1 from public.signup_leads_contact x
                      where lower(x.email) = lower(l.email) and x.dropoff_sent_at is not null)
     and not public.signup_lead_has_portal(l.auth_user_id, l.email)
   order by l.updated_at
   limit greatest(1, least(coalesce(p_limit, 25), 100));
end $$;

revoke all on function public.lead_dropoff_due(integer) from public, anon, authenticated;
grant execute on function public.lead_dropoff_due(integer) to service_role;

notify pgrst, 'reload schema';

commit;
