-- feat-024 · Customers · spec 02 (02.1, 02.4 – 02.7). The database's last line on a customer's details.
-- NOT YET APPLIED ANYWHERE. Staging needs Ghulam's go-ahead and a message in the group first.
-- The screens check the same rules first (supabase/functions/_shared/customer-rules.ts); these
-- stop anything that gets past them. NOT VALID: existing rows are left alone and only new
-- writes are checked, so a bad old row cannot block the migration.
-- Rollback: 20261211100100_customer_checks.ROLLBACK.sql

ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_name_has_letter;
ALTER TABLE public.customers ADD CONSTRAINT customers_name_has_letter
  CHECK (name ~ '[[:alpha:]]') NOT VALID;                                   -- 02.1

ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_birth_date_range;
ALTER TABLE public.customers ADD CONSTRAINT customers_birth_date_range
  CHECK (date_of_birth IS NULL OR (date_of_birth >= DATE '1900-01-01' AND date_of_birth <= CURRENT_DATE)) NOT VALID;  -- 02.4, 02.5

ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_rejected_needs_reason;
ALTER TABLE public.customers ADD CONSTRAINT customers_rejected_needs_reason
  CHECK (status IS DISTINCT FROM 'Rejected' OR length(btrim(coalesce(rejection_reason, ''))) > 0) NOT VALID;  -- 02.6

-- 02.7: the list offers US names; keep the old UK names valid for rows already stored.
ALTER TABLE public.customer_documents DROP CONSTRAINT IF EXISTS customer_documents_document_type_check;
ALTER TABLE public.customer_documents ADD CONSTRAINT customer_documents_document_type_check
  CHECK (document_type = ANY (ARRAY[
    'Driver''s License', 'Insurance Certificate', 'Social Security', 'Address Proof', 'ID Card/Passport', 'Other',
    'Driving Licence', 'National Insurance'
  ]));
