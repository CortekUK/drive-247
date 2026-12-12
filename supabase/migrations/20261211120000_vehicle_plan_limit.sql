-- feat-022 · Vehicles · a company cannot add more cars than its plan allows.
-- Ghulam, 11 Dec 2026: "limit will follow our current plans; when the limit is
-- reached they cannot add the next car."
--
-- The limit is signup_plans.max_vehicles (Starter 5, Growth 20, Scale 50 on
-- staging). A company's plan is its live subscription (active, trialing or
-- past_due) → subscription_plans.stripe_price_id → signup_plans. A company with
-- no live subscription, or on a custom plan that matches no signup plan, has no
-- limit here: billing gates decide what they may do.
--
-- Retired cars (status Sold or Disposed, or is_disposed) do not count.
-- One rule in the database, so every screen, import and API call obeys it.

CREATE OR REPLACE FUNCTION public.vehicle_plan_limit(p_tenant_id uuid)
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT sp.max_vehicles
  FROM public.tenant_subscriptions ts
  JOIN public.subscription_plans p ON p.id = ts.plan_id
  JOIN public.signup_plans sp ON sp.stripe_price_id = p.stripe_price_id
  WHERE ts.tenant_id = p_tenant_id
    AND ts.status IN ('active', 'trialing', 'past_due')
    AND sp.max_vehicles IS NOT NULL
  ORDER BY ts.created_at DESC
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.vehicle_plan_limit(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.vehicle_plan_limit(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.vehicles_enforce_plan_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_limit integer;
  v_count integer;
BEGIN
  IF NEW.tenant_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_limit := public.vehicle_plan_limit(NEW.tenant_id);
  IF v_limit IS NULL THEN
    RETURN NEW;
  END IF;

  -- Two cars added at the same moment must not both slip under the limit.
  PERFORM pg_advisory_xact_lock(hashtext('vehicle_plan_limit:' || NEW.tenant_id::text));

  SELECT count(*) INTO v_count
  FROM public.vehicles v
  WHERE v.tenant_id = NEW.tenant_id
    AND COALESCE(v.is_disposed, false) = false
    AND COALESCE(v.status, '') NOT IN ('Sold', 'Disposed');

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'Your plan allows % cars and you already have %. Upgrade your plan in Billing to add more.', v_limit, v_count
      USING ERRCODE = 'P0001', HINT = 'vehicle_plan_limit';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vehicles_enforce_plan_limit ON public.vehicles;
CREATE TRIGGER vehicles_enforce_plan_limit
  BEFORE INSERT ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_enforce_plan_limit();
