-- =============================================================================
-- Leads, round 2 (Ghulam, 22 Dec 2026).
--
-- Leads and Contacted are now tabs of Rental Companies. This adds:
--   * Source: where the lead came from (Meta, Google, TikTok, Organic, Direct,
--     or Added by hand), worked out from the ad tags on the lead and the
--     channel saved at signup.
--   * Which drop-off messages went: the time the email and the SMS were sent.
--   * Contacted (part 2): when Bryan first emailed, texted or called the lead,
--     the last contact, and the one-time promo code he gave them.
--   * Leads added by hand (added_by), never messaged automatically.
-- =============================================================================

begin;

alter table public.signup_leads
  add column if not exists contacted_at timestamptz,
  add column if not exists offer_code   text,
  add column if not exists offer_label  text,
  add column if not exists added_by     text;

-- New columns go at the end of the view (create or replace keeps the old ones).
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
  l.dropoff_sent_at, l.created_at, l.updated_at,
  sa.acquisition_channel, l.contacted_at, l.offer_code, l.offer_label, l.added_by
from public.signup_leads l
left join auth.users u on u.id = l.auth_user_id
left join lateral (
  select a.phone, a.city_state, a.fleet_size, a.heard_about::text as heard_about, a.heard_about_other,
         a.acquisition_channel::text as acquisition_channel
    from public.signup_attribution a
   where a.auth_user_id = l.auth_user_id
   order by a.updated_at desc nulls last
   limit 1
) sa on l.auth_user_id is not null;

revoke all on public.signup_leads_contact from public, anon, authenticated;
grant select on public.signup_leads_contact to service_role;

-- Where a lead came from, as a short key the admin turns into a label.
create or replace function public.lead_source(p_utm jsonb, p_channel text, p_added_by text)
returns text
language sql
immutable
as $$
  select case
    when p_added_by is not null then 'manual'
    when coalesce(p_utm, '{}'::jsonb) ? 'fbclid'
      or lower(coalesce(p_utm->>'utm_source', '')) ~ '^(facebook|fb|instagram|ig|meta)$' then 'meta'
    when coalesce(p_utm, '{}'::jsonb) ?| array['gclid', 'gbraid', 'wbraid']
      or lower(coalesce(p_utm->>'utm_source', '')) ~ '^(google|adwords|gads)$' then 'google'
    when coalesce(p_utm, '{}'::jsonb) ? 'ttclid'
      or lower(coalesce(p_utm->>'utm_source', '')) ~ '^(tiktok|tt)$' then 'tiktok'
    when lower(coalesce(p_channel, '')) in ('meta', 'google', 'tiktok', 'organic', 'direct') then lower(p_channel)
    when nullif(trim(p_utm->>'utm_source'), '') is not null then lower(trim(p_utm->>'utm_source'))
    else 'direct'
  end
$$;

drop function if exists public.admin_leads();
create function public.admin_leads()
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
  event_count         bigint,
  source              text,
  dropoff_email_at    timestamptz,
  dropoff_sms_at      timestamptz,
  contacted_at        timestamptz,
  last_contact_at     timestamptz,
  last_contact_kind   text,
  offer_code          text,
  offer_label         text,
  added_by            text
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
  ),
  person as (
    -- Every lead row of that person, for their messages and contacts.
    select l.id as lead_id,
           array(select x.id from public.signup_leads_contact x
                  where x.id = l.id or (l.email is not null and lower(x.email) = lower(l.email))) as ids
      from latest l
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
    (select max(x.dropoff_sent_at) from public.signup_leads x where x.id = any(p.ids)),
    case when st.is_enabled and l.created_at >= st.starts_from and l.email is not null and l.added_by is null
         then l.updated_at + make_interval(mins => st.delay_minutes) end,
    (select f.status from public.signup_followups f
      where f.signup_key in (lower(coalesce(l.email, '')), 'lead:' || l.id::text)
      order by f.updated_at desc limit 1),
    (select min(b.starts_at) from public.lead_call_bookings b
      where b.status = 'booked' and b.starts_at > now()
        and (b.lead_id = l.id or lower(b.email) = lower(coalesce(l.email, '')))),
    (select count(*) from public.lead_events e where e.lead_id = any(p.ids)),
    public.lead_source(l.utm, l.acquisition_channel, l.added_by),
    (select max(e.created_at) from public.lead_events e
      where e.lead_id = any(p.ids) and e.kind = 'dropoff_email' and e.status in ('sent', 'ok')),
    (select max(e.created_at) from public.lead_events e
      where e.lead_id = any(p.ids) and e.kind = 'dropoff_sms' and e.status in ('sent', 'ok')),
    (select min(x.contacted_at) from public.signup_leads x where x.id = any(p.ids)),
    lc.created_at,
    lc.kind,
    (select x.offer_code from public.signup_leads x where x.id = any(p.ids) and x.offer_code is not null
      order by x.updated_at desc limit 1),
    (select x.offer_label from public.signup_leads x where x.id = any(p.ids) and x.offer_code is not null
      order by x.updated_at desc limit 1),
    l.added_by
  from latest l
  join person p on p.lead_id = l.id
  left join lateral (
    select e.created_at, e.kind from public.lead_events e
     where e.lead_id = any(p.ids) and e.kind like 'contact\_%'
     order by e.created_at desc limit 1
  ) lc on true
  where coalesce(l.last_step, '') <> 'done'
    and not public.signup_lead_has_portal(l.auth_user_id, l.email)
  order by l.updated_at desc;
end $$;

revoke all on function public.admin_leads() from public, anon;
grant execute on function public.admin_leads() to authenticated;

-- Leads added by hand are never messaged automatically.
create or replace function public.lead_dropoff_due(p_limit integer default 25)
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
     and l.added_by is null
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
