-- ============================================================================
-- feat-035 Growth > Leads — Part 3 (Automatic messages)
--
-- Each column may hold up to five follow-up steps (a wait, email or text, the
-- words). When a card ENTERS a column whose automations are on, the steps are
-- queued, shortest wait first, counted from when the card entered. They stop
-- when the card moves, when the person replies, or when the column is switched
-- off. Each column's steps go to a person only once.
--
-- Enqueue is driven by a trigger on growth_leads, so the Part-1 RPCs
-- (growth_move_lead, growth_intake_lead) are untouched.
-- ============================================================================

alter table public.growth_leads add column if not exists stage_entered_at timestamptz not null default now();
alter table public.growth_leads add column if not exists last_reply_at timestamptz;

-- The activity log gains three kinds for Part 3.
alter table public.growth_lead_events drop constraint if exists growth_lead_events_kind_check;
alter table public.growth_lead_events add constraint growth_lead_events_kind_check
  check (kind = any (array['arrived','moved','edited','note','booked','lost','asked_again','called','emailed','message_sent','replied','opted_out']));

-- ---------------------------------------------------------------------------
-- growth_stage_steps: the follow-up steps of one column (max 5).
-- ---------------------------------------------------------------------------
create table if not exists public.growth_stage_steps (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  stage_id    uuid not null references public.growth_lead_stages(id) on delete cascade,
  position    integer not null check (position between 0 and 4),
  wait_minutes integer not null default 0 check (wait_minutes >= 0 and wait_minutes <= 60*24*60), -- up to 60 days
  channel     text not null check (channel in ('email', 'sms')),
  subject     text,            -- email only
  body        text not null check (char_length(body) between 1 and 2000),
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (stage_id, position)
);
alter table public.growth_stage_steps enable row level security;
drop policy if exists growth_stage_steps_read on public.growth_stage_steps;
create policy growth_stage_steps_read on public.growth_stage_steps for select
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());
drop trigger if exists growth_stage_steps_updated on public.growth_stage_steps;
create trigger growth_stage_steps_updated before update on public.growth_stage_steps
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- growth_messages: one row per (lead, step) — so a column's steps reach a
-- person only once. Carries the channel so history survives a step's deletion.
-- ---------------------------------------------------------------------------
create table if not exists public.growth_messages (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  lead_id     uuid not null references public.growth_leads(id) on delete cascade,
  stage_id    uuid references public.growth_lead_stages(id) on delete set null,
  step_id     uuid references public.growth_stage_steps(id) on delete set null,
  position    integer,
  channel     text not null check (channel in ('email', 'sms')),
  status      text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'skipped', 'failed', 'cancelled')),
  reason      text,
  scheduled_at timestamptz not null,
  sent_at     timestamptz,
  provider_id text,
  created_at  timestamptz not null default now(),
  unique (lead_id, step_id)
);
alter table public.growth_messages enable row level security;
drop policy if exists growth_messages_read on public.growth_messages;
create policy growth_messages_read on public.growth_messages for select
  using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());
create index if not exists growth_messages_due on public.growth_messages (scheduled_at) where status = 'queued';
create index if not exists growth_messages_lead on public.growth_messages (lead_id);

-- ---------------------------------------------------------------------------
-- Editing a column's steps (head admin / admin, own tenant).
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER: the function does its own authorization (growth_can_edit +
-- tenant check) and then writes growth_stage_steps, whose RLS has no write
-- policy. As security invoker the INSERT was always refused ("new row violates
-- row-level security policy"), so saving steps could never work.
create or replace function public.growth_save_steps(p_stage uuid, p_steps jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_tenant uuid := public.get_user_tenant_id();
  v_step jsonb;
  v_pos int := 0;
begin
  if not public.growth_can_edit() then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.growth_lead_stages where id = p_stage and tenant_id = v_tenant) then
    raise exception 'stage not found';
  end if;
  if jsonb_array_length(coalesce(p_steps, '[]'::jsonb)) > 5 then raise exception 'at most five steps'; end if;

  -- Replace; cancel in-flight sends for this column so edits do not leak.
  update public.growth_messages set status = 'cancelled', reason = 'steps_changed'
    where stage_id = p_stage and status = 'queued';
  delete from public.growth_stage_steps where stage_id = p_stage;

  for v_step in select * from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) loop
    if (v_step->>'channel') not in ('email', 'sms') then raise exception 'bad channel'; end if;
    insert into public.growth_stage_steps (tenant_id, stage_id, position, wait_minutes, channel, subject, body, enabled)
    values (
      v_tenant, p_stage, v_pos,
      greatest(0, coalesce((v_step->>'wait_minutes')::int, 0)),
      v_step->>'channel',
      nullif(v_step->>'subject', ''),
      coalesce(v_step->>'body', ''),
      coalesce((v_step->>'enabled')::boolean, true)
    );
    v_pos := v_pos + 1;
  end loop;
end; $$;
grant execute on function public.growth_save_steps(uuid, jsonb) to authenticated;

create or replace function public.growth_set_automation(p_stage uuid, p_on boolean)
returns void language plpgsql security invoker set search_path to 'public' as $$
declare v_tenant uuid := public.get_user_tenant_id();
begin
  if not public.growth_can_edit() then raise exception 'not allowed'; end if;
  update public.growth_lead_stages set automations_on = p_on, updated_at = now()
    where id = p_stage and tenant_id = v_tenant;
  -- Turning a column off stops its in-flight sends.
  if p_on = false then
    update public.growth_messages set status = 'cancelled', reason = 'automation_off'
      where stage_id = p_stage and status = 'queued';
  end if;
end; $$;
grant execute on function public.growth_set_automation(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Enqueue the current stage's steps for a lead (SECURITY DEFINER — runs from a
-- trigger). Skips channels the person opted out of, and SMS without consent.
-- ---------------------------------------------------------------------------
create or replace function public.growth_enqueue_stage(p_lead uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v record;
  v_step record;
begin
  select l.id, l.tenant_id, l.stage_id, l.stage_entered_at, l.is_test, l.no_emails, l.no_texts, l.texts_consent,
         s.automations_on, s.role
    into v
    from public.growth_leads l join public.growth_lead_stages s on s.id = l.stage_id
    where l.id = p_lead;
  if not found or v.automations_on is not true then return; end if;
  if v.role in ('booked', 'lost') then return; end if;  -- no follow-ups once booked/lost

  for v_step in
    select * from public.growth_stage_steps where stage_id = v.stage_id and enabled = true order by position
  loop
    if v_step.channel = 'email' and v.no_emails then continue; end if;
    if v_step.channel = 'sms' and (v.no_texts or v.texts_consent is not true) then continue; end if;
    insert into public.growth_messages (tenant_id, lead_id, stage_id, step_id, position, channel, status, scheduled_at)
    values (v.tenant_id, p_lead, v.stage_id, v_step.id, v_step.position, v_step.channel, 'queued',
            v.stage_entered_at + make_interval(mins => v_step.wait_minutes))
    on conflict (lead_id, step_id) do nothing;  -- a column's steps reach a person only once
  end loop;
end; $$;

-- Trigger: set stage_entered_at and (re)enqueue on arrival / move.
create or replace function public.growth_on_stage_change()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    perform public.growth_enqueue_stage(new.id);
  elsif tg_op = 'UPDATE' and new.stage_id is distinct from old.stage_id then
    -- moving to another column stops the old column's queued sends
    update public.growth_messages set status = 'cancelled', reason = 'moved'
      where lead_id = new.id and status = 'queued';
    perform public.growth_enqueue_stage(new.id);
  end if;
  return null;
end; $$;

create or replace function public.growth_stamp_stage_entered()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' or new.stage_id is distinct from old.stage_id then
    new.stage_entered_at := now();
  end if;
  return new;
end; $$;

drop trigger if exists growth_stamp_stage on public.growth_leads;
create trigger growth_stamp_stage before insert or update of stage_id on public.growth_leads
  for each row execute function public.growth_stamp_stage_entered();

drop trigger if exists growth_stage_entered on public.growth_leads;
create trigger growth_stage_entered after insert or update of stage_id on public.growth_leads
  for each row execute function public.growth_on_stage_change();

-- ---------------------------------------------------------------------------
-- A reply (email or text) stops the follow-ups and shows on the card.
-- ---------------------------------------------------------------------------
create or replace function public.growth_mark_replied(p_lead uuid, p_channel text, p_preview text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_tenant uuid;
begin
  select tenant_id into v_tenant from public.growth_leads where id = p_lead;
  if v_tenant is null then return; end if;
  update public.growth_leads set last_reply_at = now(), last_activity_at = now() where id = p_lead;
  update public.growth_messages set status = 'cancelled', reason = 'replied'
    where lead_id = p_lead and status = 'queued';
  insert into public.growth_lead_events (tenant_id, lead_id, kind, detail)
    values (v_tenant, p_lead, 'replied', jsonb_build_object('channel', p_channel, 'preview', left(coalesce(p_preview, ''), 200)));
end; $$;
grant execute on function public.growth_mark_replied(uuid, text, text) to service_role;

-- Opt out of one channel (Unsubscribe link / STOP text). The other kind still goes.
create or replace function public.growth_opt_out(p_lead uuid, p_channel text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_tenant uuid;
begin
  select tenant_id into v_tenant from public.growth_leads where id = p_lead;
  if v_tenant is null then return; end if;
  if p_channel = 'email' then update public.growth_leads set no_emails = true where id = p_lead;
  elsif p_channel = 'sms' then update public.growth_leads set no_texts = true where id = p_lead;
  else return; end if;
  update public.growth_messages set status = 'cancelled', reason = 'opted_out'
    where lead_id = p_lead and status = 'queued' and channel = p_channel;
  insert into public.growth_lead_events (tenant_id, lead_id, kind, detail)
    values (v_tenant, p_lead, 'opted_out', jsonb_build_object('channel', p_channel));
end; $$;
grant execute on function public.growth_opt_out(uuid, text) to service_role;

-- The scheduler claims due messages atomically (status -> 'sending', one worker,
-- no double-send). The sender then marks each 'sent' / 'failed' / 'skipped'.
-- A row stuck in 'sending' (a crashed sender) older than 15 minutes is reclaimed.
create or replace function public.growth_claim_due_messages(p_now timestamptz, p_limit int default 50)
returns setof public.growth_messages language plpgsql security definer set search_path to 'public' as $$
begin
  return query
  update public.growth_messages m set status = 'sending'
  where m.id in (
    select id from public.growth_messages
    where (status = 'queued' and scheduled_at <= p_now)
       or (status = 'sending' and created_at <= p_now - interval '15 minutes')
    order by scheduled_at limit p_limit
    for update skip locked
  )
  returning m.*;
end; $$;

-- The sender reports the outcome of one claimed message.
create or replace function public.growth_finish_message(p_id uuid, p_status text, p_reason text default null, p_provider text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v record;
begin
  if p_status not in ('sent', 'failed', 'skipped') then raise exception 'bad status'; end if;
  update public.growth_messages
    set status = p_status, reason = p_reason, provider_id = p_provider,
        sent_at = case when p_status = 'sent' then now() else sent_at end
    where id = p_id returning tenant_id, lead_id, position, channel into v;
  if found and p_status = 'sent' then
    insert into public.growth_lead_events (tenant_id, lead_id, kind, detail)
      values (v.tenant_id, v.lead_id, 'message_sent', jsonb_build_object('channel', v.channel, 'step', v.position + 1));
  end if;
end; $$;
grant execute on function public.growth_finish_message(uuid, text, text, text) to service_role;
grant execute on function public.growth_claim_due_messages(timestamptz, int) to service_role;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='growth_messages') then
    alter publication supabase_realtime add table public.growth_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='growth_stage_steps') then
    alter publication supabase_realtime add table public.growth_stage_steps;
  end if;
end $$;
