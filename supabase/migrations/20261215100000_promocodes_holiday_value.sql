-- A separate, lower promo discount on the operator's holiday dates (tenant_holidays).
-- APPLIED to staging (csjouxrkblpsoihyejel) 2026-12-15. Production: before the portal and
-- booking site that use it.
-- NULL = the same discount every day, so every existing code keeps its price.
-- 0 = no discount on holidays. Percentage codes only.
alter table public.promocodes
  add column if not exists holiday_value numeric
  check (holiday_value is null or (holiday_value >= 0 and holiday_value <= 100));

comment on column public.promocodes.holiday_value is
  'Percent off on holiday days for percentage codes. NULL = same as value, 0 = none.';
