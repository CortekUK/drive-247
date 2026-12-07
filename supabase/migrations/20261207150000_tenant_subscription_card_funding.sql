-- Prepaid card bar in the portal (Neema, 7 Dec 2026).
--
-- Signups on a prepaid card were warned on the build screen, which read as
-- negative at the happy moment. The warning moves into the portal: a bar on
-- the dashboard and the billing page with a Change card button, shown while
-- the card on file is still the prepaid one.
--
--   card_funding        Stripe card.funding of the card saved at signup (or
--                       added later from the portal): prepaid, debit, credit
--                       or unknown
--   card_funding_last4  the last 4 of that card. The bar shows only while it
--                       equals card_last4, so changing the card (the webhook
--                       rewrites card_last4) hides it without touching the
--                       webhook.

alter table public.tenant_subscriptions
  add column if not exists card_funding text,
  add column if not exists card_funding_last4 text;

comment on column public.tenant_subscriptions.card_funding is
  'Stripe card.funding of the card saved at signup or added from the portal (prepaid, debit, credit, unknown). Read with card_funding_last4.';
comment on column public.tenant_subscriptions.card_funding_last4 is
  'Last 4 of the card card_funding describes. When it no longer equals card_last4 the card has been changed and card_funding is stale.';
