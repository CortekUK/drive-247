-- Prepaid-card emails (Neema, 7 Dec 2026).
--
-- A prepaid card gets two short emails with a Change card button (a one-time
-- sign-in link straight to Billing, through card_add_links / card-link):
--
--   saved         when the prepaid card is saved (signup-provision, platform-card)
--   trial_ending  in the trial's last 3 days, while that card is still on file
--                 (card-reminder-run)
--
-- One row per email, unique per company, kind and card, so each goes once even
-- when the hourly run or a retried signup asks twice. Edge functions only.

create table if not exists public.prepaid_card_emails (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  kind text not null check (kind in ('saved', 'trial_ending')),
  card_last4 text not null default '',
  email text not null,
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed')),
  detail text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create unique index if not exists prepaid_card_emails_once
  on public.prepaid_card_emails (tenant_id, kind, card_last4);

alter table public.prepaid_card_emails enable row level security;
revoke all on public.prepaid_card_emails from anon, authenticated;

comment on table public.prepaid_card_emails is
  'Prepaid-card emails sent (saved, trial_ending): one per company, kind and card. Edge functions only.';
