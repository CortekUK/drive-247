# Spec 07 · Sources and lead intake

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 2, 3, 4, 5, 9, 19, 20 · **Status:** Built

## What this covers
Connecting a tenant's Facebook/Instagram Pages and Google Ads lead forms, taking the
leads in (Meta + Google webhooks and the by-hand/test paths), one card per person, and
the new-lead alert. Part 2 of the feature. The follow-ups are spec 10; the booking link is 13.

## Behaviour
- 07.1 The same ad enquiry delivered twice is one card: a second delivery with the same
  provider external id is ignored (`duplicate_ignored`).
- 07.2 Two deliveries whose phones match (digits) or emails match (case-folded) are one
  card; the later one marks it "Asked again" and raises its count.
- 07.3 A lead that enquires again while in Lost comes back to New.
- 07.4 A brand-new lead records an `arrived` event.
- 07.5 A lead with neither a phone nor an email is refused.
- 07.6 Only a head admin or an admin may connect a source; a viewer/ops/manager cannot. (QA)
- 07.7 "Continue with Facebook" signs in, lists the Pages, subscribes the chosen Pages to
  leadgen pointed at `growth-webhook-meta`, and the card turns Connected naming the Pages. (QA)
- 07.8 "Connect Google Ads" shows a webhook URL and a key (each copyable) and three lines of
  instructions; the card says Waiting until the first enquiry, then turns Connected. (QA)
- 07.9 A test enquiry from Google's test button appears on the board; a live Meta/Google
  enquiry appears within seconds. (QA — live third party)
- 07.10 The new-lead alert emails the tenant (name/phone/email, a Call and an Open-card
  button) unless the email alert is switched off; a test lead never raises an alert.
- 07.11 Disconnecting a source unsubscribes the Pages (Meta) or removes the key (Google) and
  sets the card to Not connected.

## Database
`growth_sources`, `growth_source_pages` (Page tokens, super-only read), `growth_webhook_keys`
(Google keys, super-only read), `growth_alert_settings`; `growth_leads.external_lead_id` +
`source_ref` with a unique index on `(tenant_id, source, external_lead_id)`.
`growth_intake_lead(...)` SECURITY DEFINER (service). Migration
`20261225120000_growth_leads_part2.sql`.

## Functions
`growth-sources` (tenant head/admin: meta_connect, google_connect, google_rotate, disconnect,
set_demo, set_alert, meta_oauth_url), `growth-webhook-meta` + `growth-webhook-google`
(`verify_jwt=false`; HMAC / key checked), `growth-test-lead`. Shared `_shared/growth-intake.ts`.

## Screens
Portal `growth/leads/sources` — `growth-sources-page.tsx`, hook `use-growth-sources.ts`, Meta
OAuth callback `growth/oauth/meta`.

## Money and safety
No money. Page tokens and webhook keys are never readable by a tenant (RLS: super only). The
webhooks verify Meta's HMAC and Google's key. The unsubscribe link is signed.

## Proof
| Statement | Proved by |
|---|---|
| 07.1–07.5, 07.10 (intake, alert gate via test flag) | `evals/07-automations-backend.mjs` |
| 07.6–07.9, 07.11, live intake, the alert email as received | QA report |

## Not in this spec
The follow-up steps and sending (spec 10); turning a lead into a booking (spec 13).
