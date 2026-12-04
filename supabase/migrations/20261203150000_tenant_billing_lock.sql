-- Change 4 (Ghulam, 3 Dec 2026): after the LAST failed retry of a subscription
-- payment, the company's booking site shows "Subscription payment failed, pay
-- here" until all dues are paid, the same as its portal.
--
-- The booking site is public, and the invoice table must never be readable by
-- the anon key (its hosted links act as bearer links to view and pay). So the
-- site asks only this: is the company locked for unpaid dues, yes or no. No
-- amounts, ids or links leave the database.
--
-- v2 companies only (Ghulam, 4 Dec 2026): a company still on v1
-- (tenants.portal_experience is not 'v2') is never locked by this; its booking
-- site keeps working as before.
--
-- Never locked while a super admin has set the company to "Soft subscription
-- block" (tenants.subscription_gate_disabled). Otherwise:
-- Locked when the company has no active or trialing subscription AND it has an
-- unpaid (open or uncollectible) invoice that either
--   - Stripe has tried and will not try again (next_payment_attempt is null), or
--   - is past the grace window (admin_settings.subscription_grace_days, default 7)
-- Mirrors `retriesExhausted` / `isGraceExpired` in the portal's
-- use-tenant-subscription.ts and _shared/subscription-gate.ts.

create or replace function public.get_tenant_billing_lock(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with grace as (
    select coalesce(
      (select subscription_grace_days from admin_settings
        where subscription_grace_days between 0 and 90
        order by subscription_grace_days desc limit 1),
      7) as days
  ),
  latest as (
    select id, status, created_at from tenant_subscriptions
    where tenant_id = p_tenant_id
    order by created_at desc
    limit 1
  )
  -- A super admin's "Soft subscription block" (tenants.subscription_gate_disabled)
  -- keeps this company unlocked everywhere, the same as its portal and the server gate.
  select coalesce((select portal_experience::text from tenants where id = p_tenant_id), 'v1') = 'v2'
     and not coalesce((select subscription_gate_disabled from tenants where id = p_tenant_id), false)
     and exists (select 1 from latest where status = 'past_due' or status in ('canceled', 'unpaid', 'incomplete_expired'))
     and not exists (
       select 1 from tenant_subscriptions
       where tenant_id = p_tenant_id and status in ('active', 'trialing')
     )
     and exists (
       select 1
       from tenant_subscription_invoices i, latest l, grace g
       where i.tenant_id = p_tenant_id
         and i.status in ('open', 'uncollectible')
         and (i.subscription_id = l.id or (i.subscription_id is null and coalesce(i.invoice_date, i.created_at) >= l.created_at))
         and (
           (coalesce(i.attempt_count, 0) >= 1 and i.next_payment_attempt is null)
           or coalesce(i.period_end, i.invoice_date, i.created_at) + make_interval(days => g.days) <= now()
         )
     );
$$;

revoke all on function public.get_tenant_billing_lock(uuid) from public;
grant execute on function public.get_tenant_billing_lock(uuid) to anon, authenticated, service_role;
