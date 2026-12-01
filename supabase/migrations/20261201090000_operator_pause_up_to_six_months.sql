-- Subscription pausing: a pause booked by Drive247 staff may last up to 6 whole months.
--
-- The self-serve pause (Billing → Pause, edge function subscription-pause) still allows
-- only 1 or 2 months: that rule lives in _shared/subscription-pause.ts and is unchanged.
-- These table rules are the outer limit for any pause, so staff can suspend an account
-- for longer at the owner's request (first used: Open Bay Rental, 6 months, 1 Dec 2026).
-- Everything else about a pause is unchanged: Stripe collection paused until ends_at,
-- new rentals, vehicles and customers refused, the booking site "on hold", nothing
-- deleted, and the account switches back on by itself at ends_at.

alter table public.tenant_subscription_pauses drop constraint if exists tenant_subscription_pauses_months_check;
alter table public.tenant_subscription_pauses
  add constraint tenant_subscription_pauses_months_check check (months between 1 and 6);

alter table public.tenant_subscription_pauses drop constraint if exists tenant_subscription_pauses_max;
alter table public.tenant_subscription_pauses
  add constraint tenant_subscription_pauses_max check (end_date - start_date <= 186);
