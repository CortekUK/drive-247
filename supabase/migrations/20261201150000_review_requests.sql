-- feat-014 · Automatic review requests after each rental (Bryan's document, item 12).
--
-- After a rental is returned (status Closed), the renter is sent one "How was your trip?" email, and a
-- text when the company can send texts, with a link to the company's Google Business Profile review
-- page. Only real renters, once per rental, nothing pre-written. The company switches it on by adding
-- its review link (portal: Website → Settings → Google reviews).

alter table public.tenants
  add column if not exists google_review_url text,
  add column if not exists review_requests_enabled boolean not null default true;

create table if not exists public.rental_review_requests (
  rental_id uuid primary key references public.rentals(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  customer_id uuid,
  claimed_at timestamptz not null default now(),
  email_sent boolean not null default false,
  sms_sent boolean not null default false,
  error text
);
create index if not exists rental_review_requests_tenant on public.rental_review_requests (tenant_id, claimed_at desc);

alter table public.rental_review_requests enable row level security;
drop policy if exists "staff read their review requests" on public.rental_review_requests;
create policy "staff read their review requests" on public.rental_review_requests
  for select to authenticated using (tenant_id = public.get_user_tenant_id() or public.is_super_admin());
-- Written only by the review-requests-run function (service role).

-- Every 15 minutes, built from the existing customer-management-run job so the key never sits here.
do $$
declare v_cmd text;
begin
  select replace(command, 'customer-management-run', 'review-requests-run') into v_cmd
    from cron.job where jobname = 'customer-management-run';
  if v_cmd is not null then
    perform cron.unschedule(jobid) from cron.job where jobname = 'review-requests-run';
    perform cron.schedule('review-requests-run', '*/15 * * * *', v_cmd);
  end if;
end $$;
