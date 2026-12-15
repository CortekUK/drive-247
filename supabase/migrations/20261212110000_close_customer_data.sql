-- feat-024 privacy, phase 1: nobody sees anyone else's customers, bookings or money.
--
-- Who may see a row after this:
--   staff      rows of their own company
--   renter     their own rows
--   visitor    nothing (the booking sites use their own server, and the two public_* functions)
--   super admin, service role   everything
--
-- Needs 20261212105000_customer_data_helpers.sql first.
-- Every earlier permissive rule on these tables is dropped, whatever its name, because one
-- open rule is enough to let everybody in. RESTRICTIVE rules (r812_*, f024_*) only take away,
-- so they stay. Must go out together with the booking site and portal of the same commit.
-- Undo: ROLLBACK_20261212110000_close_customer_data.sql.txt

begin;

-- ── the tables ────────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'customers','rentals','payments','invoices','ledger_entries','identity_verifications',
    'customer_users','rental_extras_selections','blocked_identities','global_blacklist',
    'payment_applications'
  ] loop
    for p in select policyname from pg_policies
              where schemaname = 'public' and tablename = t and permissive = 'PERMISSIVE' loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- staff: their own company's rows, read and write
  foreach t in array array[
    'customers','rentals','payments','invoices','ledger_entries','identity_verifications',
    'customer_users','blocked_identities','payment_applications'
  ] loop
    execute format(
      'create policy f024_staff_own_company on public.%I for all to authenticated
         using (tenant_id = (select get_user_tenant_id()) or (select is_super_admin()))
         with check (tenant_id = (select get_user_tenant_id()) or (select is_super_admin()))', t);
  end loop;

  -- renter: their own rows, read only
  foreach t in array array['rentals','payments','invoices','ledger_entries','identity_verifications'] loop
    execute format(
      'create policy f024_renter_own on public.%I for select to authenticated
         using (customer_id in (select rls_my_customer_ids()))', t);
  end loop;
end $$;

create policy f024_renter_own on public.customers for select to authenticated
  using (id in (select rls_my_customer_ids()));
create policy f024_renter_update_own on public.customers for update to authenticated
  using (id in (select rls_my_customer_ids())) with check (id in (select rls_my_customer_ids()));

create policy f024_renter_own on public.customer_users for select to authenticated
  using (auth_user_id = (select auth.uid()));

create policy f024_renter_own on public.payment_applications for select to authenticated
  using (exists (select 1 from payments p where p.id = payment_id and p.customer_id in (select rls_my_customer_ids())));

-- Gig proofs: staff and the renter already have proper rules; visitors had open ones.
drop policy if exists "Anon can view gig driver images" on public.gig_driver_images;
drop policy if exists "Anon can insert gig driver images" on public.gig_driver_images;

create policy f024_staff_own_company on public.rental_extras_selections for all to authenticated
  using (exists (select 1 from rentals r where r.id = rental_id and rls_staff_of(r.tenant_id)))
  with check (exists (select 1 from rentals r where r.id = rental_id and rls_staff_of(r.tenant_id)));
create policy f024_renter_own on public.rental_extras_selections for select to authenticated
  using (exists (select 1 from rentals r where r.id = rental_id and r.customer_id in (select rls_my_customer_ids())));

-- An ID check started before the person was a customer can carry no company of its own.
create policy f024_staff_through_customer on public.identity_verifications for select to authenticated
  using (tenant_id is null and exists (
    select 1 from customers c where c.id = customer_id and rls_staff_of(c.tenant_id)));

-- The platform list is the same for every company, so staff read it. Never renters or visitors.
create policy f024_staff_read on public.global_blacklist for select to authenticated
  using ((select rls_is_staff()));
create policy f024_super_admin on public.global_blacklist for all to authenticated
  using ((select is_super_admin())) with check ((select is_super_admin()));

-- ── views answered with the owner's rights, so they ignored every rule above ────────────────
do $$
declare v text;
begin
  foreach v in array array[
    'v_customer_credit','v_rental_credit','v_payment_remaining','v_global_blacklist_details',
    'view_owner_revenue','view_payments_export','view_rentals_export','view_fines_export',
    'view_pl_by_vehicle','view_pl_consolidated','vehicle_pnl_rollup','view_aging_receivables',
    'view_customer_statements','rental_extension_totals'
  ] loop
    if to_regclass('public.' || v) is not null then
      execute format('alter view public.%I set (security_invoker = true)', v);
      execute format('revoke all on public.%I from anon', v);
    end if;
  end loop;
end $$;

-- ── functions that answered, or changed things, for anyone who knew an id ───────────────────
do $$
declare f record;
begin
  -- not for visitors
  for f in select oid::regprocedure sig from pg_proc
            where pronamespace = 'public'::regnamespace and proname = any (array[
      'approve_payment','reject_payment','block_customer','unblock_customer','dispose_vehicle',
      'swap_rental_vehicle','cancel_installment_plan','trax_price_suggest','get_rag_metrics',
      'get_pending_rental_requests','get_customer_rag_context','check_and_update_global_blacklist',
      'get_customer_statement','get_customer_credit','get_customer_net_position',
      'get_customer_balance_with_status','get_rental_credit','get_payment_remaining',
      'get_pending_bookings_count','get_pending_payments_count','get_expiring_bookings',
      'apply_payment','apply_payment_fully','approve_booking_payment','reject_booking_payment',
      'backfill_payment_rental_ids','create_installment_plan','finalize_rental_extension',
      'fine_void_charge','generate_daily_reminders','generate_monthly_charges',
      'get_installments_for_reminder','get_pending_charges_for_reminders','get_refunds_due_today',
      'increment_payg_reminder_count','installment_settle_invoice','payment_auto_apply_due_credit',
      'process_payment_transaction','recalculate_vehicle_pl','update_customer_balance',
      'update_refund_status'])
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;

  -- readers: answer with the caller's own rights
  for f in select oid::regprocedure sig from pg_proc
            where pronamespace = 'public'::regnamespace and proname = any (array[
      'get_pending_rental_requests','get_customer_rag_context','get_customer_statement',
      'get_customer_credit','get_customer_net_position','get_customer_balance_with_status',
      'get_rental_credit','get_payment_remaining','get_pending_bookings_count',
      'get_pending_payments_count','get_expiring_bookings'])
  loop
    execute format('alter function %s security invoker', f.sig);
  end loop;

  -- only our own server calls these
  for f in select oid::regprocedure sig from pg_proc
            where pronamespace = 'public'::regnamespace and proname = any (array['add_credits','deduct_credits'])
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- ── files ───────────────────────────────────────────────────────────────────────────────────
create or replace function public.storage_photo_can_access(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  -- "<customer id>-<time>.png"
  select exists (
    select 1 from customers c
     where c.id::text = left(p_name, 36)
       and (rls_staff_of(c.tenant_id) or c.id in (select rls_my_customer_ids())));
$$;

create or replace function public.storage_gig_can_access(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  -- "<company id>/<customer id>/<file>". A file still in pending/ opens for staff only, through
  -- the customer's record: a renter writes their own records, so a record proves nothing for them.
  select exists (
    select 1 from customers c
     where c.tenant_id::text = split_part(p_name, '/', 1)
       and c.id::text = split_part(p_name, '/', 2)
       and (rls_staff_of(c.tenant_id) or c.id in (select rls_my_customer_ids())))
  or exists (
    select 1 from gig_driver_images g
     where g.image_url = p_name and p_name like 'pending/%' and rls_staff_of(g.tenant_id));
$$;

do $$
declare p record;
begin
  for p in select policyname from pg_policies
            where schemaname = 'storage' and tablename = 'objects'
              and coalesce(qual, '') || coalesce(with_check, '') ~ '''(customer-photos|gig-driver-images)'''
              and not ('service_role' = any (roles)) loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

create policy f024_photos on storage.objects for all to authenticated
  using (bucket_id = 'customer-photos' and storage_photo_can_access(name))
  with check (bucket_id = 'customer-photos' and storage_photo_can_access(name));
create policy f024_gig on storage.objects for all to authenticated
  using (bucket_id = 'gig-driver-images' and storage_gig_can_access(name))
  with check (bucket_id = 'gig-driver-images' and storage_gig_can_access(name));
-- Before there is a customer: a visitor may drop a file into pending/, and not read it back.
create policy f024_gig_pending on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'gig-driver-images' and name like 'pending/%');

update storage.buckets set public = false
 where id in ('customer-documents', 'customer-photos', 'gig-driver-images');

commit;
