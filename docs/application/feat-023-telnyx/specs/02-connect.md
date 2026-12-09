# Spec 02 · Connecting a Telnyx account and number

**Feature:** feat-023 · **PRD stories:** 1, 2, 3, 10, 11 · **Status:** Built, not deployed

## What this covers

`manage-telnyx-connection`: the one function both portals call to connect, check and disconnect a
company's Telnyx account and number (the v2 Integrations cards, and Settings → Messaging on v1).
It replaces `manage-twilio-connection` and `twilio-numbers-v2`. `manage-twilio-connection` stays
only for companies still on Twilio.

## Behaviour

- **02.1** Only a head admin, an admin or a super admin may call it. The company is the caller's own; only a super admin may name another. Any company may connect Telnyx, on either portal.
- **02.2** `verify` checks the API key with Telnyx (typed, or the stored one) and lists the account's numbers, marking which are already pointed at Drive247. It saves nothing. A key Telnyx refuses gives "Telnyx did not accept that API key."
- **02.3** `search` offers numbers for sale in the US, Canada and the UK that can text (and take calls when asked), by area code or digits, with Telnyx's monthly price. No match (Telnyx error 10031) shows as "no numbers", not an error. A Trial account, which Telnyx shows only with hidden digits, gets "upgrade the account, or connect a number you already have".
- **02.4** `buy` and `connect` store the key in Vault, create the company's secret webhook token once, create (or re-point) the company's messaging profile so it posts to `telnyx-messaging-webhook?tid=…&t=…`, put the number on that profile, and store the number in the provider-neutral columns (`twilio_phone_number`, `integration_twilio_sms = true`, `twilio_connection_verified_at`) plus `telnyx_account_label`, `telnyx_phone_number_id` and `telnyx_messaging_profile_id`. When calling is on, the new number's calls are routed to the company's call app too. A number that cannot text, or cannot take calls when the Calling card asks, is refused.
- **02.5** `test` sends a real text from the business number. A refusal comes back as `{ success: false, error }` so the screen never says "sent" for a text Telnyx refused.
- **02.6** `get-status` returns what is stored plus, when Telnyx can be reached, the number's capabilities and whether its replies really come to Drive247 (`smsWebhookMatches`; null when Telnyx could not be read). It never returns the key or the token.
- **02.7** `disconnect` deletes the key and the webhook token from Vault, clears every Telnyx column and the number, turns texts and calling off, and removes the staff browser phones. The company's Telnyx account and number are not touched.
- **02.8** The key and token are readable only through `telnyx_get_secrets()`, which only `service_role` may run. Signed-in users and visitors cannot run it or `telnyx_set_secret()`, and cannot read `telnyx_voice_credentials`.
- **02.9** `set-public-key` saves (or clears, with an empty value) the account's Telnyx public key. It must be a 32-byte Ed25519 key. Once saved, texting webhooks must also carry a valid signature. Admins enter it under Telnyx Messages → Account details. The screen shows only whether the check is on.
- **02.10** Connecting Telnyx (`buy` or `connect`) while the company is still on Twilio switches it over. It forgets the Twilio connection: the Vault token and API-key secret, `twilio_account_sid`, the number id, the messaging service, the TwiML app and API key. Calling goes off (`twilio_voice_enabled = false`) until it is turned on again on Telnyx. The company's Twilio account itself is not touched. Before the switch, `get-status` reports `provider: 'twilio'` and not connected, `test` is refused, and `disconnect` clears only the Telnyx columns.
- **02.11** `manage-twilio-connection` refuses a brand-new Twilio connection (409, "New connections use Telnyx"). A company that already has Twilio may still re-enter its details.

## Database

`20261210120000_telnyx_v2.sql` (rollback alongside): ten `tenants.telnyx_*` columns, the two
Vault RPCs, `telnyx_voice_credentials`.

## Proof

| Statement | Proved by |
|---|---|
| 02.1–02.7, 02.10, 02.11 | `evals/02-connect.test.ts` (source) |
| 02.1, 02.8 | `evals/05-staging.mjs` (staging) |
