-- feat-026 · Installments with Klarna: the company's own switch.
-- Off for everyone. Turned on from the portal's Integrations page, through
-- `klarna-switch`, which first asks Stripe whether the account can take Klarna.
-- Additive and safe at any time. Must be in place before the new
-- `create-booking-payment-intent` and `klarna-switch` can offer Klarna.
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS klarna_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.tenants.klarna_enabled IS
  'Customers may pay in full with Klarna (Stripe only). Written by klarna-switch.';
