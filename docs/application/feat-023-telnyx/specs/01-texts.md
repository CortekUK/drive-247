# Spec 01 · Texts go through Telnyx

**Feature:** feat-023 · **PRD stories:** 4, 5, 10 · **Status:** Built, not deployed

## What this covers

Every text Drive247 sends for a company, and every reply and delivery result that comes back.
Every company, on either portal, texts through its **own** Telnyx account (Telnyx bills it).
Ghulam, 10 Dec 2026: "aap ye change sab kay liye kro, jo customer istemal bhi kr raha uskay liye
bhi change krdo". A company that still has its old Twilio connection keeps texting through Twilio
until it connects Telnyx. On 10 Dec that was 7 companies, all v1. No v2 company had Twilio.

## How it works

About 20 senders (every `notify-*`, chat, review requests, ID verification, lockbox) call two
functions in `_shared/twilio-sms-client.ts`: `getTenantTwilioCredentials()` and `sendTenantSMS()`.
Both keep their names, arguments and return shapes. They now pick the provider:

- Telnyx (the rule below) → the Telnyx API key from Vault, `POST https://api.telnyx.com/v2/messages`.
- still on Twilio → Twilio, exactly as before.

So no sender changed. Replies and delivery results arrive at one new function,
`telnyx-messaging-webhook`, which does the jobs of `twilio-inbound-sms` and `twilio-sms-status`.

## Behaviour

- **01.0** A company's provider is Telnyx once it has connected Telnyx (`telnyx_account_label` set); otherwise Twilio while an old Twilio connection is stored (`twilio_account_sid` set); otherwise Telnyx. The edge functions (`_shared/telnyx-pure.ts`) and the portal (`lib/comms-provider-rule.ts`) use the same rule.
- **01.1** For a company on Telnyx, `getTenantTwilioCredentials()` returns `provider: 'telnyx'` and the company's Telnyx key. `isConfigured` is true only when texts are switched on (`integration_twilio_sms`), a key is stored and a number is set. A company still on Twilio gets exactly what it got before (no `provider`, Twilio SID and token).
- **01.2** For a Telnyx company, `sendTenantSMS()` posts to Telnyx `/v2/messages` with `from` set to the business number and the company's messaging profile, and returns `{ success: true, messageId }` with Telnyx's message id. When Telnyx refuses, it returns `{ success: false, error }` with Telnyx's own words and does not throw, which is the same contract as Twilio.
- **01.3** `telnyx-messaging-webhook` refuses (403) and writes nothing unless the URL carries the company's id and its secret webhook token (`?tid=…&t=…`, compared in constant time). When the company has saved its Telnyx public key, a missing or wrong Ed25519 signature is also refused, as is a timestamp older than 5 minutes.
- **01.4** A `message.received` from a known customer becomes a chat message: channel `sms`, `sender_type` customer, `external_id` set to Telnyx's id, and the thread moves to the top. From an unknown number it goes to the unknown-numbers inbox. Telnyx retrying the same message id adds nothing. A text addressed to a number other than the company's own is ignored.
- **01.5** `message.sent` and `message.finalized` set `external_status` on the chat or unknown message with that id, and add one `sms_message_log` row with `provider = 'telnyx'`, the error code and the raw payload.
- **01.6** Telnyx's statuses map as the table below shows.

## Worked examples (01.0)

| # | telnyx_account_label | twilio_account_sid | Provider |
|---|---|---|---|
| 1 | set | null | telnyx |
| 2 | null | set | twilio |
| 3 | set | set | telnyx |
| 4 | null | null | telnyx (a new connection) |

## Worked examples (01.6)

| Event | Telnyx `to[0].status` | Inbox shows |
|---|---|---|
| message.finalized | delivered | delivered |
| message.finalized | delivery_failed | failed |
| message.finalized | sending_failed | failed |
| message.finalized | delivery_unconfirmed | sent |
| message.sent | sent | sent |
| message.sent | queued | queued |

## Database

Migration `20261210120000_telnyx_v2.sql`: `sms_message_log.provider` (default `twilio`).

## Functions

`_shared/twilio-sms-client.ts` (changed), `_shared/telnyx-client.ts`, `_shared/telnyx-secrets.ts`,
`_shared/telnyx-webhook-auth.ts`, `_shared/telnyx-pure.ts`, `telnyx-messaging-webhook` (new,
`verify_jwt = false`).

## Proof

| Statement | Proved by |
|---|---|
| 01.0 | `evals/01-texts.test.ts`, every row, both copies |
| 01.1–01.5 | `evals/01-texts.test.ts` (rules and source); `evals/05-staging.mjs` (01.3 on staging) |
| 01.6 | `evals/01-texts.test.ts`, every row |
