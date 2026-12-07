-- Keep people's place when they leave the Facebook or Instagram app (Neema,
-- 6 Dec 2026).
--
-- 112 of 255 people who opened the signup since 1 Nov did it inside the
-- Facebook or Instagram app's own browser, and 25% of them got an account
-- against 36% elsewhere. Tapping "Open in Safari" lands them on a browser that
-- has none of the in-app browser's storage, so everything they typed is gone.
--
-- The signup lead (20261125170000_signup_leads.sql) already holds their answers
-- against a random token. The page now also keeps that token in the address
-- bar (`/?r=<token>`), so whichever browser opens the address can pick the
-- signup up again through `signup-lead` { action: "resume" }. These columns
-- carry what the lead did not hold yet:
--
--   promo_code   the coupon on the signup (NEWYEAR20, a referral code), so a
--                resumed signup keeps it
--   utm          the ad's UTM tags, so the account made in Safari is still
--                credited to the ad
--   resumed_at   the last time the token brought someone back
--   resume_count how many times it did
--
-- `auth_user_id` (already on the table, never written until now) is set by
-- `signup-lead` from a verified session once the account exists. It is the
-- only way a resume token can sign someone in: never by matching the email.

alter table public.signup_leads
  add column if not exists promo_code text,
  add column if not exists utm jsonb,
  add column if not exists resumed_at timestamptz,
  add column if not exists resume_count integer not null default 0;

create index if not exists signup_leads_auth_user_idx on public.signup_leads (auth_user_id);

comment on column public.signup_leads.promo_code is
  'The coupon on the signup when the lead was saved (NEWYEAR20, a referral code). Kept when the token resumes the signup.';
comment on column public.signup_leads.utm is
  'UTM tags of the visit, kept when the token resumes the signup in another browser.';
comment on column public.signup_leads.auth_user_id is
  'The account made from this lead, set by signup-lead from a verified session. The resume token signs in only this account.';
