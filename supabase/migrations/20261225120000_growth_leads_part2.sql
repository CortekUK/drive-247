-- ============================================================================
-- feat-035 Growth > Leads — Part 2 (Sources + lead-form intake)
--
-- Connects a tenant's Meta (Facebook/Instagram) and Google Ads lead FORMS to
-- the board, and takes the leads in. The save path is a SECURITY DEFINER
-- function (growth_intake_lead) because a webhook carries no user JWT, so the
-- tenant is passed explicitly instead of read from auth.uid().
--
-- The brief keeps the old lead-* system untouched; everything here is growth_*.
-- ============================================================================

-- A lead can now carry the ad network's own lead id, so the same delivery twice
-- is one card (spec 05.16), and which page/form it came from.
alter table public.growth_leads add column if not exists external_lead_id text;
alter table public.growth_leads add column if not exists source_ref text; -- page id / form id / campaign, free text

-- The same ad enquiry delivered twice is one card: unique per tenant+source+id.
create unique index if not exists growth_leads_external_uq
  on public.growth_leads (tenant_id, source, external_lead_id)
  where external_lead_id is not null;

-- ---------------------------------------------------------------------------
-- growth_sources: one row per tenant per provider, what the board shows.
-- ---------------------------------------------------------------------------
create table if not exists public.growth_sources (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  provider    text not null check (provider in ('meta', 'google')),
  status      text not null default 'waiting' check (status in ('waiting', 'connected', 'error', 'disconnected')),
  account_label text,                       -- "CORTEK" / the Page names / the Ads account
  demo_report_back boolean not null default false,  -- story 22: record-only, not sent
  last_error  text,
  connected_by uuid references public.app_users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, provider)
);
alter table public.growth_sources enable row level security;
drop policy if exists growth_sources_read on public.growth_sources;
create policy growth_sources_read on public.growth_sources for select
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());
-- Writes are made by the connect edge function (service role); the function
-- gates on growth_can_edit() itself.
drop trigger if exists growth_sources_updated on public.growth_sources;
create trigger growth_sources_updated before update on public.growth_sources
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- Secrets: Page tokens (Meta) and webhook keys (Google). Tenants never read
-- these; only the server (service role) and a super admin.
-- ---------------------------------------------------------------------------
create table if not exists public.growth_source_pages (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  source_id   uuid not null references public.growth_sources(id) on delete cascade,
  page_id     text not null,
  page_name   text,
  access_token text not null,
  subscribed  boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (page_id)
);
alter table public.growth_source_pages enable row level security;
drop policy if exists growth_source_pages_super on public.growth_source_pages;
create policy growth_source_pages_super on public.growth_source_pages for select
  using (public.is_super_admin());

create table if not exists public.growth_webhook_keys (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  source_id   uuid not null references public.growth_sources(id) on delete cascade,
  provider    text not null check (provider in ('google')),
  key         text not null unique,
  created_at  timestamptz not null default now()
);
alter table public.growth_webhook_keys enable row level security;
drop policy if exists growth_webhook_keys_super on public.growth_webhook_keys;
create policy growth_webhook_keys_super on public.growth_webhook_keys for select
  using (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- growth_alert_settings: the new-lead alert (story 20).
-- ---------------------------------------------------------------------------
create table if not exists public.growth_alert_settings (
  tenant_id   uuid primary key references public.tenants(id) on delete cascade,
  email_enabled boolean not null default true,
  sms_enabled   boolean not null default false,
  updated_at  timestamptz not null default now()
);
alter table public.growth_alert_settings enable row level security;
drop policy if exists growth_alert_settings_read on public.growth_alert_settings;
create policy growth_alert_settings_read on public.growth_alert_settings for select
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());

-- ---------------------------------------------------------------------------
-- growth_intake_lead: the webhook/server save path (SECURITY DEFINER).
-- Mirrors growth_upsert_lead but takes the tenant explicitly and handles the
-- ad network's external lead id (delivered-twice = one card, ignored).
-- Returns jsonb { id, outcome: 'created' | 'asked_again' | 'duplicate_ignored' }.
-- ---------------------------------------------------------------------------
create or replace function public.growth_intake_lead(
  p_tenant uuid,
  p_source text,
  p_name text,
  p_phone text,
  p_email text,
  p_answers jsonb default '[]'::jsonb,
  p_external_lead_id text default null,
  p_source_ref text default null,
  p_texts_consent boolean default false,
  p_is_test boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_phone_key text := public.growth_normalise_phone(p_phone);
  v_email_key text := public.growth_normalise_email(p_email);
  v_new_stage uuid;
  v_lost_stage uuid;
  v_dup uuid;
  v_cur uuid;
  v_id uuid;
begin
  if p_tenant is null then raise exception 'no tenant'; end if;
  if p_source not in ('meta', 'google', 'by_hand') then raise exception 'bad source'; end if;

  -- The same ad delivery twice is one card, and the second is ignored entirely.
  if p_external_lead_id is not null then
    select id into v_id from public.growth_leads
      where tenant_id = p_tenant and source = p_source and external_lead_id = p_external_lead_id;
    if v_id is not null then
      return jsonb_build_object('id', v_id, 'outcome', 'duplicate_ignored');
    end if;
  end if;

  if v_phone_key is null and v_email_key is null then
    raise exception 'a phone or an email is required';
  end if;

  select id into v_new_stage  from public.growth_lead_stages where tenant_id = p_tenant and role = 'new';
  select id into v_lost_stage from public.growth_lead_stages where tenant_id = p_tenant and role = 'lost';
  if v_new_stage is null then raise exception 'board not seeded'; end if;

  v_dup := public.growth_find_duplicate(p_tenant, v_phone_key, v_email_key);
  if v_dup is not null then
    select stage_id into v_cur from public.growth_leads where id = v_dup;
    update public.growth_leads set
      asked_again_count = asked_again_count + 1,
      name  = coalesce(name, p_name),
      phone = coalesce(phone, p_phone),
      email = coalesce(email, p_email),
      answers = case when p_answers = '[]'::jsonb then answers else p_answers end,
      external_lead_id = coalesce(external_lead_id, p_external_lead_id),
      last_activity_at = now(), last_human_activity_at = last_human_activity_at,
      stage_id = case when v_cur = v_lost_stage then v_new_stage else stage_id end,
      lost_reason = case when v_cur = v_lost_stage then null else lost_reason end,
      lost_note   = case when v_cur = v_lost_stage then null else lost_note end
      where id = v_dup;
    insert into public.growth_lead_events (tenant_id, lead_id, kind, detail)
      values (p_tenant, v_dup, 'asked_again', jsonb_build_object('answers', p_answers, 'source', p_source));
    return jsonb_build_object('id', v_dup, 'outcome', 'asked_again');
  end if;

  insert into public.growth_leads (
    tenant_id, stage_id, name, phone, email, source, external_lead_id, source_ref,
    answers, texts_consent, is_test, last_activity_at, last_human_activity_at
  ) values (
    p_tenant, v_new_stage, p_name, p_phone, p_email, p_source, p_external_lead_id, p_source_ref,
    p_answers, p_texts_consent, p_is_test, now(), now()
  ) returning id into v_id;
  insert into public.growth_lead_events (tenant_id, lead_id, kind)
    values (p_tenant, v_id, 'arrived');
  return jsonb_build_object('id', v_id, 'outcome', 'created');
end;
$$;
revoke all on function public.growth_intake_lead(uuid, text, text, text, text, jsonb, text, text, boolean, boolean) from public;
grant execute on function public.growth_intake_lead(uuid, text, text, text, text, jsonb, text, text, boolean, boolean) to service_role;

-- A helper for the connect function + the UI: upsert a source row safely.
create or replace function public.growth_set_source(p_provider text, p_status text, p_label text, p_error text default null)
returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_actor uuid := public.growth_current_app_user();
  v_id uuid;
begin
  if v_tenant is null then raise exception 'no tenant'; end if;
  if not public.growth_can_edit() then raise exception 'not allowed'; end if;
  insert into public.growth_sources (tenant_id, provider, status, account_label, last_error, connected_by)
    values (v_tenant, p_provider, p_status, p_label, p_error, v_actor)
    on conflict (tenant_id, provider) do update
      set status = excluded.status, account_label = excluded.account_label,
          last_error = excluded.last_error, connected_by = excluded.connected_by, updated_at = now()
    returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.growth_set_source(text, text, text, text) to authenticated;

create or replace function public.growth_set_demo_report(p_provider text, p_on boolean)
returns void language plpgsql security invoker set search_path to 'public' as $$
declare v_tenant uuid := public.get_user_tenant_id();
begin
  if not public.growth_can_edit() then raise exception 'not allowed'; end if;
  update public.growth_sources set demo_report_back = p_on, updated_at = now()
    where tenant_id = v_tenant and provider = p_provider;
end; $$;
grant execute on function public.growth_set_demo_report(text, boolean) to authenticated;

-- realtime for the Sources card status
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='growth_sources') then
    alter publication supabase_realtime add table public.growth_sources;
  end if;
end $$;
