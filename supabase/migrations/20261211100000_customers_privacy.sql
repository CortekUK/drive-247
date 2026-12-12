-- feat-024 · Customers · spec 01 (01.7 – 01.11) and spec 04 (04.8).
-- NOT YET APPLIED ANYWHERE. Staging needs Ghulam's go-ahead and a message in the group first.
--
-- What this does:
--   S4  A viewer, or a manager with view-only Customers access, can no longer change,
--       add or delete a customer through the API. Admins, ops, head admins, super
--       admins and managers with edit access are unchanged.
--   S5  Deleting a customer who has rentals is refused, instead of silently deleting
--       their rentals with them.
--   S3  One booking can have only one open card payment for its main charge.
--
-- What it deliberately does NOT do (S1):
--   Visitors with no login are left exactly as before. The public booking site reads,
--   creates and updates customers from the browser during checkout, so closing that
--   needs the checkout moved server-side first (see report S1). Signed-in renters are
--   also unchanged: they may still update their own profile.
--
-- The existing permissive policies stay. The new ones are RESTRICTIVE, so they only
-- take away. Enabling RLS on customers changes nothing by itself, because a policy
-- open to everyone already exists there.
-- Rollback: 20261211100000_customers_privacy.ROLLBACK.sql

-- ── S4 ───────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.rls_staff_can_edit_customers()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN true                                   -- visitors: unchanged (S1)
    WHEN NOT EXISTS (SELECT 1 FROM app_users WHERE auth_user_id = auth.uid()) THEN true  -- renters: their own policies apply
    ELSE EXISTS (
      SELECT 1 FROM app_users au
       WHERE au.auth_user_id = auth.uid()
         AND (
           COALESCE(au.is_super_admin, false)
           OR au.role IN ('head_admin', 'admin', 'ops')
           OR (au.role = 'manager' AND EXISTS (
                 SELECT 1 FROM manager_permissions mp
                  WHERE mp.app_user_id = au.id AND mp.tab_key = 'customers' AND mp.access_level = 'editor'))
         )
    )
  END;
$$;

GRANT EXECUTE ON FUNCTION public.rls_staff_can_edit_customers() TO anon, authenticated, service_role;

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS f024_customers_staff_insert ON public.customers;
DROP POLICY IF EXISTS f024_customers_staff_update ON public.customers;
DROP POLICY IF EXISTS f024_customers_staff_delete ON public.customers;
CREATE POLICY f024_customers_staff_insert ON public.customers AS RESTRICTIVE FOR INSERT
  WITH CHECK (public.rls_staff_can_edit_customers());
CREATE POLICY f024_customers_staff_update ON public.customers AS RESTRICTIVE FOR UPDATE
  USING (public.rls_staff_can_edit_customers()) WITH CHECK (public.rls_staff_can_edit_customers());
CREATE POLICY f024_customers_staff_delete ON public.customers AS RESTRICTIVE FOR DELETE
  USING (public.rls_staff_can_edit_customers());

-- ── S5 ───────────────────────────────────────────────────────────────────────
ALTER TABLE public.rentals DROP CONSTRAINT rentals_customer_id_fkey;
ALTER TABLE public.rentals ADD CONSTRAINT rentals_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;

-- ── S3 ───────────────────────────────────────────────────────────────────────
-- Stops with a list if a booking already has two open card payments, so a person
-- decides which hold to cancel (in Stripe and here) rather than this file guessing.
DO $$
DECLARE dupes text;
BEGIN
  SELECT string_agg(rental_id::text, ', ') INTO dupes FROM (
    SELECT rental_id FROM public.payments
     WHERE status = 'Pending' AND stripe_payment_intent_id IS NOT NULL
       AND target_categories IS NULL AND extension_id IS NULL AND rental_id IS NOT NULL
     GROUP BY rental_id HAVING count(*) > 1) d;
  IF dupes IS NOT NULL THEN
    RAISE EXCEPTION 'Bookings with more than one open card payment: %. Cancel the extra hold first.', dupes;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS payments_one_open_card_per_rental
  ON public.payments (rental_id)
  WHERE status = 'Pending' AND stripe_payment_intent_id IS NOT NULL
    AND target_categories IS NULL AND extension_id IS NULL;
