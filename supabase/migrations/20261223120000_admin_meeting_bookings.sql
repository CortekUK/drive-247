-- Rental Companies → Bookings (Ghulam, 23 Dec 2026): every meeting anyone has
-- booked with us, in one calendar, so Bryan sees them all in one place.
--
-- Meetings are kept in four places, by who booked them:
--   company  onboarding_call_bookings: a company booked its onboarding call on
--            Bryan's calendar (portal, or staff booking for it).
--   company  tenant_onboarding_calls.call_scheduled_for: the same call as the
--            onboarding journey records it. Most calls only exist here, so a
--            row is taken from here when there is no booking row at that time.
--   lead     lead_call_bookings: a lead (someone who started sign-up) booked
--            a call from the public page.
--   website  strategy_call_bookings: a strategy call booked from the website
--            funnel (contact_requests holds who).
--
-- admin_meeting_bookings(from, to) returns them as one list. Super admins only.

create or replace function public.admin_meeting_bookings(
  p_from timestamptz default now() - interval '60 days',
  p_to   timestamptz default now() + interval '120 days'
)
returns table (
  source      text,
  id          text,
  starts_at   timestamptz,
  ends_at     timestamptz,
  status      text,
  name        text,
  company     text,
  email       text,
  phone       text,
  notes       text,
  meeting_url text,
  timezone    text,
  tenant_id   uuid,
  lead_id     uuid,
  booked_at   timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_minutes integer;
  v_url     text;
begin
  if not public.is_super_admin() then
    raise exception 'Only Drive247 super admins can see bookings' using errcode = '42501';
  end if;

  select coalesce(s.duration_minutes, 30), s.meeting_url
    into v_minutes, v_url
    from public.onboarding_call_settings s
   limit 1;
  v_minutes := coalesce(v_minutes, 30);

  return query
  -- A company's onboarding call, booked on Bryan's calendar.
  select
    'company'::text,
    'onb:' || b.id::text,
    b.starts_at,
    b.ends_at,
    case
      when b.status::text = 'booked' and c.call_completed_at is not null then 'completed'
      when b.status::text = 'booked' and c.call_missed_at is not null then 'missed'
      else b.status::text
    end,
    b.name,
    t.company_name,
    b.email,
    b.phone,
    nullif(concat_ws(E'\n', nullif(b.notes, ''), nullif(b.admin_notes, '')), ''),
    v_url,
    b.customer_timezone,
    b.tenant_id,
    null::uuid,
    b.created_at
  from public.onboarding_call_bookings b
  left join public.tenants t on t.id = b.tenant_id
  left join public.tenant_onboarding_calls c on c.tenant_id = b.tenant_id and c.call_scheduled_for = b.starts_at
  where b.starts_at between p_from and p_to

  union all

  -- The same kind of call as the onboarding journey records it, when no
  -- booking row above covers it.
  select
    'company'::text,
    'toc:' || c.tenant_id::text,
    c.call_scheduled_for,
    c.call_scheduled_for + make_interval(mins => v_minutes),
    case
      when c.call_cancelled_at is not null then 'cancelled'
      when c.call_completed_at is not null then 'completed'
      when c.call_missed_at is not null then 'missed'
      else 'booked'
    end,
    o.name,
    t.company_name,
    coalesce(o.email, t.contact_email),
    t.contact_phone,
    nullif(c.admin_notes, ''),
    v_url,
    null::text,
    c.tenant_id,
    null::uuid,
    c.call_booked_at
  from public.tenant_onboarding_calls c
  join public.tenants t on t.id = c.tenant_id
  left join lateral (
    select u.name, u.email
      from public.app_users u
     where u.tenant_id = c.tenant_id
     order by (u.role = 'head_admin') desc, u.created_at
     limit 1
  ) o on true
  where c.call_scheduled_for between p_from and p_to
    and not exists (
      select 1 from public.onboarding_call_bookings b
       where b.tenant_id = c.tenant_id and b.starts_at = c.call_scheduled_for
    )

  union all

  -- A lead's call.
  select
    'lead'::text,
    'lead:' || l.id::text,
    l.starts_at,
    l.ends_at,
    l.status::text,
    l.name,
    null::text,
    l.email,
    l.phone,
    nullif(l.notes, ''),
    v_url,
    l.customer_timezone,
    null::uuid,
    l.lead_id,
    l.created_at
  from public.lead_call_bookings l
  where l.starts_at between p_from and p_to

  union all

  -- A strategy call from the website funnel.
  select
    'website'::text,
    'web:' || s.id::text,
    s.scheduled_start_at,
    coalesce(s.scheduled_end_at, s.scheduled_start_at + make_interval(mins => v_minutes)),
    case when s.status::text ilike '%cancel%' then 'cancelled' else 'booked' end,
    cr.contact_name,
    cr.company_name,
    cr.email,
    cr.phone,
    nullif(cr.message, ''),
    s.meeting_url,
    s.booking_timezone,
    cr.tenant_id,
    null::uuid,
    coalesce(s.booked_at, s.created_at)
  from public.strategy_call_bookings s
  left join public.contact_requests cr on cr.id = s.contact_request_id
  where s.scheduled_start_at between p_from and p_to

  order by 3;
end;
$$;

revoke all on function public.admin_meeting_bookings(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_meeting_bookings(timestamptz, timestamptz) to authenticated;
