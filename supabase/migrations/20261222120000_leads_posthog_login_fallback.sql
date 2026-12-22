-- Leads: the Watch link for leads saved before PostHog ids were stored.
-- A lead with a login is identified in PostHog by that login id, so admin_leads()
-- falls back to it when the lead row has no PostHog id of its own.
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
    l.in_app_browser, l.promo_code, l.utm,
    -- PostHog knows a person who made a login by their login id.
    coalesce(l.posthog_distinct_id, l.auth_user_id::text), l.posthog_session_ids,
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

