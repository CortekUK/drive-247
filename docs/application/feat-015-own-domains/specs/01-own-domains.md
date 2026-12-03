# Spec 01 · Operators' own web domains, for everyone, in onboarding

**Feature:** feat-015 · Own domains (Bryan's document, item 13) · **Status:** Draft

## What this covers

The self-serve domain flow already existed (portal: Integrations → Custom Domain; functions `custom-domain`
and `custom-domain-run`) but only for the pilot company. Bryan: "If this already exists, make it part of
onboarding."

## Behaviour

- **01.1** Every company on the new portal may connect its own domain from Integrations → Custom Domain (`custom_domain_settings.all_v2_enabled = true`). Companies on the old portal keep asking the team, as today.
- **01.2** The setup checklist every new company sees has "Use your own web domain", linking straight to that screen.
- **01.3** The drive-247.com subdomain keeps working as the fallback: the booking site finds the company by either host.
- **01.4** HTTPS is issued by Vercel when `custom-domain` adds the domain to the project; `custom-domain-run` checks every 5 minutes and emails when it is live (unchanged).

## Known gap (for the relay)

Supabase only sends sign-in and reset links to addresses on its allow list (`uri_allow_list`), and edge
functions cannot change it. Until the team adds a new domain there, `custom-auth-email` falls back to the
company's `<slug>.portal.drive-247.com` address, so resets still work, on the subdomain.

## Database

Migration `20261201160000_own_domain_for_everyone.sql`: the switch on (row created if missing), the checklist item.

## Proof

| Statement | Proved by |
|---|---|
| 01.1, 01.2, 01.3 | `evals/01-own-domains.mjs` (staging) |
| 01.4 end to end with a real domain | QA report |
