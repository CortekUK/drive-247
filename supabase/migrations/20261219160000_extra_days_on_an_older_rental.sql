-- feat-033: extra days on a rental made before payment plans existed.
--
-- Such a rental's booking was billed the old way, so its plan holds no row for
-- it: the first row is the first "Extra days". v2_plan_intact() looked for the
-- booking's own rental charge on row 1, did not find one, and answered "this
-- rental was re-priced". v2_bill_split_row() then voided the plan and cancelled
-- the payment, so the extra days were never charged.
--
-- A plan whose first row is extra days has no booking row to lose: it is intact.
-- Nothing else changes. To undo, run the function from 20261218120000 again.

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
  ) or exists (
    -- Made before plans existed: the first row is extra days, not the booking.
    select 1 from rental_split_payments s
     where s.rental_id = p_rental_id and s.seq = 1 and s.kind = 'extension'
  );
$$;
