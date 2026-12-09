-- Google Ads and SEO list (Dec 8 2026), items 4, 5 and 7.
--
-- Where each signup came from, kept on the account record next to the
-- heard-about answers, so that:
--   * "became paying" can be uploaded to Google Ads against the ad click
--     (gclid, or gbraid / wbraid for iPhone clicks) when Stripe moves the trial
--     to paid (subscription-webhook, _shared/google-ads-conversions.ts);
--   * Bryan's daily report shows the source of every new signup (item 7);
--   * signups can be compared by channel (item 5).
--
-- All nullable, written by signup-begin / signup-begin-oauth through
-- saveSignupAdSource (_shared/signup-attribution.ts), which retries without
-- these columns if this migration is not applied yet. RLS is already on and
-- the table is service-role only; nothing here changes that.

alter table public.signup_attribution
  add column if not exists gclid text,
  add column if not exists gbraid text,
  add column if not exists wbraid text,
  add column if not exists utm jsonb,
  add column if not exists signup_src text,
  add column if not exists acquisition_channel text,
  add column if not exists landing_page text,
  -- Set once "became paying" has been sent to Google Ads, so a webhook retry never sends it twice.
  add column if not exists google_paid_conversion_at timestamptz;

alter table public.signup_attribution
  drop constraint if exists signup_attribution_acquisition_channel_check;
alter table public.signup_attribution
  add constraint signup_attribution_acquisition_channel_check
  check (acquisition_channel is null or acquisition_channel in ('google', 'meta', 'tiktok', 'organic', 'referral', 'direct'));

create index if not exists signup_attribution_gclid_idx on public.signup_attribution (gclid) where gclid is not null;

comment on column public.signup_attribution.gclid is 'Google Ads click id from the landing page (item 4).';
comment on column public.signup_attribution.gbraid is 'Google Ads click id for iPhone app clicks.';
comment on column public.signup_attribution.wbraid is 'Google Ads click id for iPhone web-to-app clicks.';
comment on column public.signup_attribution.utm is 'utm_* tags from the landing page.';
comment on column public.signup_attribution.signup_src is 'Our own page tag, e.g. turo-alt.';
comment on column public.signup_attribution.acquisition_channel is 'First-touch channel: google, meta, tiktok, organic, referral, direct.';
comment on column public.signup_attribution.landing_page is 'The page the signup started on, without its query string.';
comment on column public.signup_attribution.google_paid_conversion_at is 'When "became paying" was uploaded to Google Ads.';

-- Item 7: the source of every new signup, for the daily report. One row per
-- signup, newest first. Service role only: revoked from anon and
-- authenticated, and security_invoker so it can never read past RLS.
create or replace view public.signup_source_report
with (security_invoker = true) as
select
  sa.created_at,
  sa.email,
  t.company_name,
  t.slug,
  coalesce(sa.acquisition_channel, case when sa.gclid is not null or sa.gbraid is not null or sa.wbraid is not null then 'google' end) as channel,
  sa.signup_src,
  sa.utm ->> 'utm_source'   as utm_source,
  sa.utm ->> 'utm_campaign' as utm_campaign,
  sa.utm ->> 'utm_term'     as utm_term,
  (sa.gclid is not null or sa.gbraid is not null or sa.wbraid is not null) as has_google_click,
  sa.heard_about,
  sa.fleet_size,
  sa.city_state,
  sa.landing_page
from public.signup_attribution sa
left join public.tenants t on t.id = sa.tenant_id
order by sa.created_at desc;

revoke all on public.signup_source_report from anon, authenticated;
grant select on public.signup_source_report to service_role;

comment on view public.signup_source_report is
  'Google Ads and SEO list item 7: where each new signup came from, for the daily report. Service role only.';
