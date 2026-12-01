-- feat-017 · The monthly "your results" email to operators (Bryan's document, item 11).
-- One row per company per month sent, so a company is never emailed twice for the same month.
create table if not exists public.monthly_results_sends (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  month date not null,
  bookings integer not null default 0,
  kept numeric not null default 0,
  sent_at timestamptz not null default now(),
  primary key (tenant_id, month)
);
alter table public.monthly_results_sends enable row level security;
drop policy if exists "super admins read monthly results" on public.monthly_results_sends;
create policy "super admins read monthly results" on public.monthly_results_sends
  for select to authenticated using (public.is_super_admin());

-- 14:00 UTC on the 1st, 2nd and 3rd of each month (a missed run is caught up), built from the
-- existing customer-management-run job so the key never sits here.
do $$
declare v_cmd text;
begin
  select replace(command, 'customer-management-run', 'monthly-results-run') into v_cmd
    from cron.job where jobname = 'customer-management-run';
  if v_cmd is not null then
    perform cron.unschedule(jobid) from cron.job where jobname = 'monthly-results-run';
    perform cron.schedule('monthly-results-run', '0 14 1-3 * *', v_cmd);
  end if;
end $$;
