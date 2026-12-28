-- ============================================================================
-- feat-035 Growth > Leads — Part 4 (Finishing: lead → booking)
--
-- "Turn a lead into a booking" opens New Rental carrying the lead id. When the
-- rental is created the card moves to Booked by itself and links to the rental.
-- The link is driven by a trigger that fires ONLY when rentals.growth_lead_id is
-- set, so no other rental on any tenant is touched.
--
-- Story 22 (Demo): when a booked lead's source has report-back on, we RECORD that
-- it would be reported to the ad platform. Nothing is sent — the platforms have
-- not approved it yet.
-- ============================================================================

alter table public.rentals add column if not exists growth_lead_id uuid references public.growth_leads(id) on delete set null;

create table if not exists public.growth_report_back (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  lead_id     uuid not null references public.growth_leads(id) on delete cascade,
  rental_id   uuid references public.rentals(id) on delete set null,
  provider    text not null check (provider in ('meta', 'google')),
  recorded_at timestamptz not null default now(),
  unique (lead_id, rental_id)
);
alter table public.growth_report_back enable row level security;
drop policy if exists growth_report_back_read on public.growth_report_back;
create policy growth_report_back_read on public.growth_report_back for select
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());

-- Link a lead to its rental, move it to Booked, and record the demo report-back.
create or replace function public.growth_link_booking(p_lead uuid, p_rental uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_tenant uuid;
  v_source text;
  v_booked uuid;
  v_demo boolean;
begin
  select tenant_id, source into v_tenant, v_source from public.growth_leads where id = p_lead;
  if v_tenant is null then return; end if;

  select id into v_booked from public.growth_lead_stages where tenant_id = v_tenant and role = 'booked';
  update public.growth_leads
    set rental_id = p_rental,
        stage_id = coalesce(v_booked, stage_id),   -- the stage-change trigger cancels any queued follow-ups
        last_activity_at = now(), last_human_activity_at = now()
    where id = p_lead;

  insert into public.growth_lead_events (tenant_id, lead_id, kind, detail)
    values (v_tenant, p_lead, 'booked', jsonb_build_object('rental_id', p_rental));

  if v_source in ('meta', 'google') then
    select demo_report_back into v_demo from public.growth_sources where tenant_id = v_tenant and provider = v_source;
    if v_demo is true then
      insert into public.growth_report_back (tenant_id, lead_id, rental_id, provider)
        values (v_tenant, p_lead, p_rental, v_source)
        on conflict (lead_id, rental_id) do nothing;
    end if;
  end if;
end; $$;
grant execute on function public.growth_link_booking(uuid, uuid) to service_role, authenticated;

-- Trigger: a rental created from a growth lead moves the card to Booked. Fires
-- only when growth_lead_id is set, and never breaks rental creation.
create or replace function public.growth_rental_links_lead()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.growth_lead_id is not null then
    begin
      perform public.growth_link_booking(new.growth_lead_id, new.id);
    exception when others then
      raise warning 'growth_link_booking failed for rental %: %', new.id, sqlerrm;
    end;
  end if;
  return null;
end; $$;

drop trigger if exists growth_rental_booked on public.rentals;
create trigger growth_rental_booked after insert on public.rentals
  for each row when (new.growth_lead_id is not null)
  execute function public.growth_rental_links_lead();
