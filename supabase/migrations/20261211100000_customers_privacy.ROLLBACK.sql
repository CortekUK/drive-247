-- Rollback for 20261211100000_customers_privacy.sql. Puts everything back as it was.
DROP INDEX IF EXISTS public.payments_one_open_card_per_rental;

ALTER TABLE public.rentals DROP CONSTRAINT rentals_customer_id_fkey;
ALTER TABLE public.rentals ADD CONSTRAINT rentals_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;

DROP POLICY IF EXISTS f024_customers_staff_insert ON public.customers;
DROP POLICY IF EXISTS f024_customers_staff_update ON public.customers;
DROP POLICY IF EXISTS f024_customers_staff_delete ON public.customers;
ALTER TABLE public.customers DISABLE ROW LEVEL SECURITY;
DROP FUNCTION IF EXISTS public.rls_staff_can_edit_customers();
