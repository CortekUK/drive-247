-- Staff pauses from Super Admin → Cancel requests → Pause account can be any
-- number of whole months up to 24 (user, 23 Dec 2026). Companies still pause
-- themselves for 1–2 months only; that rule lives in subscription-pause.
alter table public.tenant_subscription_pauses drop constraint if exists tenant_subscription_pauses_months_check;
alter table public.tenant_subscription_pauses add constraint tenant_subscription_pauses_months_check check (months >= 1 and months <= 24);
alter table public.tenant_subscription_pauses drop constraint if exists tenant_subscription_pauses_max;
alter table public.tenant_subscription_pauses add constraint tenant_subscription_pauses_max check ((end_date - start_date) <= 731);
