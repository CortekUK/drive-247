# Spec 04 · Both portals show Telnyx

**Feature:** feat-023 · **PRD stories:** 1–11 · **Status:** Built, not deployed

## Behaviour

- **04.1** `useTwilioVoice()` calls `manage-telnyx-voice`, or `manage-twilio-voice` for a company still on Twilio (`useCommsProvider()`, rule 01.0). `useVoiceCall()` runs both browser phones' hooks every render (the provider is read by a query and can change), and only the active one logs in. That is the Telnyx one (`@telnyx/webrtc`, `use-telnyx-voice-call.ts`) or the Twilio one. Both return the same shape, so the call bar, the inbox and the rental rail are unchanged.
- **04.2** The Integrations board shows **Telnyx Messages** and **Telnyx Calling** with Telnyx's logo. Every place that names those cards agrees: the panel registry, the intros, the billing catalogue (keys `twilio_messages`/`twilio_calling` kept, because the database uses them), the settings deep links, search and the admin pricing labels. The v2 panels show no "Twilio".
- **04.3** Step 1 asks for one Telnyx API key ("Keys & Credentials → API Keys"), not an Account SID and Auth Token. The browser never reads the key back; the account row shows the account label.
- **04.4** Delivery problems are explained with Telnyx's error codes. 40010 (not 10DLC registered), 40329 (toll-free not verified), 40002 and 40003 (spam) count as registration problems. 40300 (replied STOP) does not.
- **04.5** The Trax helper reports "Telnyx SMS" and "Telnyx calling" for a company on Telnyx, and Twilio for one still on Twilio.
- **04.6** v1 Settings → Messaging shows the Telnyx Messages and Telnyx Calling screens to a company on Telnyx. A company still on Twilio sees its Twilio screens with a "Move to Telnyx" card on top; connecting there switches it over (02.10). The Twilio webhooks (`twilio-*`, `process-call-recording`) are unchanged, so a company still on Twilio keeps working. The only Twilio function changed is `manage-twilio-connection`, and only to refuse new connections (02.11).

## Proof

| Statement | Proved by |
|---|---|
| 04.1–04.6 | `evals/04-portal.test.ts` |
