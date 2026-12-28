-- ============================================================================
-- feat-035 Growth > Leads — one-click "Connect Google Ads" (OAuth)
--
-- Adds the Google analogue of growth_source_pages (the Meta Page-token table):
-- the Ads accounts a tenant connected with Google sign-in, with the refresh
-- token the scheduled poller (growth-poll-google) uses to pull lead-form
-- submissions. Tenants never read this table (it holds a token); only the server
-- (service role) and a super admin, exactly like growth_source_pages.
--
-- The paste-a-webhook path (growth_webhook_keys + growth-webhook-google) is left
-- untouched as a fallback. Additive only — nothing existing changes.
-- ============================================================================

create table if not exists public.growth_google_accounts (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  source_id        uuid not null references public.growth_sources(id) on delete cascade,
  customer_id      text not null,                 -- the Ads account, 10 digits, no dashes
  descriptive_name text,                          -- the account's name, for the picker + label
  login_customer_id text,                         -- the manager (MCC) id, when the account sits under one
  refresh_token    text not null,                 -- server-only; the poller trades it for an access token
  selected         boolean not null default false,-- the tenant ticked this account to receive leads
  last_polled_at   timestamptz,                   -- high-water mark for the poller
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (tenant_id, customer_id)
);
alter table public.growth_google_accounts enable row level security;
-- No tenant SELECT policy on purpose: the row carries a refresh token. The connect
-- edge function (service role) returns the account names to the picker; the status
-- and label the tenant sees live on growth_sources, which they can read.
drop policy if exists growth_google_accounts_super on public.growth_google_accounts;
create policy growth_google_accounts_super on public.growth_google_accounts for select
  using (public.is_super_admin());

drop trigger if exists growth_google_accounts_updated on public.growth_google_accounts;
create trigger growth_google_accounts_updated before update on public.growth_google_accounts
  for each row execute function public.handle_updated_at();

-- The poller finds work by selected account; index for it.
create index if not exists growth_google_accounts_selected_idx
  on public.growth_google_accounts (selected) where selected = true;
