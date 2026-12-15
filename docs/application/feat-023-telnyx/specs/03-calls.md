# Spec 03 · Calls go through Telnyx on the new portal

**Feature:** feat-023 · **PRD stories:** 3, 6, 7, 8, 9 · **Status:** Built, not deployed

## What this covers

Browser calling, incoming calls, forwarding, voicemail, recordings and the test calls, for every
company on Telnyx. A company still on Twilio keeps Twilio calling until it connects Telnyx;
`manage-telnyx-voice` refuses it (409, "This company still uses Twilio"). Two new functions:

- `manage-telnyx-voice` takes the same actions and gives the same replies as `manage-twilio-voice`.
- `telnyx-voice` answers every call webhook. It replaces `twilio-voice-inbound`, `-connect`, `-status` and `-whisper`, `twilio-voicemail-handler`, `twilio-voice-test-v2` and `process-call-recording`.

Telnyx's TeXML uses the same verbs as Twilio's TwiML. The one gap is that TeXML has no `<Client>`,
so a staff member's browser phone is dialled as `<Sip>sip:{their credential}@sip.telnyx.com</Sip>`.

## What `setup` builds on the company's Telnyx account

| Twilio (v1) | Telnyx (v2) |
|---|---|
| API key + secret (Voice SDK token) | credential connection + one telephony credential per staff member (24h login token) |
| TwiML App (voice_url twilio-voice-connect) | TeXML application (voice_url `telnyx-voice?tid&t`, with its own SIP subdomain) |
| number VoiceUrl → twilio-voice-inbound | number routed to the TeXML application |
| (account default) | outbound voice profile (US/CA/GB) |

## Behaviour

- **03.1** `setup` (admin) needs a connected key and number and calling off. It creates the outbound voice profile, the TeXML application (voice URL and status callback carry the company token), and the credential connection, routes the number to the application, and turns calling on.
- **03.2** `get-token` (head admin, admin, manager, ops, super admin) makes the caller's browser phone once per company, then returns a Telnyx login token (24h), the SIP address calls out go to, and the business number.
- **03.3** An incoming call rings the browser phone of every active head admin, admin, manager and ops member of the company, plus any super admin holding a browser phone for this company. When forwarding is on it also rings the company forwarding number and each member's own number, never the business number itself (loop guard). It writes a `call_logs` row: inbound, ringing, `provider = 'telnyx'`. It waits 30 seconds.
- **03.4** "Show business line" (with a forwarding phone to ring) sets the caller ID to the business number, plays the whisper "Business call from {name}. Connecting you now." to the phone, and keeps the caller hearing ringing until someone answers. The browser then asks `ringing-caller` for the real caller.
- **03.5** When nobody answers and voicemail is on, the caller hears the uploaded greeting or "You've reached {company}…" and can leave up to 120 seconds. With voicemail off, or nobody to ring, they hear the sorry message.
- **03.6** A voicemail is copied to storage at once (Telnyx links expire after about 10 minutes). It is saved to `voicemail_recordings`, linked to its call, and shown in the customer's thread, or in the unknown-numbers inbox for an unknown caller.
- **03.7** A call out from the browser is dialled to the company's SIP address. The portal first records the call as the signed-in staff member (`log-outbound`, `pending`). `telnyx-voice` dials out only when it finds that record, for that number, less than 2 minutes old, and each record works once; anyone else hears "This phone is not allowed to place calls." It recognises the call whether Telnyx sends the SIP address or plain numbers (business number calling another number). The customer sees the business number. It writes an outbound `call_logs` row.
- **03.8** Call status updates the call's log (status, duration, end time). A completed call adds one "Inbound/Outbound voice call - 2m 5s" message to the thread, even if Telnyx reports it twice.
- **03.9** With recording on, callers hear "This call may be recorded…". The recording is copied to storage, then transcribed and summarised exactly as on v1.
- **03.10** `ring-me` rings the caller's own browser phone. `test-forward-call` (only with `confirm: true`) rings the forwarding phone with the test whisper. `preview-forward-call` shows what would ring, with the company token masked.
- **03.13** On a call out, the portal shows ringing until the customer picks up, then connected; the timer and the logged duration start there. With recording on, the recording notice still answers the staff side first, so the portal shows connected early.
- **03.12** Browser phones can be rung by their SIP address from the company's own Telnyx account only (`sip_uri_calling_preference: internal`). `get-token` switches this on for a company set up before 13 Dec 2026.
- **03.11** Every `telnyx-voice` request without the company's token is refused (403).

## Database

`call_logs.provider` (default `twilio`). Call and recording ids from Telnyx go in the existing
`twilio_call_sid` and `recording_sid` columns. `telnyx_voice_credentials` holds one row per staff
member per company.

## Needs checking on a live Telnyx account

These are documented by Telnyx but not yet seen working with a real account. The QA report covers each.

- That an incoming call rings the browser with 03.12 in place. On 12 Dec 2026 it was `disabled` and no call reached the browser.
- The browser dialling `sip:+1…@<sub>.sip.telnyx.com` reaches the TeXML voice URL. If it does not, set the edge secret `TELNYX_OUTBOUND_ROUTE=direct`: the browser then dials the number itself and the call is logged by `log-outbound`, but it cannot be recorded.
- The exact names of TeXML's recording and status parameters. The handler reads both Twilio-style and snake_case names.
- `<Number url>` playing the whisper.

## Proof

| Statement | Proved by |
|---|---|
| 03.1–03.10, 03.12, 03.13 | `evals/03-calls.test.ts` (rules and source) |
| 03.11 | `evals/05-staging.mjs` |
