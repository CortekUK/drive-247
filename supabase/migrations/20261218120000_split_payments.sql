-- feat-033 · Split payments and the one-rental model (v2 only).
--
-- One kind of rental, always with an end date. A long rental can be paid in
-- parts: the first part at booking, each later part one day before the days it
-- covers. Staying longer is an extension, and its days follow the same split.
--
-- HOW IT SITS ON THE LEDGER. The ledger only ever holds what has been BILLED.
-- At booking it gets the first part (and every one-off cost). The parts still
-- to come wait in rental_split_payments and are billed, one by one, the day
-- before their days start (v2_bill_split_payment). So everything that already
-- reads "what does this rental owe" from the ledger keeps working unchanged:
-- the card form, payment links, paid in person, the customer's Pay button.
--
-- v1 IS NOT TOUCHED. Nothing here changes a v1 table's columns, and no v1
-- function is replaced. The three triggers below do nothing for a rental that
-- has no row in rental_payment_plans, and can never fail the write they ride on.
--
-- New tables only (no new column on rentals or tenants), so the column order of
-- the shared tables stays the same on staging and production.

-- ───────────────────────────── who may do what ─────────────────────────────

/** The service role, or SQL run by the platform itself (a scheduled job). */
create or replace function public.v2_is_service()
returns boolean language sql stable set search_path to 'public' as $$
  select coalesce(auth.role(), '') = 'service_role' or session_user in ('postgres', 'supabase_admin');
$$;

/** Signed-in staff of this company who may change things (not view-only), or a super admin. */
create or replace function public.v2_is_staff_of(p_tenant uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from app_users u
     where u.auth_user_id = auth.uid()
       and coalesce(u.is_active, true)
       and (u.is_super_admin is true or (u.tenant_id = p_tenant and coalesce(u.role, '') <> 'viewer'))
  );
$$;

/** Any signed-in staff of this company, view-only included. For reading. */
create or replace function public.v2_is_any_staff_of(p_tenant uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from app_users u
     where u.auth_user_id = auth.uid()
       and coalesce(u.is_active, true)
       and (u.is_super_admin is true or u.tenant_id = p_tenant)
  );
$$;

/** The signed-in customer this rental belongs to. */
create or replace function public.v2_is_renter_of(p_rental uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from rentals r
      join customer_users cu on cu.customer_id = r.customer_id
     where r.id = p_rental and cu.auth_user_id = auth.uid()
  );
$$;

-- ──────────────────────────────── the tables ───────────────────────────────

-- The company's two settings. No row means off.
create table if not exists public.tenant_payment_settings (
  tenant_id              uuid primary key references public.tenants(id) on delete cascade,
  split_payments_enabled boolean not null default false,
  split_every_days       integer not null default 30 check (split_every_days between 1 and 365),
  updated_at             timestamptz not null default now(),
  updated_by             uuid
);

-- One row for every rental made the v2 way, split or not. Its existence is what
-- marks a rental as a v2 rental.
create table if not exists public.rental_payment_plans (
  rental_id            uuid primary key references public.rentals(id) on delete cascade,
  tenant_id            uuid not null references public.tenants(id) on delete cascade,
  -- draft: booked, first payment not in yet · active: running · ended: the rental
  -- is over or cancelled · void: the price was changed before paying, so the
  -- rental is billed all at once.
  status               text not null default 'draft' check (status in ('draft', 'active', 'ended', 'void')),
  split_every_days     integer check (split_every_days between 1 and 365),
  total_days           integer not null,
  rental_total         numeric(12,2) not null default 0,
  tax_total            numeric(12,2) not null default 0,
  daily_rate           numeric(12,2) not null default 0,
  first_payment_total  numeric(12,2) not null default 0,
  -- How the first payment was asked for: card, person (paid in person) or link.
  pay_way              text check (pay_way in ('card', 'person', 'link')),
  -- A booking waiting on a payment link stops holding its car at this time.
  hold_expires_at      timestamptz,
  hold_released_at     timestamptz,
  -- "Keep it longer, or return it?"
  end_asked_week_at    timestamptz,
  end_asked_day_at     timestamptz,
  end_answer           text check (end_answer in ('keep', 'return')),
  end_answered_at      timestamptz,
  end_company_told_at  timestamptz,
  -- Late return.
  late_notified_at     timestamptz,
  late_days_charged    integer not null default 0,
  activated_at         timestamptz,
  ended_at             timestamptz,
  created_by           uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists rental_payment_plans_tenant_idx on public.rental_payment_plans (tenant_id, status);
create index if not exists rental_payment_plans_hold_idx on public.rental_payment_plans (hold_expires_at) where hold_expires_at is not null;

-- The payments of a rental, in order. Part 1 is the one taken at booking.
create table if not exists public.rental_split_payments (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references public.tenants(id) on delete cascade,
  rental_id         uuid not null references public.rentals(id) on delete cascade,
  seq               integer not null check (seq >= 1),
  -- rental: a part of the rental itself · extension: days added by staying longer.
  kind              text not null default 'rental' check (kind in ('rental', 'extension')),
  period_start      date not null,
  period_end        date not null,
  days              integer not null check (days >= 0),
  charge_on         date not null,
  label             text,
  rental_amount     numeric(12,2) not null default 0,
  tax_amount        numeric(12,2) not null default 0,
  total_amount      numeric(12,2) not null default 0,
  -- scheduled: still to come · billed: on the rental's bill · cancelled: never taken.
  status            text not null default 'scheduled' check (status in ('scheduled', 'billed', 'cancelled')),
  billed_at         timestamptz,
  cancelled_at      timestamptz,
  rental_charge_id  uuid,
  tax_charge_id     uuid,
  -- The card on file: how many times it was tried, and what the bank said.
  attempts          integer not null default 0,
  last_attempt_at   timestamptz,
  last_error        text,
  last_error_code   text,
  -- No card on file: when the customer was sent a link to pay.
  link_sent_at      timestamptz,
  stopped_at        timestamptz,
  extension_request_id uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (rental_id, seq)
);
create index if not exists rental_split_payments_due_idx on public.rental_split_payments (charge_on) where status = 'scheduled';
create index if not exists rental_split_payments_rental_charge_idx on public.rental_split_payments (rental_charge_id) where rental_charge_id is not null;
create index if not exists rental_split_payments_tenant_idx on public.rental_split_payments (tenant_id, status);

-- A customer (or staff for them) asking to keep the car longer.
create table if not exists public.rental_extension_requests (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references public.tenants(id) on delete cascade,
  rental_id          uuid not null references public.rentals(id) on delete cascade,
  current_end_date   date not null,
  requested_end_date date not null,
  status             text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'withdrawn')),
  asked_by           text not null default 'customer' check (asked_by in ('customer', 'staff')),
  rental_amount      numeric(12,2),
  tax_amount         numeric(12,2),
  decided_by         uuid,
  decided_at         timestamptz,
  note               text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists rental_extension_requests_rental_idx on public.rental_extension_requests (rental_id, status);
create index if not exists rental_extension_requests_open_idx on public.rental_extension_requests (tenant_id) where status = 'pending';

-- ───────────────────────────────── who reads ───────────────────────────────

alter table public.tenant_payment_settings enable row level security;
alter table public.rental_payment_plans enable row level security;
alter table public.rental_split_payments enable row level security;
alter table public.rental_extension_requests enable row level security;

-- The two settings are on the booking site for everybody to see: they decide the price shown.
drop policy if exists tenant_payment_settings_read on public.tenant_payment_settings;
create policy tenant_payment_settings_read on public.tenant_payment_settings for select using (true);
drop policy if exists tenant_payment_settings_staff_write on public.tenant_payment_settings;
create policy tenant_payment_settings_staff_write on public.tenant_payment_settings for all to authenticated
  using (public.v2_is_staff_of(tenant_id)) with check (public.v2_is_staff_of(tenant_id));

-- Plans, payments and requests are READ by the company's staff and by the
-- customer whose rental it is. They are WRITTEN only by the functions below
-- (and the service role), never straight from a browser.
drop policy if exists rental_payment_plans_read on public.rental_payment_plans;
create policy rental_payment_plans_read on public.rental_payment_plans for select to authenticated
  using (public.v2_is_any_staff_of(tenant_id) or public.v2_is_renter_of(rental_id));
drop policy if exists rental_split_payments_read on public.rental_split_payments;
create policy rental_split_payments_read on public.rental_split_payments for select to authenticated
  using (public.v2_is_any_staff_of(tenant_id) or public.v2_is_renter_of(rental_id));
drop policy if exists rental_extension_requests_read on public.rental_extension_requests;
create policy rental_extension_requests_read on public.rental_extension_requests for select to authenticated
  using (public.v2_is_any_staff_of(tenant_id) or public.v2_is_renter_of(rental_id));

grant select on public.tenant_payment_settings to anon, authenticated;
grant insert, update on public.tenant_payment_settings to authenticated;
grant select on public.rental_payment_plans, public.rental_split_payments, public.rental_extension_requests to authenticated;
grant all on public.tenant_payment_settings, public.rental_payment_plans, public.rental_split_payments, public.rental_extension_requests to service_role;

-- Each payment with what is still owed on it. `state` is worked out from the
-- bill itself, so it can never say "paid" while money is owed.
create or replace view public.rental_split_payments_view
with (security_invoker = true) as
select s.*,
       coalesce(c.remaining, 0)::numeric(12,2) as remaining_amount,
       case
         when s.status = 'cancelled' then 'cancelled'
         when s.status <> 'billed' then 'scheduled'
         when coalesce(c.remaining, 0) <= 0 then 'paid'
         when s.attempts > 0 and s.last_error is not null then 'failed'
         else 'due'
       end as state
  from public.rental_split_payments s
  left join lateral (
    select sum(l.remaining_amount) as remaining
      from public.ledger_entries l
     where l.id in (s.rental_charge_id, s.tax_charge_id)
  ) c on true;
grant select on public.rental_split_payments_view to authenticated, service_role;

-- ─────────────────────────────── small helpers ─────────────────────────────

create or replace function public.v2_period_label(p_kind text, p_seq integer, p_start date, p_end date)
returns text language sql immutable as $$
  select case when p_kind = 'extension' then 'Extra days' else 'Payment ' || p_seq end
         || ' · ' || to_char(p_start, 'Mon FMDD') || ' to ' || to_char(p_end, 'Mon FMDD');
$$;

/** Is the first part's charge still the one we wrote? Gone means the rental was re-priced before paying. */
create or replace function public.v2_plan_intact(p_rental_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from rental_split_payments s
      join ledger_entries l on l.id = s.rental_charge_id
     where s.rental_id = p_rental_id and s.seq = 1 and l.type = 'Charge'
  ) or exists (
    -- A rental with no rental price (free days) has no rental charge to look for.
    select 1 from rental_split_payments s
     where s.rental_id = p_rental_id and s.seq = 1 and s.rental_charge_id is null and s.rental_amount = 0
  );
$$;

/** The rental was re-priced before the first payment: it is billed all at once from here on. */
create or replace function public.v2_void_plan(p_rental_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  update rental_split_payments set status = 'cancelled', cancelled_at = now(), updated_at = now()
   where rental_id = p_rental_id and status = 'scheduled';
  update rental_payment_plans set status = 'void', split_every_days = null, hold_expires_at = null, updated_at = now()
   where rental_id = p_rental_id and status in ('draft', 'active');
end $$;

-- ─────────────────────────── billing a new booking ─────────────────────────

/**
 * Write a new v2 booking's bill and its plan, in one go.
 *
 * p_plan = { every_days, pay_way, daily_rate, first_total,
 *            periods: [{ seq, start, end, days, charge_on, rental, tax }, ...] }
 *
 * The parts must add up to the invoice's own rental price and tax, to the cent.
 * Part 1 goes on the bill now, with every one-off cost; the rest wait.
 */
create or replace function public.v2_bill_rental(p_rental_id uuid, p_plan jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_rental   rentals%rowtype;
  v_inv      record;
  v_n        integer;
  v_every    integer;
  v_p        jsonb;
  v_ids      uuid[];
  v_dep      boolean := false;
  v_amount   numeric;
  v_rental_charge uuid;
  v_tax_charge    uuid;
  v_sum_rental numeric := 0;
  v_sum_tax    numeric := 0;
  v_expect_seq integer := 1;
  v_expect_start date;
  v_first_total numeric;
begin
  select * into v_rental from rentals where id = p_rental_id for update;
  if not found or not (v2_is_service() or v2_is_staff_of(v_rental.tenant_id)) then
    return jsonb_build_object('ok', false, 'reason', 'This rental does not exist.');
  end if;
  if lower(coalesce(v_rental.status, '')) <> 'pending' or lower(coalesce(v_rental.payment_status, 'pending')) <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'This rental is already under way.');
  end if;
  if exists (select 1 from rental_payment_plans where rental_id = p_rental_id) then
    return jsonb_build_object('ok', false, 'reason', 'This rental already has its bill.');
  end if;
  if exists (select 1 from payments p where p.rental_id = p_rental_id and p.status in ('Completed', 'Applied', 'Partial', 'Credit')) then
    return jsonb_build_object('ok', false, 'reason', 'Money has already been taken for this rental.');
  end if;

  select rental_fee, tax_amount, service_fee, insurance_premium, delivery_fee, extras_total, security_deposit
    into v_inv from invoices where rental_id = p_rental_id order by created_at desc limit 1;
  if not found or v_inv.rental_fee is null then
    return jsonb_build_object('ok', false, 'reason', 'This rental has no invoice yet.');
  end if;

  v_n := coalesce(jsonb_array_length(p_plan->'periods'), 0);
  v_every := nullif(p_plan->>'every_days', '')::integer;
  if v_n < 1 or (v_n > 1 and v_every is null) then
    return jsonb_build_object('ok', false, 'reason', 'The payment plan could not be read.');
  end if;

  -- The parts: in order, back to back from pickup to return, adding up to the invoice.
  v_expect_start := v_rental.start_date;
  for v_p in select * from jsonb_array_elements(p_plan->'periods') loop
    -- A same-day rental is one part that starts and ends on the same day.
    if (v_p->>'seq')::integer <> v_expect_seq or (v_p->>'start')::date <> v_expect_start
       or (v_p->>'end')::date < (v_p->>'start')::date
       or ((v_p->>'end')::date = (v_p->>'start')::date and v_n > 1)
       or (v_p->>'rental')::numeric < 0 or (v_p->>'tax')::numeric < 0 then
      return jsonb_build_object('ok', false, 'reason', 'The payment plan does not match the rental.');
    end if;
    v_sum_rental := v_sum_rental + (v_p->>'rental')::numeric;
    v_sum_tax := v_sum_tax + (v_p->>'tax')::numeric;
    v_expect_seq := v_expect_seq + 1;
    v_expect_start := (v_p->>'end')::date;
  end loop;
  if v_expect_start <> v_rental.end_date
     or abs(v_sum_rental - coalesce(v_inv.rental_fee, 0)) > 0.005
     or abs(v_sum_tax - coalesce(v_inv.tax_amount, 0)) > 0.005 then
    return jsonb_build_object('ok', false, 'reason', 'The payment plan does not match the rental.');
  end if;

  -- A rental of a month or more is given one "Rental" charge a month by an old
  -- v1 rule the moment it is saved. A v2 rental is billed from its invoice
  -- instead, so those are taken off first. Nothing has been paid yet.
  select array_agg(id) into v_ids from ledger_entries
   where rental_id = p_rental_id and type = 'Charge'
     and not exists (select 1 from payment_applications pa where pa.charge_entry_id = ledger_entries.id);
  if v_ids is not null then
    delete from reminder_events where charge_id = any (v_ids);
    delete from financial_events where source_table = 'ledger_entries' and source_id = any (v_ids);
    delete from ledger_entries where id = any (v_ids);
  end if;

  select coalesce(security_deposit_enabled, true) and coalesce(deposit_charge_enabled, false) into v_dep
    from tenants where id = v_rental.tenant_id;

  -- Part 1 of the rental, and its tax.
  v_p := p_plan->'periods'->0;
  v_amount := (v_p->>'rental')::numeric;
  if v_amount > 0 then
    insert into ledger_entries(customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id)
    values (v_rental.customer_id, v_rental.id, v_rental.vehicle_id, v_rental.start_date, 'Charge', 'Rental', v_amount, v_rental.start_date, v_amount, v_rental.tenant_id)
    returning id into v_rental_charge;
  end if;
  v_amount := (v_p->>'tax')::numeric;
  if v_amount > 0 then
    insert into ledger_entries(customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id)
    values (v_rental.customer_id, v_rental.id, v_rental.vehicle_id, v_rental.start_date, 'Charge', 'Tax', v_amount, v_rental.start_date, v_amount, v_rental.tenant_id)
    returning id into v_tax_charge;
  end if;

  -- Everything taken once, with the first payment.
  insert into ledger_entries(customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id)
  select v_rental.customer_id, v_rental.id, v_rental.vehicle_id, v_rental.start_date, 'Charge', x.category, x.amount, v_rental.start_date, x.amount, v_rental.tenant_id
    from (values
      ('Service Fee',      coalesce(v_inv.service_fee, 0)),
      ('Insurance',        coalesce(v_inv.insurance_premium, 0)),
      ('Delivery Fee',     coalesce(v_inv.delivery_fee, 0)),
      ('Collection Fee',   coalesce(v_rental.collection_fee, 0)),
      ('Extras',           coalesce(v_inv.extras_total, 0)),
      ('Security Deposit', case when coalesce(v_dep, false) then coalesce(v_inv.security_deposit, 0) else 0 end)
    ) as x(category, amount)
   where x.amount > 0;

  select coalesce(sum(amount), 0) into v_first_total from ledger_entries where rental_id = p_rental_id and type = 'Charge';

  insert into rental_payment_plans (rental_id, tenant_id, status, split_every_days, total_days, rental_total, tax_total,
                                    daily_rate, first_payment_total, pay_way, hold_expires_at, created_by)
  values (p_rental_id, v_rental.tenant_id, 'draft', case when v_n > 1 then v_every end,
          greatest(v_rental.end_date - v_rental.start_date, 1), v_sum_rental, v_sum_tax,
          coalesce(nullif(p_plan->>'daily_rate', '')::numeric, round(v_sum_rental / greatest(v_rental.end_date - v_rental.start_date, 1), 2)),
          coalesce(nullif(p_plan->>'first_total', '')::numeric, v_first_total),
          nullif(p_plan->>'pay_way', ''),
          -- A booking waiting on a payment link holds its car for 24 hours (or until pickup, see the daily job).
          case when p_plan->>'pay_way' = 'link' then now() + interval '24 hours' end,
          (select u.id from app_users u where u.auth_user_id = auth.uid() limit 1));

  insert into rental_split_payments (tenant_id, rental_id, seq, kind, period_start, period_end, days, charge_on, label,
                                     rental_amount, tax_amount, total_amount, status, billed_at, rental_charge_id, tax_charge_id)
  select v_rental.tenant_id, p_rental_id, (p->>'seq')::integer, 'rental', (p->>'start')::date, (p->>'end')::date,
         ((p->>'end')::date - (p->>'start')::date),
         coalesce(nullif(p->>'charge_on', '')::date, (p->>'start')::date - 1),
         v2_period_label('rental', (p->>'seq')::integer, (p->>'start')::date, (p->>'end')::date),
         (p->>'rental')::numeric, (p->>'tax')::numeric, (p->>'rental')::numeric + (p->>'tax')::numeric,
         case when (p->>'seq')::integer = 1 then 'billed' else 'scheduled' end,
         case when (p->>'seq')::integer = 1 then now() end,
         case when (p->>'seq')::integer = 1 then v_rental_charge end,
         case when (p->>'seq')::integer = 1 then v_tax_charge end
    from jsonb_array_elements(p_plan->'periods') p;

  return jsonb_build_object('ok', true, 'first_total', v_first_total, 'parts', v_n);
end $$;

-- ─────────────────────── billing one later payment ─────────────────────────

/** Puts one waiting payment on the rental's bill. Inner step: the callers below check who is asking. */
create or replace function public.v2_bill_split_row(p_split_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_row    rental_split_payments%rowtype;
  v_rental rentals%rowtype;
  v_due    date;
  v_rental_cat text;
  v_tax_cat    text;
  v_rental_charge uuid;
  v_tax_charge    uuid;
begin
  select * into v_row from rental_split_payments where id = p_split_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'That payment was not found.'); end if;
  if v_row.status = 'billed' then
    return jsonb_build_object('ok', true, 'already', true, 'total', v_row.total_amount, 'rental_id', v_row.rental_id);
  end if;
  if v_row.status <> 'scheduled' then return jsonb_build_object('ok', false, 'reason', 'That payment was cancelled.'); end if;

  select * into v_rental from rentals where id = v_row.rental_id;
  if lower(coalesce(v_rental.status, '')) not in ('pending', 'active') then
    return jsonb_build_object('ok', false, 'reason', 'This rental is over, so nothing more is taken for it.');
  end if;
  if not exists (select 1 from rental_payment_plans where rental_id = v_row.rental_id and status = 'active') then
    return jsonb_build_object('ok', false, 'reason', 'The first payment has not been made yet.');
  end if;
  if not v2_plan_intact(v_row.rental_id) then
    perform v2_void_plan(v_row.rental_id);
    return jsonb_build_object('ok', false, 'reason', 'This rental was re-priced, so it is billed all at once.');
  end if;
  if exists (select 1 from rental_split_payments s where s.rental_id = v_row.rental_id and s.seq < v_row.seq and s.status = 'scheduled') then
    return jsonb_build_object('ok', false, 'reason', 'An earlier payment has to be taken first.');
  end if;

  -- Paid early: it is due today. Otherwise on its own day.
  v_due := least(v_row.charge_on, current_date);
  v_rental_cat := case when v_row.kind = 'extension' then 'Extension Rental' else 'Rental' end;
  v_tax_cat    := case when v_row.kind = 'extension' then 'Extension Tax' else 'Tax' end;

  if v_row.rental_amount > 0 then
    insert into ledger_entries(customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id, reference)
    values (v_rental.customer_id, v_rental.id, v_rental.vehicle_id, current_date, 'Charge', v_rental_cat, v_row.rental_amount, v_due, v_row.rental_amount, v_rental.tenant_id, v_row.label)
    returning id into v_rental_charge;
  end if;
  if v_row.tax_amount > 0 then
    insert into ledger_entries(customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id, reference)
    values (v_rental.customer_id, v_rental.id, v_rental.vehicle_id, current_date, 'Charge', v_tax_cat, v_row.tax_amount, v_due, v_row.tax_amount, v_rental.tenant_id, v_row.label)
    returning id into v_tax_charge;
  end if;

  update rental_split_payments
     set status = 'billed', billed_at = now(), rental_charge_id = v_rental_charge, tax_charge_id = v_tax_charge, updated_at = now()
   where id = p_split_id;

  return jsonb_build_object('ok', true, 'total', v_row.total_amount, 'rental_id', v_row.rental_id);
end $$;
revoke all on function public.v2_bill_split_row(uuid) from public, anon, authenticated;
grant execute on function public.v2_bill_split_row(uuid) to service_role;

/**
 * Bill a waiting payment now: staff taking it, the customer paying early, or
 * the daily job. After this it is simply owed on the rental, and is paid the
 * way anything owed is paid.
 */
create or replace function public.v2_bill_split_payment(p_split_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_tenant uuid;
  v_rental uuid;
begin
  select tenant_id, rental_id into v_tenant, v_rental from rental_split_payments where id = p_split_id;
  if not found or not (v2_is_service() or v2_is_staff_of(v_tenant) or v2_is_renter_of(v_rental)) then
    return jsonb_build_object('ok', false, 'reason', 'That payment was not found.');
  end if;
  return v2_bill_split_row(p_split_id);
end $$;

-- ───────────────────────────── staying longer ──────────────────────────────

/** A v2 rental made before this feature gets its plan the first time one is needed. */
create or replace function public.v2_ensure_plan(p_rental_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  v_rental rentals%rowtype;
  v_inv    record;
  v_days   integer;
  v_fee    numeric;
begin
  if exists (select 1 from rental_payment_plans where rental_id = p_rental_id) then return null; end if;
  select * into v_rental from rentals where id = p_rental_id;
  if not found then return 'This rental does not exist.'; end if;
  -- Rentals that renew by themselves, or were extended the v1 way, stay with v1.
  if coalesce(v_rental.auto_extend_enabled, false) then
    return 'This rental renews by itself in v1. Manage it there.';
  end if;
  if exists (select 1 from rental_extensions e where e.rental_id = p_rental_id) then
    return 'This rental was extended in v1. Manage it there.';
  end if;
  if v_rental.end_date is null then return 'This rental has no end date.'; end if;
  select rental_fee, tax_amount into v_inv from invoices where rental_id = p_rental_id order by created_at desc limit 1;
  v_days := greatest(v_rental.end_date - v_rental.start_date, 1);
  v_fee := coalesce(v_inv.rental_fee, v_rental.monthly_amount, 0);
  insert into rental_payment_plans (rental_id, tenant_id, status, split_every_days, total_days, rental_total, tax_total, daily_rate,
                                    first_payment_total, activated_at)
  values (p_rental_id, v_rental.tenant_id, 'active', null, v_days, v_fee, coalesce(v_inv.tax_amount, 0), round(v_fee / v_days, 2), 0, now())
  on conflict (rental_id) do nothing;
  return null;
end $$;
revoke all on function public.v2_ensure_plan(uuid) from public, anon, authenticated;
grant execute on function public.v2_ensure_plan(uuid) to service_role;

/** The customer (or staff for them) asks to keep the car until a later day. Moves nothing yet. */
create or replace function public.v2_request_extension(p_rental_id uuid, p_new_end date)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_rental rentals%rowtype;
  v_staff  boolean;
  v_id     uuid;
begin
  select * into v_rental from rentals where id = p_rental_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'This rental was not found.'); end if;
  v_staff := v2_is_service() or v2_is_staff_of(v_rental.tenant_id);
  if not (v_staff or v2_is_renter_of(p_rental_id)) then
    return jsonb_build_object('ok', false, 'reason', 'This rental was not found.');
  end if;
  if lower(coalesce(v_rental.status, '')) not in ('pending', 'active') then
    return jsonb_build_object('ok', false, 'reason', 'This rental is over.');
  end if;
  if p_new_end is null or v_rental.end_date is null or p_new_end <= v_rental.end_date then
    return jsonb_build_object('ok', false, 'reason', 'Pick a day after the return day you have now.');
  end if;

  update rental_extension_requests set status = 'withdrawn', updated_at = now()
   where rental_id = p_rental_id and status = 'pending';
  insert into rental_extension_requests (tenant_id, rental_id, current_end_date, requested_end_date, asked_by)
  values (v_rental.tenant_id, p_rental_id, v_rental.end_date, p_new_end, case when v_staff then 'staff' else 'customer' end)
  returning id into v_id;
  update rental_payment_plans set end_answer = 'keep', end_answered_at = now(), updated_at = now() where rental_id = p_rental_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

/** "I'll return it", or taking back a request to stay longer. */
create or replace function public.v2_answer_end(p_rental_id uuid, p_answer text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_tenant uuid;
begin
  select tenant_id into v_tenant from rentals where id = p_rental_id;
  if not found or not (v2_is_service() or v2_is_staff_of(v_tenant) or v2_is_renter_of(p_rental_id)) then
    return jsonb_build_object('ok', false, 'reason', 'This rental was not found.');
  end if;
  if p_answer not in ('return', 'withdraw') then
    return jsonb_build_object('ok', false, 'reason', 'That answer could not be read.');
  end if;
  update rental_extension_requests set status = 'withdrawn', updated_at = now()
   where rental_id = p_rental_id and status = 'pending';
  update rental_payment_plans
     set end_answer = case when p_answer = 'return' then 'return' else null end,
         end_answered_at = case when p_answer = 'return' then now() else null end, updated_at = now()
   where rental_id = p_rental_id;
  return jsonb_build_object('ok', true);
end $$;

/**
 * Staff move the return day later and add the payments for the new days.
 *
 * p_periods = [{ seq, start, end, charge_on, rental, tax }, ...] — the new days
 * only, back to back from the return day the rental has now to p_new_end.
 * A payment whose day has already come is put on the bill at once.
 */
create or replace function public.v2_extend_rental(p_rental_id uuid, p_new_end date, p_periods jsonb, p_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_rental  rentals%rowtype;
  v_old_end date;
  v_p       jsonb;
  v_expect  date;
  v_seq     integer;
  v_blocker text;
  v_row     record;
  v_billed  numeric := 0;
  v_answer  jsonb;
begin
  select * into v_rental from rentals where id = p_rental_id for update;
  if not found or not (v2_is_service() or v2_is_staff_of(v_rental.tenant_id)) then
    return jsonb_build_object('ok', false, 'reason', 'This rental does not exist.');
  end if;
  if lower(coalesce(v_rental.status, '')) not in ('pending', 'active') then
    return jsonb_build_object('ok', false, 'reason', 'This rental is over, so it cannot be made longer.');
  end if;
  v_old_end := v_rental.end_date;
  if p_new_end is null or v_old_end is null or p_new_end <= v_old_end then
    return jsonb_build_object('ok', false, 'reason', 'The new return day has to be after the one it has now.');
  end if;
  v_blocker := v2_ensure_plan(p_rental_id);
  if v_blocker is not null then return jsonb_build_object('ok', false, 'reason', v_blocker); end if;
  if exists (select 1 from rental_payment_plans where rental_id = p_rental_id and status = 'draft') then
    return jsonb_build_object('ok', false, 'reason', 'The first payment has not been made yet.');
  end if;

  select coalesce(max(seq), 0) into v_seq from rental_split_payments where rental_id = p_rental_id;
  v_expect := v_old_end;
  if coalesce(jsonb_array_length(p_periods), 0) < 1 then
    return jsonb_build_object('ok', false, 'reason', 'The payments for the new days could not be read.');
  end if;
  for v_p in select * from jsonb_array_elements(p_periods) loop
    v_seq := v_seq + 1;
    if (v_p->>'start')::date <> v_expect or (v_p->>'end')::date <= (v_p->>'start')::date
       or (v_p->>'rental')::numeric < 0 or (v_p->>'tax')::numeric < 0 then
      return jsonb_build_object('ok', false, 'reason', 'The payments for the new days do not match the dates.');
    end if;
    v_expect := (v_p->>'end')::date;
  end loop;
  if v_expect <> p_new_end then
    return jsonb_build_object('ok', false, 'reason', 'The payments for the new days do not match the dates.');
  end if;

  -- The car has to be free for the new days: the rental's own overlap rule decides.
  begin
    update rentals
       set end_date = p_new_end, original_end_date = coalesce(original_end_date, v_old_end), updated_at = now()
     where id = p_rental_id;
  exception when others then
    if sqlerrm ilike '%overlap%' or sqlerrm ilike '%already booked%' or sqlerrm ilike '%conflict%' then
      return jsonb_build_object('ok', false, 'reason', 'The car is already booked for some of those days.');
    end if;
    raise;
  end;

  select coalesce(max(seq), 0) into v_seq from rental_split_payments where rental_id = p_rental_id;
  insert into rental_split_payments (tenant_id, rental_id, seq, kind, period_start, period_end, days, charge_on, label,
                                     rental_amount, tax_amount, total_amount, status, extension_request_id)
  select v_rental.tenant_id, p_rental_id, v_seq + row_number() over (order by (p->>'start')::date), 'extension',
         (p->>'start')::date, (p->>'end')::date, ((p->>'end')::date - (p->>'start')::date),
         greatest(coalesce(nullif(p->>'charge_on', '')::date, (p->>'start')::date - 1), current_date),
         v2_period_label('extension', 0, (p->>'start')::date, (p->>'end')::date),
         (p->>'rental')::numeric, (p->>'tax')::numeric, (p->>'rental')::numeric + (p->>'tax')::numeric,
         'scheduled', p_request_id
    from jsonb_array_elements(p_periods) p;

  update rental_payment_plans
     set total_days = total_days + (p_new_end - v_old_end),
         end_asked_week_at = null, end_asked_day_at = null, end_answer = null, end_answered_at = null, end_company_told_at = null,
         late_notified_at = null, updated_at = now()
   where rental_id = p_rental_id;

  if p_request_id is not null then
    update rental_extension_requests
       set status = 'approved', decided_at = now(), updated_at = now(),
           decided_by = (select u.id from app_users u where u.auth_user_id = auth.uid() limit 1),
           rental_amount = (select sum((p->>'rental')::numeric) from jsonb_array_elements(p_periods) p),
           tax_amount = (select sum((p->>'tax')::numeric) from jsonb_array_elements(p_periods) p)
     where id = p_request_id and rental_id = p_rental_id;
  end if;
  update rental_extension_requests set status = 'withdrawn', updated_at = now()
   where rental_id = p_rental_id and status = 'pending';

  -- A payment whose day has come already (agreed late, or a rental paid at once) is owed now.
  for v_row in select id from rental_split_payments
                where rental_id = p_rental_id and status = 'scheduled' and charge_on <= current_date order by seq loop
    v_answer := v2_bill_split_row(v_row.id);
    if coalesce((v_answer->>'ok')::boolean, false) then v_billed := v_billed + coalesce((v_answer->>'total')::numeric, 0); end if;
  end loop;

  return jsonb_build_object('ok', true, 'end_date', p_new_end, 'billed_now', v_billed);
end $$;

/** Staff say no to a request to stay longer. */
create or replace function public.v2_decline_extension(p_request_id uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_tenant uuid;
begin
  select tenant_id into v_tenant from rental_extension_requests where id = p_request_id;
  if not found or not (v2_is_service() or v2_is_staff_of(v_tenant)) then
    return jsonb_build_object('ok', false, 'reason', 'That request was not found.');
  end if;
  update rental_extension_requests
     set status = 'declined', decided_at = now(), updated_at = now(), note = left(nullif(btrim(coalesce(p_note, '')), ''), 300),
         decided_by = (select u.id from app_users u where u.auth_user_id = auth.uid() limit 1)
   where id = p_request_id and status = 'pending';
  if not found then return jsonb_build_object('ok', false, 'reason', 'That request was already answered.'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ──────────────────────────────── late days ────────────────────────────────

/**
 * Staff add the late days to the bill: each one at the rental's own daily
 * price, with tax at the rate the rental was taxed at. Only the days not
 * already added are added, so pressing twice never bills a day twice.
 */
create or replace function public.v2_charge_late_days(p_rental_id uuid, p_days integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_rental  rentals%rowtype;
  v_plan    rental_payment_plans%rowtype;
  v_blocker text;
  v_new     integer;
  v_amount  numeric;
  v_tax     numeric := 0;
  v_ref     text;
  v_from    date;
begin
  select * into v_rental from rentals where id = p_rental_id for update;
  if not found or not (v2_is_service() or v2_is_staff_of(v_rental.tenant_id)) then
    return jsonb_build_object('ok', false, 'reason', 'This rental does not exist.');
  end if;
  if lower(coalesce(v_rental.status, '')) <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'Late days can only be added while the car is out.');
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    return jsonb_build_object('ok', false, 'reason', 'The number of late days could not be read.');
  end if;
  v_blocker := v2_ensure_plan(p_rental_id);
  if v_blocker is not null then return jsonb_build_object('ok', false, 'reason', v_blocker); end if;
  select * into v_plan from rental_payment_plans where rental_id = p_rental_id for update;

  v_new := p_days - v_plan.late_days_charged;
  if v_new <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'Those late days are already on the bill.');
  end if;
  if v_plan.daily_rate <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'This rental has no daily price to charge late days at. Add a charge instead.');
  end if;

  v_amount := round(v_plan.daily_rate * v_new, 2);
  if v_plan.rental_total > 0 and v_plan.tax_total > 0 then
    v_tax := round(v_amount * v_plan.tax_total / v_plan.rental_total, 2);
  end if;
  v_from := v_rental.end_date + v_plan.late_days_charged;
  v_ref := 'Late return · ' || v_new || case when v_new = 1 then ' day' else ' days' end
           || ' from ' || to_char(v_from, 'Mon FMDD');

  insert into ledger_entries(customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id, reference)
  values (v_rental.customer_id, v_rental.id, v_rental.vehicle_id, current_date, 'Charge', 'Extension Rental', v_amount, current_date, v_amount, v_rental.tenant_id, v_ref);
  if v_tax > 0 then
    insert into ledger_entries(customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id, reference)
    values (v_rental.customer_id, v_rental.id, v_rental.vehicle_id, current_date, 'Charge', 'Extension Tax', v_tax, current_date, v_tax, v_rental.tenant_id, v_ref);
  end if;
  update rental_payment_plans set late_days_charged = p_days, updated_at = now() where rental_id = p_rental_id;

  return jsonb_build_object('ok', true, 'days', v_new, 'amount', v_amount, 'tax', v_tax, 'total', v_amount + v_tax);
end $$;

-- ───────────────────────────────── triggers ────────────────────────────────

/**
 * Follows the rental. The first payment is in: the plan starts running. The
 * rental ends or is cancelled: every payment still to come is cancelled (money
 * already paid is never given back by itself). A rental with no plan: nothing.
 */
create or replace function public.v2_plan_follow_rental()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if new.payment_status = 'fulfilled' and old.payment_status is distinct from 'fulfilled' then
      if exists (select 1 from rental_payment_plans where rental_id = new.id and status = 'draft') then
        if v2_plan_intact(new.id) then
          update rental_payment_plans
             set status = 'active', activated_at = now(), hold_expires_at = null, updated_at = now()
           where rental_id = new.id and status = 'draft';
        else
          perform v2_void_plan(new.id);
        end if;
      end if;
    end if;
    if new.status in ('Closed', 'Cancelled', 'Rejected', 'Completed') and old.status is distinct from new.status then
      update rental_split_payments set status = 'cancelled', cancelled_at = now(), updated_at = now()
       where rental_id = new.id and status = 'scheduled';
      update rental_payment_plans set status = 'ended', ended_at = now(), hold_expires_at = null, updated_at = now()
       where rental_id = new.id and status in ('draft', 'active');
      update rental_extension_requests set status = 'withdrawn', updated_at = now()
       where rental_id = new.id and status = 'pending';
    end if;
  exception when others then
    -- Never fail the rental's own change because of its plan.
    raise warning 'v2_plan_follow_rental: %', sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists trg_v2_plan_follow_rental on public.rentals;
create trigger trg_v2_plan_follow_rental
  after update of status, payment_status on public.rentals
  for each row
  when (old.status is distinct from new.status or old.payment_status is distinct from new.payment_status)
  execute function public.v2_plan_follow_rental();

/** The first part's charge was deleted (the rental was re-priced before paying): the plan no longer holds. */
create or replace function public.v2_plan_follow_ledger_delete()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_rental uuid;
begin
  begin
    if old.type = 'Charge' and old.rental_id is not null then
      select s.rental_id into v_rental from rental_split_payments s
       where s.rental_charge_id = old.id and s.seq = 1 limit 1;
      if v_rental is not null then perform v2_void_plan(v_rental); end if;
    end if;
  exception when others then
    raise warning 'v2_plan_follow_ledger_delete: %', sqlerrm;
  end;
  return old;
end $$;

drop trigger if exists trg_v2_plan_follow_ledger_delete on public.ledger_entries;
create trigger trg_v2_plan_follow_ledger_delete
  after delete on public.ledger_entries
  for each row execute function public.v2_plan_follow_ledger_delete();

-- ─────────────────────────────── who may call ──────────────────────────────

revoke all on function public.v2_bill_rental(uuid, jsonb) from public, anon;
revoke all on function public.v2_bill_split_payment(uuid) from public, anon;
revoke all on function public.v2_request_extension(uuid, date) from public, anon;
revoke all on function public.v2_answer_end(uuid, text) from public, anon;
revoke all on function public.v2_extend_rental(uuid, date, jsonb, uuid) from public, anon;
revoke all on function public.v2_decline_extension(uuid, text) from public, anon;
revoke all on function public.v2_charge_late_days(uuid, integer) from public, anon;
revoke all on function public.v2_void_plan(uuid) from public, anon, authenticated;
grant execute on function public.v2_bill_rental(uuid, jsonb) to authenticated, service_role;
grant execute on function public.v2_bill_split_payment(uuid) to authenticated, service_role;
grant execute on function public.v2_request_extension(uuid, date) to authenticated, service_role;
grant execute on function public.v2_answer_end(uuid, text) to authenticated, service_role;
grant execute on function public.v2_extend_rental(uuid, date, jsonb, uuid) to authenticated, service_role;
grant execute on function public.v2_decline_extension(uuid, text) to authenticated, service_role;
grant execute on function public.v2_charge_late_days(uuid, integer) to authenticated, service_role;
grant execute on function public.v2_void_plan(uuid) to service_role;
grant execute on function public.v2_is_service() to anon, authenticated, service_role;
grant execute on function public.v2_is_staff_of(uuid) to anon, authenticated, service_role;
grant execute on function public.v2_is_any_staff_of(uuid) to anon, authenticated, service_role;
grant execute on function public.v2_is_renter_of(uuid) to anon, authenticated, service_role;
grant execute on function public.v2_plan_intact(uuid) to authenticated, service_role;

-- ─────────────────────────────── the hourly job ─────────────────────────────

-- Every hour: take the payments whose day has come, try a refused card once
-- more, let go of bookings whose payment link was not paid, ask "keep it or
-- return it?", and say when a car is late. See supabase/functions/split-payments-run.
-- The address is read from the card-reminder-run job, which already calls this
-- database's own project, so the same file is right on staging and production.
do $cron$
declare
  v_url text;
begin
  -- The project's own address, read from an hourly job that already calls it.
  select substring(command from $re$(https://[a-z0-9]+\.supabase\.co)/functions/v1/$re$)
    into v_url from cron.job where jobname = 'card-reminder-run' limit 1;
  if v_url is null or v_url !~ '^https://[a-z0-9]+\.supabase\.co$' then
    raise notice 'split-payments-run was NOT scheduled: the project address could not be read from the card-reminder-run job.';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'split-payments-run';
  perform cron.schedule(
    'split-payments-run',
    '7 * * * *',
    format($job$
      SELECT net.http_post(
        url := %L,
        headers := jsonb_build_object('Content-Type', 'application/json',
                     'x-platform-secret',
                     (SELECT value FROM private.platform_config WHERE key = 'platform_notify_secret')),
        body := '{}'::jsonb);
    $job$, v_url || '/functions/v1/split-payments-run')
  );
end
$cron$;

notify pgrst, 'reload schema';
