-- =============================================================================
-- Lead line calls (Ghulam, 22 Dec 2026): Bryan calls a lead from the lead page
-- through the Drive247 lead line on Telnyx (+1 512-543-9684). The call is
-- recorded, transcribed and summarised on the lead's page.
--
--   lead_line_get_key()  the lead line's Telnyx key, kept in Vault as
--                        'lead_line_telnyx_api_key' (production has no room for
--                        another Edge secret). service_role only.
--   lead_outreach_settings.lead_line_*   ids of the Telnyx pieces the line uses
--   lead_line_agents     one browser-phone login per super admin
--   lead_calls           every call on the line: who, to whom, how it went,
--                        the recording link and the transcript
-- =============================================================================

create or replace function public.lead_line_get_key()
returns text
language sql
security definer
set search_path = public, vault
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'lead_line_telnyx_api_key' limit 1
$$;
revoke all on function public.lead_line_get_key() from public, anon, authenticated;
grant execute on function public.lead_line_get_key() to service_role;

alter table public.lead_outreach_settings
  add column if not exists lead_line_ovp_id text,
  add column if not exists lead_line_texml_app_id text,
  add column if not exists lead_line_cred_conn_id text,
  add column if not exists lead_line_sip_subdomain text;

create table if not exists public.lead_line_agents (
  app_user_id   uuid primary key references public.app_users(id) on delete cascade,
  credential_id text not null,
  sip_username  text not null,
  created_at    timestamptz not null default now()
);
alter table public.lead_line_agents enable row level security;

create table if not exists public.lead_calls (
  id            uuid primary key default gen_random_uuid(),
  lead_id       uuid references public.signup_leads(id) on delete cascade,
  direction     text not null default 'outbound' check (direction in ('outbound', 'inbound')),
  mode          text not null default 'browser' check (mode in ('browser', 'mobile', 'inbound')),
  by_email      text,
  to_number     text not null,
  from_number   text,
  mobile        text,
  status        text not null default 'pending'
                check (status in ('pending', 'dialing', 'ringing', 'answered', 'completed', 'no_answer', 'busy', 'failed', 'missed')),
  call_sid      text,
  duration_sec  integer,
  recording_url text,
  transcript    text,
  event_id      uuid references public.lead_events(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists lead_calls_lead_idx on public.lead_calls (lead_id, created_at desc);
create index if not exists lead_calls_pending_idx on public.lead_calls (to_number, created_at desc) where status = 'pending';
create index if not exists lead_calls_sid_idx on public.lead_calls (call_sid);
alter table public.lead_calls enable row level security;
-- No policies: only the edge functions (service role) read or write these.
