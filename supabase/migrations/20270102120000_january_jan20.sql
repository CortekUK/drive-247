-- feat-048 · January offer: JAN20 (Neema's brief, 2 Jan 2027).
--
-- 20% off the first 3 monthly payments, applied when someone adds a card during
-- their 14-day trial, for sign-ups until Sun 31 Jan 2027, 11:59pm Eastern
-- (= Mon 1 Feb 2027 04:59:59 UTC). Set up exactly like NEWYEAR20 and BF30: a
-- campaign code, percent, repeating 3 months, no plan limit, and a scheduled
-- campaign (feat-002) that the site and the signup read through
-- promo-code-lookup `current_offer`.
--
-- "Applied when a card is added in the trial" is how the machinery already
-- works: signup-payment-intent-v2 saves the code on every new signup's
-- subscription (coupon stretched over the trial, so the 3 discounted bills are
-- the first 3 PAID bills), and a subscription is only ever billed once it has a
-- card. Someone who skips the card keeps the code saved until the trial ends;
-- adding a card in the trial makes it count (platform-card leaves the discount
-- as it is), and with no card the account closes and nothing is billed.
--
-- The campaign starts when this file runs (go-live), never before New Year's
-- end, so the two never overlap (platform_site_offers_no_overlap). Its code
-- ends at the same moment as the campaign (feat-002 spec 04.5).
--
-- Idempotent: running it twice (staging, then production) adds one of each.

insert into public.platform_promo_codes
  (code, kind, discount_type, discount_value, currency, duration, duration_months,
   max_redemptions, expires_at, restrict_signup_plan_keys, status, note)
select
  'JAN20', 'campaign', 'percent', 20, 'usd', 'repeating', 3,
  null, '2027-02-01T04:59:59Z', null, 'active',
  'January 2027: 20% off the first 3 monthly payments when a card is added during the 14-day trial, new accounts only. Auto-applied on drive-247.com from go-live to Sun 31 Jan 11:59pm ET.'
where not exists (select 1 from public.platform_promo_codes where upper(code) = 'JAN20');

insert into public.platform_site_offers
  (name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, leave_offer_code, status)
select 'January 2027', 'JAN20',
       greatest(now(), '2027-01-01T05:00:00Z'::timestamptz), '2027-02-01T04:59:59Z',
       'January offer: 20% off your first 3 months. Ends Jan 31.',
       'January offer: 20% off your first 3 months',
       '20% off your first 3 monthly payments when you add a card during your 14-day free trial. New accounts only. Sign up by Jan 31, 2027, 11:59pm ET.',
       'JAN20', 'scheduled'
where exists (select 1 from public.platform_promo_codes where code = 'JAN20' and kind = 'campaign' and status = 'active')
  and not exists (select 1 from public.platform_site_offers where name = 'January 2027');
