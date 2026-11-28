-- feat-002 · Staging seed (brief §12). STAGING ONLY. Not run yet.
--
-- Staging has no referral settings, no tiers and none of the production codes,
-- so the referral screens fail there and nothing in this feature can be tested.
-- This gives staging what production has. Safe to run more than once.
--
-- Run it AFTER supabase/migrations/20261128120000_feat002_campaigns_and_code_holds.sql,
-- and say so in the group first (the staging database is shared).
-- The engine's timer is off on staging: use Super admin → Promo codes →
-- Referral Links → Sync now after each test signup.

DO $$
BEGIN
  IF current_database() IS NULL THEN RAISE EXCEPTION 'no database'; END IF;
END $$;

-- 1. The programme: on, new company gets 20% for 3 months, 4 digits, 90 days.
INSERT INTO public.referral_program_settings
  (id, enabled, default_referee_discount_type, default_referee_discount_value,
   default_referee_duration, default_referee_duration_months, code_suffix_length, link_cookie_days, leave_offer_code)
VALUES (true, true, 'percent', 20, 'repeating', 3, 4, 90, 'WELCOME20')
ON CONFLICT (id) DO UPDATE SET
  enabled = EXCLUDED.enabled,
  default_referee_discount_type = EXCLUDED.default_referee_discount_type,
  default_referee_discount_value = EXCLUDED.default_referee_discount_value,
  default_referee_duration = EXCLUDED.default_referee_duration,
  default_referee_duration_months = EXCLUDED.default_referee_duration_months,
  code_suffix_length = EXCLUDED.code_suffix_length,
  link_cookie_days = EXCLUDED.link_cookie_days,
  leave_offer_code = EXCLUDED.leave_offer_code;

-- 2. Default tiers: 1 -> 10%, 3 -> 20%, 5 -> 30%.
INSERT INTO public.referral_tiers (tenant_id, min_active_referrals, discount_type, discount_value)
SELECT NULL, m, 'percent', v FROM (VALUES (1, 10), (3, 20), (5, 30)) AS t(m, v)
WHERE NOT EXISTS (SELECT 1 FROM public.referral_tiers r WHERE r.tenant_id IS NULL AND r.min_active_referrals = t.m);

-- 3. The codes production has. BF30 is added too so a campaign can be tested,
--    but with its real end (Mon 30 Nov 2026, 11:59pm ET).
INSERT INTO public.platform_promo_codes (code, kind, discount_type, discount_value, duration, duration_months, max_redemptions, expires_at, note, status)
SELECT c.code, 'campaign', 'percent', c.pct, 'repeating', 3, c.max_uses, c.expires, c.note, 'active'
FROM (VALUES
  ('WELCOME20', 20, NULL::int, NULL::timestamptz, 'Leave offer. Staging copy of production (feat-002 seed).'),
  ('DRIVE20',   20, 1,         NULL::timestamptz, 'One use. Staging copy of production (feat-002 seed).'),
  ('BF30',      30, NULL::int, '2026-12-01T04:59:59Z'::timestamptz, 'Black Friday 2026. Staging copy (feat-002 seed).')
) AS c(code, pct, max_uses, expires, note)
WHERE NOT EXISTS (SELECT 1 FROM public.platform_promo_codes p WHERE p.code = c.code AND p.status = 'active');

-- 4. Black Friday as a campaign (the migration only adds it where BF30 existed).
INSERT INTO public.platform_site_offers
  (name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, leave_offer_code, status)
SELECT 'Black Friday 2026', 'BF30', '2026-11-24T00:00:00Z', '2026-12-01T04:59:59Z',
       'Black Friday: 30% off your first 3 months. Ends Monday 30 Nov.',
       'Black Friday: 30% off your first 3 months',
       '30% off your first 3 monthly payments after the 14-day free trial. New accounts only. Offer ends Mon 30 Nov 2026, 11:59pm ET.',
       'BF30', 'scheduled'
WHERE NOT EXISTS (SELECT 1 FROM public.platform_site_offers WHERE name = 'Black Friday 2026');

-- Referral codes for subscribed staging companies are made by the engine
-- (Settings → Run the referral engine now), not here.
