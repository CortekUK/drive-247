-- A new company starts with the usual expense categories (Hamza, 12 Dec 2026).
-- Without them it could not save a car expense. On staging since 12 Dec, but the file never
-- reached git, so production never got it. Written out from staging on 19 Dec 2026.
-- New companies only: companies that already exist are not touched here.
-- Undo: drop trigger trigger_seed_expense_categories on public.tenants; then drop both functions.

begin;

CREATE OR REPLACE FUNCTION public.seed_expense_categories(p_tenant_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.expense_categories (tenant_id, name, pnl_bucket, category_type, is_default, sort_order)
  values
    (p_tenant_id, 'Repair',    'Expenses', 'vehicle',  true,  10),
    (p_tenant_id, 'Service',   'Service',  'vehicle',  true,  20),
    (p_tenant_id, 'Tyres',     'Expenses', 'vehicle',  true,  30),
    (p_tenant_id, 'Valet',     'Expenses', 'vehicle',  true,  40),
    (p_tenant_id, 'Accessory', 'Expenses', 'vehicle',  true,  50),
    (p_tenant_id, 'Other',     'Expenses', 'vehicle',  true,  60),
    (p_tenant_id, 'Insurance', 'Expenses', 'business', false, 70),
    (p_tenant_id, 'Fuel',      'Expenses', 'business', false, 80),
    (p_tenant_id, 'Cleaning',  'Expenses', 'business', false, 90),
    (p_tenant_id, 'Rent',      'Expenses', 'business', false, 100),
    (p_tenant_id, 'Utilities', 'Expenses', 'business', false, 110),
    (p_tenant_id, 'Marketing', 'Expenses', 'business', false, 120),
    (p_tenant_id, 'Software',  'Expenses', 'business', false, 130),
    (p_tenant_id, 'Salaries',  'Expenses', 'business', false, 140),
    (p_tenant_id, 'Parking',   'Expenses', 'business', false, 150),
    (p_tenant_id, 'Tolls',     'Expenses', 'business', false, 160)
  on conflict (tenant_id, name) do nothing;
$function$;

CREATE OR REPLACE FUNCTION public.seed_expense_categories_for_tenant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.seed_expense_categories(new.id);
  return new;
end;
$function$;

revoke all on function public.seed_expense_categories(uuid) from public, anon, authenticated;
revoke all on function public.seed_expense_categories_for_tenant() from public, anon, authenticated;
grant execute on function public.seed_expense_categories(uuid) to service_role;
grant execute on function public.seed_expense_categories_for_tenant() to service_role;

drop trigger if exists trigger_seed_expense_categories on public.tenants;
create trigger trigger_seed_expense_categories
  after insert on public.tenants
  for each row execute function public.seed_expense_categories_for_tenant();

commit;
