-- feat-019 · New Year offer: NEWYEAR20 (Neema's brief, 1 Dec 2026).
--
-- 20% off the first 3 monthly payments for every new signup, from go-live until
-- Thu 31 Dec 2026, 11:59pm Eastern (= Fri 1 Jan 2027 04:59:59 UTC). Set up
-- exactly like BF30: a campaign code, percent, repeating 3 months, no plan
-- limit, and a scheduled campaign (feat-002) that the site and the signup read
-- through promo-code-lookup `current_offer`. signup-payment-intent-v2 applies it
-- to every new signup and mints its Stripe coupon per plan on first use
-- (ensureCodeCoupon), stretched over the 14-day trial so the 3 discounted bills
-- are the first 3 PAID bills. It stamps `promo: NEWYEAR20` on the Stripe
-- customer and subscription, as it did for BF30.
--
-- The campaign starts when this file runs (go-live), never before Black
-- Friday's end, so the two never overlap (platform_site_offers_no_overlap).
-- Its code ends at the same moment as the campaign (feat-002 spec 04.5).
--
-- Order on the relay day: the web and the edge functions first, then this
-- file, so the leave popup already says "New Year" when the banner appears.
--
-- Idempotent: running it twice (staging, then production) adds one of each.

insert into public.platform_promo_codes
  (code, kind, discount_type, discount_value, currency, duration, duration_months,
   max_redemptions, expires_at, restrict_signup_plan_keys, status, note)
select
  'NEWYEAR20', 'campaign', 'percent', 20, 'usd', 'repeating', 3,
  null, '2027-01-01T04:59:59Z', null, 'active',
  'New Year 2026: 20% off the first 3 monthly payments, new accounts only. Auto-applied on drive-247.com from go-live to Thu 31 Dec 11:59pm ET.'
where not exists (select 1 from public.platform_promo_codes where upper(code) = 'NEWYEAR20');

insert into public.platform_site_offers
  (name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, leave_offer_code, status)
select 'New Year 2026', 'NEWYEAR20',
       greatest(now(), '2026-12-01T05:00:00Z'::timestamptz), '2027-01-01T04:59:59Z',
       'New Year offer: 20% off your first 3 months. Ends 31 Dec.',
       'New Year offer: 20% off your first 3 months',
       '20% off your first 3 monthly payments after the 14-day free trial. New accounts only. Ends 31 Dec 2026, 11:59pm ET.',
       'NEWYEAR20', 'scheduled'
where exists (select 1 from public.platform_promo_codes where code = 'NEWYEAR20' and kind = 'campaign' and status = 'active')
  and not exists (select 1 from public.platform_site_offers where name = 'New Year 2026');
