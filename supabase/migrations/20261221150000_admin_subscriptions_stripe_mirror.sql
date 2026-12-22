-- Super admin → Rental Companies → Subscriptions (Ghulam, 21 Dec 2026).
--
-- The tab lists every platform subscription the way Stripe's own
-- Subscriptions page does, so the two can be compared row for row. The rows
-- are tenant_subscriptions, kept in step with Stripe three ways:
--   1. subscription-webhook, the moment Stripe sends an event;
--   2. reconcile-subscriptions every hour (pg_cron), which re-reads EVERY
--      subscription and its last 12 invoices from both Stripe accounts and
--      repairs anything a lost webhook left behind;
--   3. the tab's "Sync with Stripe" button, which runs (2) on demand.
-- Every full run is written to stripe_sync_runs, so the tab can say when the
-- data was last checked against Stripe.
--
-- New on tenant_subscriptions, filled by reconcile-subscriptions from Stripe:
--   customer_email / customer_name  the Stripe customer, as Stripe lists it
--   pause_collection                Stripe's pause_collection.behavior, or null
--   stripe_mode                     'live' or 'test' (which Stripe mode it is in)
--   stripe_created_at               when Stripe created it (the tab sorts on it)

alter table public.tenant_subscriptions
  add column if not exists customer_email text,
  add column if not exists customer_name text,
  add column if not exists pause_collection text,
  add column if not exists stripe_mode text,
  add column if not exists stripe_created_at timestamptz;

create table if not exists public.stripe_sync_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'cron',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  subscriptions_seen integer,
  changed integer,
  invoices_changed integer,
  unlinked integer,
  errors integer,
  detail jsonb
);
create index if not exists stripe_sync_runs_started_idx on public.stripe_sync_runs (started_at desc);

alter table public.stripe_sync_runs enable row level security;
drop policy if exists "Super admins read stripe sync runs" on public.stripe_sync_runs;
create policy "Super admins read stripe sync runs" on public.stripe_sync_runs
  for select to authenticated using (public.is_super_admin());
revoke all on public.stripe_sync_runs from public, anon;
grant select on public.stripe_sync_runs to authenticated;
grant all on public.stripe_sync_runs to service_role;

-- One row per Stripe subscription, for the Subscriptions tab. Super admins only.
create or replace function public.admin_subscriptions()
returns table (
  id uuid,
  tenant_id uuid,
  company_name text,
  stripe_subscription_id text,
  stripe_customer_id text,
  stripe_account text,
  stripe_mode text,
  status text,
  pause_collection text,
  paused_by_us boolean,
  customer_email text,
  customer_name text,
  amount_cents integer,
  due_cents bigint,
  stripe_created_at timestamptz,
  last_synced_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.tenant_id,
    t.company_name,
    s.stripe_subscription_id,
    s.stripe_customer_id,
    coalesce(s.stripe_account, 'uk'),
    coalesce(s.stripe_mode, t.subscription_stripe_mode, 'live'),
    s.status::text,
    s.pause_collection,
    exists (
      select 1 from tenant_subscription_pauses p
      where p.tenant_id = s.tenant_id and p.status = 'active'
    ),
    coalesce(s.customer_email, t.contact_email),
    coalesce(s.customer_name, t.admin_name),
    s.amount,
    coalesce((
      select sum(greatest(i.amount_due - coalesce(i.amount_paid, 0), 0))
      from tenant_subscription_invoices i
      where i.subscription_id = s.id
        and i.status::text in ('open', 'uncollectible')
    ), 0)::bigint,
    s.stripe_created_at,
    s.last_synced_at
  from tenant_subscriptions s
  left join tenants t on t.id = s.tenant_id
  where public.is_super_admin()
  order by coalesce(s.stripe_created_at, s.created_at) desc;
$$;

revoke all on function public.admin_subscriptions() from public, anon;
grant execute on function public.admin_subscriptions() to authenticated, service_role;
