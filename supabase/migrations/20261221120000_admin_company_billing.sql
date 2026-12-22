-- admin_company_billing(): one billing label per rental company, for the
-- super admin's Rental Companies page (Bryan, 21 Dec 2026).
--
-- "Production + Active" counted 89 companies when about 28 pay. tenant_type is
-- set once at signup and never changes, and status only says whether we
-- suspended them. This works the real state out from what Stripe has already
-- told us (tenant_subscriptions / tenant_subscription_invoices, kept in step by
-- the webhooks), so nobody has to keep a label up to date by hand.
--
-- Labels, first match wins:
--   test     marked Test, on Stripe test mode, or the owner's email is on the
--            team list (team_email_rules)
--   ended    suspended by us, or no live subscription (cancelled, none)
--   paying   subscription active or on an extended trial, and Stripe has taken
--            at least one payment above $0
--   failed   the bill is overdue (past_due / unpaid)
--   trial    free trial, or active but nothing paid yet
--
-- Super admins only: everyone else gets an error, not an empty list.

create or replace function public.admin_company_billing()
returns table (
  tenant_id uuid,
  label text,
  subscription_status text,
  plan_amount_cents integer,
  paid_total_cents bigint,
  last_paid_at timestamptz,
  has_card boolean,
  rentals_30d integer,
  team_email boolean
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
    select distinct on (s.tenant_id) s.tenant_id, s.status::text as status, s.amount, s.card_last4
    from tenant_subscriptions s
    order by s.tenant_id, (s.status::text in ('active', 'trialing', 'past_due', 'unpaid')) desc, s.created_at desc
  ),
  inv as (
    select i.tenant_id,
           coalesce(sum(i.amount_paid) filter (where i.status::text = 'paid'), 0)::bigint as paid,
           max(i.created_at) filter (where i.status::text = 'paid' and i.amount_paid > 0) as last_paid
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
           sub.status as sstatus, sub.amount, sub.card_last4,
           coalesce(inv.paid, 0) as paid, inv.last_paid, coalesce(r.n, 0) as rentals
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
         f.card_last4 is not null,
         f.rentals,
         f.team
  from flagged f;
end;
$$;

revoke all on function public.admin_company_billing() from public, anon;
grant execute on function public.admin_company_billing() to authenticated, service_role;

-- Hamza's live QA signups use this address; on the team list they label
-- themselves Test (and sign up on Stripe test mode from now on).
insert into public.team_email_rules (pattern, note)
values ('hamza.shafique12123+qatask@gmail.com', 'Hamza QA signups (admin billing labels, 21 Dec 2026)')
on conflict (pattern) do nothing;
