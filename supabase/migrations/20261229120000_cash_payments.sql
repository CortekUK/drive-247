-- feat-030 · "I'll take cash for now" (Ghulam, 29 Dec 2026).
--
-- tenants.cash_payments_since: when the owner or an admin chose to add rentals
-- with no payment company connected, recording cash, a bank transfer or their own
-- card machine by hand. Null = never chosen. It only counts while nothing is
-- connected: connecting Stripe or Square brings the card options back by itself.
--
-- Staff may update their own company's row (tenants_update_own_or_super), so the
-- rule "owner or admin only" is kept by a trigger that fires for this column alone.
-- Not granted to anon: nothing public reads it.
--
-- Idempotent.

alter table public.tenants
  add column if not exists cash_payments_since timestamptz;

comment on column public.tenants.cash_payments_since is
  'feat-030: when the company chose "I''ll take cash for now" in New Rental. Null = never. Only counts while no Stripe or Square account is connected.';

create or replace function public.guard_cash_payments_choice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.cash_payments_since is distinct from old.cash_payments_since
     and auth.uid() is not null
     and not public.is_super_admin()
     and not exists (
       select 1 from public.app_users u
       where u.auth_user_id = auth.uid()
         and u.tenant_id = new.id
         and u.is_active is not false
         and u.role in ('head_admin', 'admin')
     )
  then
    raise exception 'Only the owner or an admin can choose how the company is paid.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_cash_payments_choice() from public, anon, authenticated;

drop trigger if exists trg_guard_cash_payments_choice on public.tenants;
create trigger trg_guard_cash_payments_choice
  before update of cash_payments_since on public.tenants
  for each row execute function public.guard_cash_payments_choice();
