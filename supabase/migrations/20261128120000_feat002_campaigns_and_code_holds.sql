-- feat-002 · Promo codes, referrals and campaigns.
--
-- 1. platform_site_offers — the CAMPAIGNS Ghulam creates in super admin
--    (Promo codes → Campaigns). Named "site offer" in code because
--    platform_promo_codes.kind = 'campaign' already means "a promo code our
--    team made" (brief §1, the naming trap). One word, one meaning.
--
-- 2. platform_promo_holds + hold_platform_promo_use() — suspicion 1. A use was
--    only recorded by the referral engine up to 15 minutes after signup, so two
--    people could both use a "1 use" code. A use is now HELD the moment a card
--    step starts a subscription with a limited code, under a lock, and the
--    hold counts toward the limit until the redemption is recorded or the hold
--    runs out (an abandoned card step stops counting after 2 hours).

-- ─────────────────────────────────────────────────────────── 1. campaigns ──
CREATE TABLE IF NOT EXISTS public.platform_site_offers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  -- The code word (platform_promo_codes.code, kind 'campaign'). A word, not a
  -- row id: editing a code makes a new version with the same word.
  promo_code       text NOT NULL CHECK (promo_code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  starts_at        timestamptz NOT NULL,
  ends_at          timestamptz NOT NULL,
  -- Shown while it runs.
  banner_text      text NOT NULL CHECK (length(btrim(banner_text)) BETWEEN 1 AND 160),
  headline         text NOT NULL CHECK (length(btrim(headline)) BETWEEN 1 AND 120),
  fine_print       text NOT NULL CHECK (length(btrim(fine_print)) BETWEEN 1 AND 400),
  -- Optional: the code the leave offer gives while this campaign runs.
  leave_offer_code text CHECK (leave_offer_code IS NULL OR leave_offer_code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  -- draft: not live. scheduled: live between starts_at and ends_at.
  -- stopped: ended early by hand (stopped_at).
  status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','stopped')),
  stopped_at       timestamptz,
  created_by       uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_site_offers_window CHECK (ends_at > starts_at)
);

-- One campaign at a time: two scheduled windows may never overlap. The admin
-- function says so in words first; this is the floor under it.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE public.platform_site_offers DROP CONSTRAINT IF EXISTS platform_site_offers_no_overlap;
ALTER TABLE public.platform_site_offers ADD CONSTRAINT platform_site_offers_no_overlap
  EXCLUDE USING gist (tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status = 'scheduled');

ALTER TABLE public.platform_site_offers ENABLE ROW LEVEL SECURITY;
-- Read by anyone (the landing page shows the running one); written only by
-- the admin function (service role).
DROP POLICY IF EXISTS platform_site_offers_read ON public.platform_site_offers;
CREATE POLICY platform_site_offers_read ON public.platform_site_offers FOR SELECT USING (status <> 'draft');
GRANT SELECT ON public.platform_site_offers TO anon, authenticated;

-- ─────────────────────────────────────────────────────── 2. use holds ──
CREATE TABLE IF NOT EXISTS public.platform_promo_holds (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                   text NOT NULL,
  kind                   text NOT NULL,
  auth_user_id           uuid NOT NULL,
  stripe_subscription_id text,
  held_until             timestamptz NOT NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code, kind, auth_user_id)
);
ALTER TABLE public.platform_promo_holds ENABLE ROW LEVEL SECURITY; -- service role only

/**
 * Hold one use of a limited code for p_user. True when it fits under p_max
 * (counting every recorded redemption of every version of the code, plus
 * live holds of OTHER people whose subscription is not yet recorded), false
 * when the code is used up. Serialised per code by an advisory lock, so two
 * card steps at the same moment cannot both take the last use.
 */
CREATE OR REPLACE FUNCTION public.hold_platform_promo_use(
  p_code text, p_kind text, p_user uuid, p_max integer, p_hold_minutes integer DEFAULT 120
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  used integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('d247-promo-hold:' || p_kind || ':' || p_code));

  SELECT count(*) INTO used
  FROM promo_code_redemptions r
  JOIN platform_promo_codes c ON c.id = r.promo_code_id
  WHERE c.code = p_code AND c.kind::text = p_kind;

  used := used + (
    SELECT count(*) FROM platform_promo_holds h
    WHERE h.code = p_code AND h.kind = p_kind AND h.auth_user_id <> p_user
      AND h.held_until > now()
      AND (h.stripe_subscription_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM promo_code_redemptions r WHERE r.stripe_subscription_id = h.stripe_subscription_id))
  );

  IF used >= p_max THEN
    RETURN false;
  END IF;

  INSERT INTO platform_promo_holds (code, kind, auth_user_id, held_until)
  VALUES (p_code, p_kind, p_user, now() + make_interval(mins => p_hold_minutes))
  ON CONFLICT (code, kind, auth_user_id) DO UPDATE SET held_until = EXCLUDED.held_until;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.hold_platform_promo_use(text, text, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hold_platform_promo_use(text, text, uuid, integer, integer) TO service_role;

-- ─────────────────────────────────────────────── 3. the leave offer's code ──
-- The code the card step's leave offer gives when no campaign sets its own.
-- Was WELCOME20, fixed in the site's code; now chosen in super admin
-- (Promo codes → Settings). NULL = no leave offer.
ALTER TABLE public.referral_program_settings
  ADD COLUMN IF NOT EXISTS leave_offer_code text DEFAULT 'WELCOME20'
    CHECK (leave_offer_code IS NULL OR leave_offer_code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$');

-- ─────────────────────────────────── 4. Black Friday 2026, the first campaign ──
-- Exactly what apps/web/src/lib/black-friday.ts hard-codes today. Only where
-- the BF30 code exists (production has it; a database without it gets no row).
INSERT INTO public.platform_site_offers
  (name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, leave_offer_code, status)
SELECT 'Black Friday 2026', 'BF30', '2026-11-24T00:00:00Z', '2026-12-01T04:59:59Z',
       'Black Friday: 30% off your first 3 months. Ends Monday 30 Nov.',
       'Black Friday: 30% off your first 3 months',
       '30% off your first 3 monthly payments after the 14-day free trial. New accounts only. Offer ends Mon 30 Nov 2026, 11:59pm ET.',
       'BF30', 'scheduled'
WHERE EXISTS (SELECT 1 FROM public.platform_promo_codes WHERE code = 'BF30' AND kind = 'campaign')
  AND NOT EXISTS (SELECT 1 FROM public.platform_site_offers WHERE name = 'Black Friday 2026');
