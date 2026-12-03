-- Promo codes the operator chooses to show on their booking site's Promotions page.
-- APPLIED to staging (csjouxrkblpsoihyejel) 2026-12-01. Production: at the relay only.
-- Off by default, so no existing code appears on a website until someone ticks it.
alter table public.promocodes
  add column if not exists show_on_site boolean not null default false;
