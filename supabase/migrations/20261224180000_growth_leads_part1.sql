-- feat-035 Growth > Leads — Part 1 (the board). Haris, 24 Dec 2026.
--
-- v2 only, northwind only (the route and sidebar gate it; see lib/v2-growth.ts).
-- Built from scratch: shares nothing with /leads, lead_connections, lead_* or
-- the lead-* functions. Everything new takes the prefix growth_.
--
-- Tables
--   growth_lead_stages   a tenant's board columns: name, order, job, on/off
--   growth_leads         one row per person on the board (a card)
--   growth_lead_events   the Activity + Notes list: one row per thing that happened
--
-- The one-place-per-rule functions (specs 01-06):
--   growth_can_edit()                 who may write the board
--   growth_seed_stages(tenant)        the five starter stages, once
--   growth_normalise_phone/_email     the dedup keys
--   growth_find_duplicate(...)        one card per person (phone OR email)
--   growth_upsert_lead(...)           the shared save path (by-hand + test; Part 2 adds the webhooks)
--   growth_move_lead(...)             move a card, write the event, atomically
--   growth_add_note(...)              a note + the 'note' event
--   growth_edit_lead(...)             edit name/phone/email + the 'edited' event
--   growth_mark_lost(...)             move to Lost + reason + the 'lost' event
--   growth_lead_counts(tenant, now)   the numbers row, test leads excluded
--
-- RLS: every table is tenant-scoped on get_user_tenant_id(); writes also need
-- growth_can_edit(). Super admins (is_super_admin) pass. Realtime is switched on
-- only because RLS is on.

-- ============================================================================
-- growth_can_edit(): head_admin / admin / ops, or a manager with EDITOR on 'growth'
-- ============================================================================
create or replace function public.growth_can_edit()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    public.is_super_admin()
    or exists (
      select 1
      from public.app_users au
      where au.auth_user_id = auth.uid()
        and au.is_active = true
        and (
          au.role in ('head_admin', 'admin', 'ops')
          or (
            au.role = 'manager'
            and exists (
              select 1 from public.manager_permissions mp
              where mp.app_user_id = au.id
                and mp.tab_key = 'growth'
                and mp.access_level = 'editor'
            )
          )
        )
    );
$$;
grant execute on function public.growth_can_edit() to authenticated;

-- ============================================================================
-- Normalisation: the one place the dedup keys are made (spec 05.12)
-- ============================================================================
create or replace function public.growth_normalise_phone(p_phone text, p_default_country text default 'US')
returns text
language plpgsql
immutable
as $$
declare
  digits text;
begin
  if p_phone is null then return null; end if;
  digits := regexp_replace(p_phone, '\D', '', 'g');
  if digits = '' then return null; end if;
  -- An explicit country code (the input began with '+') is taken as-is.
  if left(btrim(p_phone), 1) = '+' then
    return digits;
  end if;
  -- A bare 10-digit US number gets its country code, so (214)555-0101 and
  -- +1 214 555 0101 land on the same key.
  if p_default_country = 'US' and length(digits) = 10 then
    return '1' || digits;
  end if;
  return digits;
end;
$$;

create or replace function public.growth_normalise_email(p_email text)
returns text
language sql
immutable
as $$
  select case
    when p_email is null or btrim(p_email) = '' then null
    else lower(btrim(p_email))
  end;
$$;

-- ============================================================================
-- Table: growth_lead_stages (spec 02)
-- ============================================================================
create table if not exists public.growth_lead_stages (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 30),
  position    integer not null,
  -- The job a stage carries. 'custom' stages are the owner's own.
  role        text not null default 'custom' check (role in ('new', 'booked', 'lost', 'custom')),
  -- Part 3 switches a stage's messages on; harmless and unused in Part 1.
  automations_on boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Two stages in one tenant cannot share a name (trimmed, case-insensitive).
create unique index if not exists growth_lead_stages_name_uq
  on public.growth_lead_stages (tenant_id, lower(btrim(name)));
-- At most one New / Booked / Lost per tenant.
create unique index if not exists growth_lead_stages_role_uq
  on public.growth_lead_stages (tenant_id, role) where role <> 'custom';
create index if not exists growth_lead_stages_order_idx
  on public.growth_lead_stages (tenant_id, position);

alter table public.growth_lead_stages enable row level security;
drop policy if exists "growth stages select" on public.growth_lead_stages;
create policy "growth stages select" on public.growth_lead_stages
  for select to authenticated
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());
drop policy if exists "growth stages insert" on public.growth_lead_stages;
create policy "growth stages insert" on public.growth_lead_stages
  for insert to authenticated
  with check ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit());
drop policy if exists "growth stages update" on public.growth_lead_stages;
create policy "growth stages update" on public.growth_lead_stages
  for update to authenticated
  using ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit())
  with check ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit());
drop policy if exists "growth stages delete" on public.growth_lead_stages;
create policy "growth stages delete" on public.growth_lead_stages
  for delete to authenticated
  using ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit());
grant select, insert, update, delete on public.growth_lead_stages to authenticated;

-- ============================================================================
-- Table: growth_leads (specs 03, 04, 05, 06)
-- ============================================================================
create table if not exists public.growth_leads (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  stage_id      uuid not null references public.growth_lead_stages(id),
  name          text,
  phone         text,
  email         text,
  phone_key     text,  -- normalised digits, set by trigger (spec 05.12)
  email_key     text,  -- lower/trimmed, set by trigger
  source        text not null check (source in ('meta', 'google', 'by_hand')),
  entry_method  text check (entry_method in ('phone_call', 'walk_in', 'other')),
  answers       jsonb not null default '[]'::jsonb,  -- [{question, answer}], verbatim
  texts_consent boolean not null default false,
  no_emails     boolean not null default false,  -- unsubscribe (Part 3)
  no_texts      boolean not null default false,  -- STOP (Part 3)
  is_test       boolean not null default false,
  asked_again_count int not null default 0,
  lost_reason   text check (lost_reason in ('price', 'no_car', 'no_answer', 'went_elsewhere', 'other')),
  lost_note     text,
  rental_id     uuid,  -- linked when booked (Part 4)
  last_activity_at      timestamptz not null default now(),  -- drives in-column order + the "last happened" line
  last_human_activity_at timestamptz,  -- a person touched it; null => use created_at (spec 06 quiet mark)
  created_at    timestamptz not null default now(),  -- the 'arrived' time (the 7-day window)
  updated_at    timestamptz not null default now()
);
create index if not exists growth_leads_column_idx
  on public.growth_leads (tenant_id, stage_id, last_activity_at desc);
create index if not exists growth_leads_phone_key_idx
  on public.growth_leads (tenant_id, phone_key) where phone_key is not null;
create index if not exists growth_leads_email_key_idx
  on public.growth_leads (tenant_id, email_key) where email_key is not null;
create index if not exists growth_leads_window_idx
  on public.growth_leads (tenant_id, created_at);

alter table public.growth_leads enable row level security;
drop policy if exists "growth leads select" on public.growth_leads;
create policy "growth leads select" on public.growth_leads
  for select to authenticated
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());
drop policy if exists "growth leads insert" on public.growth_leads;
create policy "growth leads insert" on public.growth_leads
  for insert to authenticated
  with check ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit());
drop policy if exists "growth leads update" on public.growth_leads;
create policy "growth leads update" on public.growth_leads
  for update to authenticated
  using ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit())
  with check ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit());
drop policy if exists "growth leads delete" on public.growth_leads;
create policy "growth leads delete" on public.growth_leads
  for delete to authenticated
  using ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit());
grant select, insert, update, delete on public.growth_leads to authenticated;

-- Keep the dedup keys in step with phone/email on every write (spec 05.12).
create or replace function public.growth_leads_set_keys()
returns trigger
language plpgsql
as $$
begin
  new.phone_key := public.growth_normalise_phone(new.phone);
  new.email_key := public.growth_normalise_email(new.email);
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists growth_leads_keys on public.growth_leads;
create trigger growth_leads_keys
  before insert or update on public.growth_leads
  for each row execute function public.growth_leads_set_keys();

-- ============================================================================
-- Table: growth_lead_events (specs 03, 04)
-- ============================================================================
create table if not exists public.growth_lead_events (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  lead_id     uuid not null references public.growth_leads(id) on delete cascade,
  -- Part 1 kinds. Part 2 adds 'alert_sent'; Part 3 adds the message kinds.
  kind        text not null check (kind in ('arrived', 'moved', 'edited', 'note', 'booked', 'lost', 'asked_again', 'called', 'emailed')),
  body        text,   -- the note text, or a human-readable detail
  detail      jsonb,  -- structured: {from_stage_id, to_stage_id, from_name, to_name, reason, ...}
  actor_app_user_id uuid references public.app_users(id) on delete set null,  -- null = system
  created_at  timestamptz not null default now()
);
create index if not exists growth_lead_events_lead_idx
  on public.growth_lead_events (tenant_id, lead_id, created_at desc);

alter table public.growth_lead_events enable row level security;
drop policy if exists "growth events select" on public.growth_lead_events;
create policy "growth events select" on public.growth_lead_events
  for select to authenticated
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());
drop policy if exists "growth events insert" on public.growth_lead_events;
create policy "growth events insert" on public.growth_lead_events
  for insert to authenticated
  with check ((tenant_id = public.get_user_tenant_id() or public.is_super_admin()) and public.growth_can_edit());
grant select, insert on public.growth_lead_events to authenticated;

-- ============================================================================
-- growth_seed_stages(tenant): the five starter stages, once (spec 02.1, 02.17)
-- ============================================================================
create or replace function public.growth_seed_stages(p_tenant uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  -- Only the caller's own tenant (or a super admin) may be seeded.
  if not (p_tenant = public.get_user_tenant_id() or public.is_super_admin()) then
    return;
  end if;
  -- Idempotent: never a second set.
  if exists (select 1 from public.growth_lead_stages where tenant_id = p_tenant) then
    return;
  end if;
  insert into public.growth_lead_stages (tenant_id, name, position, role) values
    (p_tenant, 'New',        0, 'new'),
    (p_tenant, 'Contacted',  1, 'custom'),
    (p_tenant, 'Interested', 2, 'custom'),
    (p_tenant, 'Booked',     3, 'booked'),
    (p_tenant, 'Lost',       4, 'lost');
end;
$$;
grant execute on function public.growth_seed_stages(uuid) to authenticated;

-- ============================================================================
-- growth_find_duplicate: one card per person (spec 05.12-05.13)
-- ============================================================================
create or replace function public.growth_find_duplicate(p_tenant uuid, p_phone_key text, p_email_key text)
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select id from public.growth_leads
  where tenant_id = p_tenant
    and (
      (p_phone_key is not null and phone_key = p_phone_key)
      or (p_email_key is not null and email_key = p_email_key)
    )
  order by last_activity_at desc
  limit 1;
$$;
grant execute on function public.growth_find_duplicate(uuid, text, text) to authenticated;

-- ============================================================================
-- growth_upsert_lead: the shared save path for a by-hand or test lead (spec 05)
-- Part 2 adds a SECURITY DEFINER webhook entry that reuses find_duplicate + this
-- shape for Meta/Google leads.
-- Runs as the caller (SECURITY INVOKER) so RLS and growth_can_edit() apply.
-- ============================================================================
create or replace function public.growth_upsert_lead(
  p_name text,
  p_phone text,
  p_email text,
  p_source text,
  p_entry_method text default null,
  p_answers jsonb default '[]'::jsonb,
  p_texts_consent boolean default false,
  p_is_test boolean default false,
  p_note text default null
)
returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_phone_key text := public.growth_normalise_phone(p_phone);
  v_email_key text := public.growth_normalise_email(p_email);
  v_dup uuid;
  v_new_stage uuid;
  v_lost_stage uuid;
  v_cur_stage uuid;
  v_id uuid;
begin
  if v_tenant is null then
    raise exception 'no tenant';
  end if;
  if v_phone_key is null and v_email_key is null then
    raise exception 'a phone or an email is required';
  end if;

  select id into v_new_stage  from public.growth_lead_stages where tenant_id = v_tenant and role = 'new';
  select id into v_lost_stage from public.growth_lead_stages where tenant_id = v_tenant and role = 'lost';

  v_dup := public.growth_find_duplicate(v_tenant, v_phone_key, v_email_key);

  if v_dup is not null then
    -- Same person asked again: no second card (spec 05.13-05.15).
    select stage_id into v_cur_stage from public.growth_leads where id = v_dup;
    update public.growth_leads
      set asked_again_count = asked_again_count + 1,
          -- A fresh enquiry overwrites blanks but keeps what we already hold.
          name  = coalesce(name, p_name),
          phone = coalesce(phone, p_phone),
          email = coalesce(email, p_email),
          answers = case when p_answers = '[]'::jsonb then answers else p_answers end,
          last_activity_at = now(),
          last_human_activity_at = now(),
          -- From Lost it returns to New; anywhere else it stays put.
          stage_id = case when v_cur_stage = v_lost_stage then v_new_stage else stage_id end,
          lost_reason = case when v_cur_stage = v_lost_stage then null else lost_reason end,
          lost_note   = case when v_cur_stage = v_lost_stage then null else lost_note end
      where id = v_dup;
    insert into public.growth_lead_events (tenant_id, lead_id, kind, detail, actor_app_user_id)
      values (v_tenant, v_dup, 'asked_again', jsonb_build_object('answers', p_answers), public.growth_current_app_user());
    return v_dup;
  end if;

  insert into public.growth_leads (
    tenant_id, stage_id, name, phone, email, source, entry_method,
    answers, texts_consent, is_test, last_activity_at, last_human_activity_at
  ) values (
    v_tenant, v_new_stage, p_name, p_phone, p_email, p_source, p_entry_method,
    p_answers, p_texts_consent, p_is_test, now(), now()
  ) returning id into v_id;

  insert into public.growth_lead_events (tenant_id, lead_id, kind, actor_app_user_id)
    values (v_tenant, v_id, 'arrived', public.growth_current_app_user());
  if btrim(coalesce(p_note, '')) <> '' then
    insert into public.growth_lead_events (tenant_id, lead_id, kind, body, actor_app_user_id)
      values (v_tenant, v_id, 'note', p_note, public.growth_current_app_user());
  end if;
  return v_id;
end;
$$;
grant execute on function public.growth_upsert_lead(text, text, text, text, text, jsonb, boolean, boolean, text) to authenticated;

-- The signed-in app_user id (null for system/webhook), for the actor column.
create or replace function public.growth_current_app_user()
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select id from public.app_users where auth_user_id = auth.uid() limit 1;
$$;
grant execute on function public.growth_current_app_user() to authenticated;

-- ============================================================================
-- growth_move_lead: move a card + the 'moved' event, atomically (spec 03.10)
-- ============================================================================
create or replace function public.growth_move_lead(p_lead uuid, p_to_stage uuid)
returns void
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_from uuid;
  v_from_name text;
  v_to_name text;
begin
  select stage_id into v_from from public.growth_leads where id = p_lead;
  if v_from is null then raise exception 'lead not found'; end if;
  select name into v_from_name from public.growth_lead_stages where id = v_from;
  select name into v_to_name   from public.growth_lead_stages where id = p_to_stage and tenant_id = v_tenant;
  if v_to_name is null then raise exception 'stage not found'; end if;

  update public.growth_leads
    set stage_id = p_to_stage, last_activity_at = now(), last_human_activity_at = now()
    where id = p_lead;
  insert into public.growth_lead_events (tenant_id, lead_id, kind, detail, actor_app_user_id)
    values (v_tenant, p_lead, 'moved',
      jsonb_build_object('from_stage_id', v_from, 'to_stage_id', p_to_stage, 'from_name', v_from_name, 'to_name', v_to_name),
      public.growth_current_app_user());
end;
$$;
grant execute on function public.growth_move_lead(uuid, uuid) to authenticated;

-- ============================================================================
-- growth_mark_lost: move to Lost + reason + the 'lost' event (spec 06.4)
-- ============================================================================
create or replace function public.growth_mark_lost(p_lead uuid, p_reason text, p_note text default null)
returns void
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_lost uuid;
  v_from uuid;
begin
  if p_reason not in ('price', 'no_car', 'no_answer', 'went_elsewhere', 'other') then
    raise exception 'bad lost reason';
  end if;
  select id into v_lost from public.growth_lead_stages where tenant_id = v_tenant and role = 'lost';
  if v_lost is null then raise exception 'no lost stage'; end if;
  select stage_id into v_from from public.growth_leads where id = p_lead;

  update public.growth_leads
    set stage_id = v_lost, lost_reason = p_reason,
        lost_note = case when p_reason = 'other' then p_note else null end,
        last_activity_at = now(), last_human_activity_at = now()
    where id = p_lead;
  insert into public.growth_lead_events (tenant_id, lead_id, kind, detail, actor_app_user_id)
    values (v_tenant, p_lead, 'lost',
      jsonb_build_object('reason', p_reason, 'note', p_note, 'from_stage_id', v_from),
      public.growth_current_app_user());
end;
$$;
grant execute on function public.growth_mark_lost(uuid, text, text) to authenticated;

-- ============================================================================
-- growth_add_note / growth_edit_lead (spec 04.7, 04.10)
-- ============================================================================
create or replace function public.growth_add_note(p_lead uuid, p_body text)
returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_id uuid;
begin
  if btrim(coalesce(p_body, '')) = '' then raise exception 'empty note'; end if;
  update public.growth_leads set last_human_activity_at = now() where id = p_lead;
  insert into public.growth_lead_events (tenant_id, lead_id, kind, body, actor_app_user_id)
    values (v_tenant, p_lead, 'note', p_body, public.growth_current_app_user())
    returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.growth_add_note(uuid, text) to authenticated;

create or replace function public.growth_edit_lead(p_lead uuid, p_name text, p_phone text, p_email text)
returns void
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
begin
  update public.growth_leads
    set name = p_name, phone = p_phone, email = p_email,
        last_human_activity_at = now()
    where id = p_lead;
  insert into public.growth_lead_events (tenant_id, lead_id, kind, detail, actor_app_user_id)
    values (v_tenant, p_lead, 'edited', jsonb_build_object('name', p_name, 'phone', p_phone, 'email', p_email), public.growth_current_app_user());
end;
$$;
grant execute on function public.growth_edit_lead(uuid, text, text, text) to authenticated;

-- ============================================================================
-- growth_lead_counts: the numbers row, test leads excluded (spec 06.12-06.16)
-- A rolling 7x24h window (the same instant in every time zone).
-- ============================================================================
create or replace function public.growth_lead_counts(p_tenant uuid, p_now timestamptz default now())
returns jsonb
language sql
stable
security invoker
set search_path to 'public'
as $$
  with win as (
    select l.*, s.role as stage_role
    from public.growth_leads l
    join public.growth_lead_stages s on s.id = l.stage_id
    where l.tenant_id = p_tenant
      and l.is_test = false
      and l.created_at >= p_now - interval '7 days'
  ),
  agg as (
    select
      count(*)::int as new_leads,
      count(*) filter (where stage_role = 'booked')::int as booked,
      count(*) filter (where stage_role = 'lost')::int as lost
    from win
  )
  select jsonb_build_object(
    'new_leads', a.new_leads,
    'booked', a.booked,
    'lost', a.lost,
    'booked_rate', case when a.new_leads = 0 then null
                        else round(a.booked::numeric / a.new_leads * 100)::int end,
    'new_by_source', (select jsonb_object_agg(source, c) from (
        select source, count(*)::int c from win group by source) z),
    'booked_by_source', (select jsonb_object_agg(source, c) from (
        select source, count(*)::int c from win where stage_role = 'booked' group by source) z),
    'lost_by_reason', (select jsonb_object_agg(coalesce(lost_reason, 'other'), c) from (
        select lost_reason, count(*)::int c from win where stage_role = 'lost' group by lost_reason) z)
  )
  from agg a;
$$;
grant execute on function public.growth_lead_counts(uuid, timestamptz) to authenticated;

-- ============================================================================
-- updated_at triggers (stages; leads handled by growth_leads_set_keys)
-- ============================================================================
drop trigger if exists growth_lead_stages_updated on public.growth_lead_stages;
create trigger growth_lead_stages_updated
  before update on public.growth_lead_stages
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- Realtime: valid only because RLS is on. The client channel filter on
-- tenant_id is convenience, not a boundary (spec 03.13).
-- ============================================================================
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'growth_leads') then
    alter publication supabase_realtime add table public.growth_leads;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'growth_lead_stages') then
    alter publication supabase_realtime add table public.growth_lead_stages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'growth_lead_events') then
    alter publication supabase_realtime add table public.growth_lead_events;
  end if;
end $$;

-- ============================================================================
-- Stage structural ops (spec 02). The rules — job stages cannot move or be
-- removed, custom stages sit between New and Booked, ten stages at most — are
-- enforced HERE, where the data is written, not only by hiding a button.
-- SECURITY INVOKER so RLS + growth_can_edit() still gate who may call them.
-- ============================================================================
create or replace function public.growth_add_stage(p_name text)
returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_count int;
  v_booked_pos int;
  v_id uuid;
begin
  select count(*) into v_count from public.growth_lead_stages where tenant_id = v_tenant;
  if v_count >= 10 then raise exception 'at most ten stages'; end if;
  select position into v_booked_pos from public.growth_lead_stages where tenant_id = v_tenant and role = 'booked';
  if v_booked_pos is null then raise exception 'board not seeded'; end if;
  -- Make room: Booked and Lost slide up by one; the new stage takes Booked's spot.
  update public.growth_lead_stages set position = position + 1
    where tenant_id = v_tenant and position >= v_booked_pos;
  insert into public.growth_lead_stages (tenant_id, name, position, role)
    values (v_tenant, p_name, v_booked_pos, 'custom')
    returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.growth_add_stage(text) to authenticated;

create or replace function public.growth_rename_stage(p_id uuid, p_name text)
returns void
language plpgsql
security invoker
set search_path to 'public'
as $$
begin
  -- Name length and uniqueness are the table's own constraints; the role is
  -- never touched, so a renamed job stage keeps its job.
  update public.growth_lead_stages set name = p_name where id = p_id;
end;
$$;
grant execute on function public.growth_rename_stage(uuid, text) to authenticated;

create or replace function public.growth_set_stage_order(p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_n int := array_length(p_ids, 1);
  v_i int;
begin
  if v_n is null or v_n < 3 then raise exception 'bad order'; end if;
  -- The list must be exactly this tenant's stages, no more and no fewer.
  if v_n <> (select count(*) from public.growth_lead_stages where tenant_id = v_tenant)
     or exists (
       select 1 from unnest(p_ids) as id
       where id not in (select s.id from public.growth_lead_stages s where s.tenant_id = v_tenant)
     ) then
    raise exception 'order does not match this board';
  end if;
  -- Job stages keep their place: New first, Booked second from last, Lost last.
  if (select role from public.growth_lead_stages where id = p_ids[1]) <> 'new'
     or (select role from public.growth_lead_stages where id = p_ids[v_n]) <> 'lost'
     or (select role from public.growth_lead_stages where id = p_ids[v_n - 1]) <> 'booked' then
    raise exception 'a job stage cannot be moved';
  end if;
  for v_i in 1 .. v_n loop
    update public.growth_lead_stages set position = v_i - 1 where id = p_ids[v_i];
  end loop;
end;
$$;
grant execute on function public.growth_set_stage_order(uuid[]) to authenticated;

create or replace function public.growth_remove_stage(p_id uuid, p_move_to uuid default null)
returns void
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_role text;
  v_has_cards boolean;
begin
  select role into v_role from public.growth_lead_stages where id = p_id and tenant_id = v_tenant;
  if v_role is null then raise exception 'stage not found'; end if;
  if v_role <> 'custom' then raise exception 'a job stage cannot be removed'; end if;

  select exists (select 1 from public.growth_leads where stage_id = p_id) into v_has_cards;
  if v_has_cards then
    if p_move_to is null then raise exception 'stage has cards: a destination is required'; end if;
    if not exists (select 1 from public.growth_lead_stages where id = p_move_to and tenant_id = v_tenant) then
      raise exception 'destination stage not found';
    end if;
    -- Cards move; they do NOT start the destination stage's messages (spec 02.13).
    update public.growth_leads set stage_id = p_move_to, last_activity_at = now() where stage_id = p_id;
  end if;

  delete from public.growth_lead_stages where id = p_id;
  -- Close the gap so positions stay contiguous.
  with ordered as (
    select id, row_number() over (order by position) - 1 as rn
    from public.growth_lead_stages where tenant_id = v_tenant
  )
  update public.growth_lead_stages s set position = o.rn from ordered o where o.id = s.id and s.position <> o.rn;
end;
$$;
grant execute on function public.growth_remove_stage(uuid, uuid) to authenticated;
