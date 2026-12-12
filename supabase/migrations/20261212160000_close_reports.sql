-- The report views answered with their owner's rights, so anyone, with no login, read every
-- company's payments, rentals, statements and profit per car. Only the staff portal and our own
-- functions use these 13. Visitors get nothing; everyone else gets what their own rights on the
-- tables behind allow. 20261212110000 closes those tables and repeats this, harmlessly.
-- rental_extension_totals waits for it: the booking site reads that one.
begin;
do $$
declare v text;
begin
  foreach v in array array[
    'v_customer_credit','v_rental_credit','v_payment_remaining','v_global_blacklist_details',
    'view_owner_revenue','view_payments_export','view_rentals_export','view_fines_export',
    'view_pl_by_vehicle','view_pl_consolidated','vehicle_pnl_rollup','view_aging_receivables',
    'view_customer_statements'
  ] loop
    if to_regclass('public.' || v) is not null then
      execute format('alter view public.%I set (security_invoker = true)', v);
      execute format('revoke all on public.%I from anon, public', v);
    end if;
  end loop;
end $$;
commit;
