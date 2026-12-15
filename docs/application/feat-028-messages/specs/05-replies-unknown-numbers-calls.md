# Spec 05 · Email replies, unknown numbers, calls and the rest of Messages

**Feature:** feat-028 · Messages · **PRD stories:** 9, 10, 11, 12, 13 · **Status:** Built

## What this covers
The two things Ghulam said yes to on 15 Dec 2026 (a customer can answer an email, and staff can read an
unknown number's messages before linking it), and the problems found testing the rest of Messages:
call recordings and transcripts, voicemail, bulk sending, reply suggestions and the renter's chat.

## Behaviour
- **05.1** An email sent from Messages carries a Reply-To address `msg+<chat id>.<signature>@<reply domain>`
  when the reply domain is set up, and its footer says "You can reply to this email." Without the reply
  domain there is no Reply-To and the footer says "Please do not reply directly to this email."
- **05.2** The signature is the first 20 hex characters of HMAC-SHA256("messages-reply:" + chat id). An
  address with a wrong, missing or shortened signature points at no chat.
- **05.3** A reply is saved once, in that chat, as an email from the customer, with its subject. Only the new
  words are kept: lines starting `>`, "On … wrote:", "Original Message", "From:" and "Sent from my" end the
  text. An HTML-only email is turned into plain text. At most 4000 characters.
- **05.4** A reply from an address that is not the customer's is still saved, marked with the address it
  came from, and Messages shows "From <that address>".
- **05.5** `messages-inbound-email` refuses (401) a request with no secret, the wrong secret or a forged
  Resend signature. An address that is not a Messages reply is refused with "Not a Messages reply".
- **05.6** Staff of the company read an unknown number's texts and voicemails by clicking the row. Staff of
  another company and renters read nothing. Only someone who may send sees "Link".
- **05.7** A call or voicemail with a recording shows a player (a link signed for one hour from the private
  `voicemails` bucket), the summary, the action items and the transcript. Before, every recording said
  "Recording unavailable", and the transcript card was a made-up demo.
- **05.8** A voicemail shows as "Voicemail", from the customer. Before, it said "Outgoing call".
- **05.9** Reply suggestions are only given to someone who may send: `trax-reply-suggest` refuses everyone
  else (403), and the box asks for none.
- **05.10** `ai-suggest-next-action` needs a staff login of the lead's company (or a super admin). No login:
  401. Another company's staff: 404. Before, anyone with the public key read any lead.
- **05.11** The renter's unread count and live chat only count in-app messages. Before, a text or email staff
  sent raised a badge that never cleared and popped into the chat until the page was reloaded.
- **05.12** A bulk send that fails for some customers names them and gives the reason (first five, then "and
  N more"). The ticked list cannot change while it sends.

## Worked examples
None.

## Database
None. Reading unknown numbers uses the existing policies on `sms_unknown_threads` and `sms_unknown_messages`.

## Functions
- **`messages-inbound-email`** (new, `verify_jwt = false`). Auth: Resend's Svix signature with
  `RESEND_INBOUND_WEBHOOK_SECRET`, or header `x-inbound-secret` = `MESSAGES_INBOUND_SECRET`. Input: Resend's
  `email.received` event (the body is fetched from Resend) or `{from, to, subject, text, html, messageId}`.
  Out: `{ok:true, saved}` · `{ok:true, duplicate:true}` · `{ok:false, reason}` · 401.
- **`send-email-message`, `send-conversation-message-v2`**: add Reply-To through `_shared/email-reply.ts`
  `replySetup()`. Secrets: `MESSAGES_REPLY_DOMAIN`, `MESSAGES_REPLY_SECRET` (falls back to the service key).
- **`trax-reply-suggest`**: `maySendMessages()` check. **`ai-suggest-next-action`**: login and company check.

## Screens
Portal Messages: `conversation-rail.tsx` + `unknown-thread-dialog.tsx` (unknown numbers),
`timeline-item.tsx` + `call-media.tsx` (calls, voicemail, inbound email), `bulk-select.tsx`,
`conversation-view.tsx` (suggestions). Booking: `CustomerRealtimeChatContext.tsx`.

## Money and safety
The reply address is signed, so nobody can post into a chat they guessed. The inbound function refuses
everything until a secret is set. No invoice, card or licence data is involved.

## Proof
| Statement | Proved by |
|---|---|
| 05.1, 05.2, 05.3 | `evals/05-replies.test.ts` (Vitest) |
| 05.3, 05.4, 05.5 | Replayed locally against staging, 12/12 (report); 05.5's refusals also `evals/05-replies.mjs` once deployed |
| 05.6 (who can read), 05.9, 05.10 | `evals/05-replies.mjs` |
| 05.1 real email, 05.6 screen, 05.7, 05.8, 05.11, 05.12 | QA report (a person has to see it) |

## Not in this spec
Turning replies on for real needs a Resend receiving domain, its webhook and the secrets: a settings change
for Ghulam. Texts to customers who answered STOP are refused by Telnyx, not by us. No desktop alert for a new
message yet.
