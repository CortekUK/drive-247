# Spec 01 · No text is lost

**Feature:** feat-028 · Messages · **PRD stories:** 1, 2, 3, 4, 5 · **Status:** Changed

## What this covers
What happens to a text after Telnyx hands it to us, and to the delivery results of a text we sent.
Connecting Telnyx and who pays is feat-023, specs 01 and 02.

## Behaviour
- **01.1** A text from a number on a customer's record is saved in that customer's chat: channel `sms`, sender customer.
- **01.2** A text from any other number goes to Unknown numbers, one thread per number.
- **01.3** When staff have linked an unknown number to a customer, its next texts go to that customer's chat, and none to the hidden thread.
- **01.4** When staff texted a one-off number from a customer's chat, a reply from that number goes to that chat.
- **01.5** 01.4 looks only at the company that received the text. A number another company texted stays unknown here.
- **01.6** The same Telnyx message id arriving twice is saved once.
- **01.7** A status moves forward only: queued, sent, then delivered or failed. A late `sent` changes neither. The reason for a failure is kept in `sms_message_log`.
- **01.8** A result that arrives before our message is saved is applied as soon as it is saved.
- **01.9** A texted picture is copied to the private `chat-attachments` bucket, under the company's folder. A text with no words reads "Sent a picture". A visitor cannot open the file.
- **01.10** A picture that cannot be copied sets `metadata.media_missing`, and the chat says "Some files could not be loaded. Ask the customer to send them again."
- **01.11** A request with a wrong token is refused (403). A text addressed to a number that is not the company's is ignored. Neither writes anything.

## Worked examples
None.

## Database
None. Uses `chat_channel_messages`, `sms_unknown_threads`, `sms_unknown_messages`, `sms_message_log` as they are.

## Functions
- `telnyx-messaging-webhook` (`verify_jwt = false`, checked by the company's token): 01.1–01.7, 01.9–01.11.
- `_shared/sms-delivery.ts`: the one place a status changes. The webhook writes the log, then the message; the senders save the message, then read the log. So one always sees the other.
- `_shared/inbound-media.ts`: copies pictures after answering Telnyx. Only ordinary https addresses are fetched.
- `send-sms-message`, `send-conversation-message-v2`: call `catchUpSmsStatus` after saving.

## Screens
Portal → Messages. SMS bubbles are green with a phone icon (spec 04).

## Money and safety
No money. A customer's text and pictures are private to their company.

## Proof
| Statement | Proved by |
|---|---|
| 01.1–01.7, 01.9–01.11 | `evals/01-texts.mjs` (Telnyx is imitated with the real token) |
| 01.8 | `evals/01-texts.test.ts` |
| A real text from a real phone | QA report 1, 2 |

## Not in this spec
Sending rights (03), what the screen shows (04).
