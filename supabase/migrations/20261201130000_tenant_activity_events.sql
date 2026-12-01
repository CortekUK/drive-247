-- feat-011 · Activity tracking inside the operator portal (Bryan's document, item 10).
--
-- The milestones that say who will pay: first login, first car, site published, Stripe connected,
-- Bonzah submitted, first booking. Recorded by triggers, so they fire however the thing happens
-- (portal, booking site, import, an edge function). Each milestone is kept once per company, at the
-- moment it first happened. Every login stays in audit_logs (login_success), as today.
-- A trigger never blocks the insert or update it watches: any error is swallowed.

create table if not exists public.tenant_activity_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  event text not null check (event in ('first_login', 'car_added', 'site_published', 'stripe_connected', 'bonzah_submitted', 'first_booking')),
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  backfilled boolean not null default false,
  unique (tenant_id, event)
);
create index if not exists tenant_activity_events_tenant on public.tenant_activity_events (tenant_id);

alter table public.tenant_activity_events enable row level security;
drop policy if exists "super admins read activity" on public.tenant_activity_events;
create policy "super admins read activity" on public.tenant_activity_events
  for select to authenticated using (public.is_super_admin());
-- Written only by the triggers below (security definer) and the service role.

create or replace function public.record_tenant_activity(p_tenant uuid, p_event text, p_at timestamptz default now(), p_actor uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_tenant is null then return; end if;
  insert into public.tenant_activity_events (tenant_id, event, occurred_at, actor_id)
  values (p_tenant, p_event, coalesce(p_at, now()), p_actor)
  on conflict (tenant_id, event) do nothing;
exception when others then
  null; -- never block the change being watched
end $$;
revoke all on function public.record_tenant_activity(uuid, text, timestamptz, uuid) from public, anon, authenticated;

create or replace function public.trg_activity_from_row()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if TG_TABLE_NAME = 'vehicles' then
      perform public.record_tenant_activity(NEW.tenant_id, 'car_added');
    elsif TG_TABLE_NAME = 'rentals' then
      perform public.record_tenant_activity(NEW.tenant_id, 'first_booking');
    elsif TG_TABLE_NAME = 'cms_pages' then
      if NEW.status = 'published' then perform public.record_tenant_activity(NEW.tenant_id, 'site_published'); end if;
    elsif TG_TABLE_NAME = 'bonzah_onboarding_submissions' then
      perform public.record_tenant_activity(NEW.tenant_id, 'bonzah_submitted');
    elsif TG_TABLE_NAME = 'audit_logs' then
      if NEW.action = 'login_success' and NEW.activity_source = 'tenant_user' then
        perform public.record_tenant_activity(NEW.tenant_id, 'first_login', NEW.created_at, NEW.actor_id);
      end if;
    elsif TG_TABLE_NAME = 'tenants' then
      if (NEW.own_stripe_account_id is not null or NEW.own_stripe_test_account_id is not null
          or (coalesce(NEW.stripe_onboarding_complete, false) and NEW.stripe_account_status = 'active')) then
        perform public.record_tenant_activity(NEW.id, 'stripe_connected');
      end if;
    end if;
  exception when others then
    null;
  end;
  return NEW;
end $$;

drop trigger if exists activity_car_added on public.vehicles;
create trigger activity_car_added after insert on public.vehicles for each row execute function public.trg_activity_from_row();
drop trigger if exists activity_first_booking on public.rentals;
create trigger activity_first_booking after insert on public.rentals for each row execute function public.trg_activity_from_row();
drop trigger if exists activity_site_published on public.cms_pages;
create trigger activity_site_published after insert or update of status on public.cms_pages for each row execute function public.trg_activity_from_row();
drop trigger if exists activity_bonzah_submitted on public.bonzah_onboarding_submissions;
create trigger activity_bonzah_submitted after insert on public.bonzah_onboarding_submissions for each row execute function public.trg_activity_from_row();
drop trigger if exists activity_first_login on public.audit_logs;
create trigger activity_first_login after insert on public.audit_logs for each row execute function public.trg_activity_from_row();
drop trigger if exists activity_stripe_connected on public.tenants;
create trigger activity_stripe_connected after update of own_stripe_account_id, own_stripe_test_account_id, stripe_onboarding_complete, stripe_account_status
  on public.tenants for each row execute function public.trg_activity_from_row();

-- Backfill what already happened, at the earliest time on record (marked backfilled).
insert into public.tenant_activity_events (tenant_id, event, occurred_at, backfilled)
select tenant_id, 'car_added', min(created_at), true from public.vehicles where tenant_id is not null group by tenant_id
on conflict (tenant_id, event) do nothing;
insert into public.tenant_activity_events (tenant_id, event, occurred_at, backfilled)
select tenant_id, 'first_booking', min(created_at), true from public.rentals where tenant_id is not null group by tenant_id
on conflict (tenant_id, event) do nothing;
insert into public.tenant_activity_events (tenant_id, event, occurred_at, backfilled)
select tenant_id, 'site_published', min(coalesce(published_at, created_at)), true from public.cms_pages where status = 'published' and tenant_id is not null group by tenant_id
on conflict (tenant_id, event) do nothing;
insert into public.tenant_activity_events (tenant_id, event, occurred_at, backfilled)
select tenant_id, 'bonzah_submitted', min(coalesce(submitted_at, created_at)), true from public.bonzah_onboarding_submissions where tenant_id is not null group by tenant_id
on conflict (tenant_id, event) do nothing;
insert into public.tenant_activity_events (tenant_id, event, occurred_at, backfilled)
select tenant_id, 'first_login', min(created_at), true from public.audit_logs where action = 'login_success' and activity_source = 'tenant_user' and tenant_id is not null group by tenant_id
on conflict (tenant_id, event) do nothing;
insert into public.tenant_activity_events (tenant_id, event, occurred_at, backfilled)
select id, 'stripe_connected', coalesce(updated_at, created_at), true from public.tenants
 where own_stripe_account_id is not null or own_stripe_test_account_id is not null or (coalesce(stripe_onboarding_complete, false) and stripe_account_status = 'active')
on conflict (tenant_id, event) do nothing;
