-- admin_company_billing(), third version (21 Dec 2026): the last payment is the
-- amount Stripe actually took and Stripe's own invoice date, not the plan price
-- and the time our row was written. Best Ways Cars paid $100 (a $50 discount on
-- a $150 plan) on an invoice dated Dec 12; the page said "$150/mo, last paid
-- Dec 13". Labels and rules are unchanged (see 20261221120000).

drop function if exists public.admin_company_billing();

create or replace function public.admin_company_billing()
returns table (
  tenant_id uuid,
  label text,
  subscription_status text,
  plan_amount_cents integer,
  paid_total_cents bigint,
  last_paid_at timestamptz,
  last_paid_cents integer,
  has_card boolean,
  rentals_30d integer,
  team_email boolean,
  stripe_subscription_id text,
  stripe_account text,
  stripe_mode text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_super_admin() then
    raise exception 'super admins only' using errcode = '42501';
  end if;

  return query
  with sub as (
    -- The live subscription if there is one, else the latest.
    select distinct on (s.tenant_id) s.tenant_id, s.status::text as status, s.amount, s.card_last4,
           s.stripe_subscription_id, s.stripe_account::text as stripe_account
    from tenant_subscriptions s
    order by s.tenant_id, (s.status::text in ('active', 'trialing', 'past_due', 'unpaid')) desc, s.created_at desc
  ),
  inv as (
    select i.tenant_id,
           coalesce(sum(i.amount_paid) filter (where i.status::text = 'paid'), 0)::bigint as paid,
           (array_agg(coalesce(i.invoice_date, i.created_at) order by coalesce(i.invoice_date, i.created_at) desc)
              filter (where i.status::text = 'paid' and i.amount_paid > 0))[1] as last_paid,
           (array_agg(i.amount_paid order by coalesce(i.invoice_date, i.created_at) desc)
              filter (where i.status::text = 'paid' and i.amount_paid > 0))[1]::int as last_paid_amount
    from tenant_subscription_invoices i
    group by i.tenant_id
  ),
  r as (
    select x.tenant_id, count(*)::int as n
    from rentals x
    where x.created_at > now() - interval '30 days'
    group by x.tenant_id
  ),
  base as (
    select t.id, t.status::text as tstatus, t.tenant_type::text as ttype, t.subscription_stripe_mode::text as smode,
           lower(btrim(coalesce(t.admin_email, t.contact_email, ''))) as email,
           sub.status as sstatus, sub.amount, sub.card_last4, sub.stripe_subscription_id, sub.stripe_account,
           coalesce(inv.paid, 0) as paid, inv.last_paid, inv.last_paid_amount, coalesce(r.n, 0) as rentals
    from tenants t
    left join sub on sub.tenant_id = t.id
    left join inv on inv.tenant_id = t.id
    left join r on r.tenant_id = t.id
  ),
  flagged as (
    select b.*,
           exists (
             select 1 from team_email_rules tr
             where b.email <> ''
               and (b.email = tr.pattern or (tr.pattern like '@%' and b.email like '%' || tr.pattern))
           ) as team
    from base b
  )
  select f.id,
         case
           when f.ttype = 'test' or f.smode = 'test' or f.team then 'test'
           when f.tstatus = 'suspended' then 'ended'
           when f.sstatus in ('active', 'trialing') and f.paid > 0 then 'paying'
           when f.sstatus in ('past_due', 'unpaid') then 'failed'
           when f.sstatus in ('active', 'trialing') then 'trial'
           else 'ended'
         end,
         f.sstatus,
         f.amount::int,
         f.paid,
         f.last_paid,
         f.last_paid_amount,
         f.card_last4 is not null,
         f.rentals,
         f.team,
         f.stripe_subscription_id,
         f.stripe_account,
         coalesce(f.smode, 'live')
  from flagged f;
end;
$$;

revoke all on function public.admin_company_billing() from public, anon;
grant execute on function public.admin_company_billing() to authenticated, service_role;

