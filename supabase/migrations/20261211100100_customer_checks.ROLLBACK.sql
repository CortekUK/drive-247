-- Rollback for 20261211100100_customer_checks.sql.
ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_name_has_letter;
ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_birth_date_range;
ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_rejected_needs_reason;
ALTER TABLE public.customer_documents DROP CONSTRAINT IF EXISTS customer_documents_document_type_check;
ALTER TABLE public.customer_documents ADD CONSTRAINT customer_documents_document_type_check
  CHECK (document_type = ANY (ARRAY['Insurance Certificate', 'Driving Licence', 'National Insurance', 'Address Proof', 'ID Card/Passport', 'Other']));
