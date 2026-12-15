# Spec 03 · Who can send

**Feature:** feat-028 · Messages · **PRD stories:** 7, 8 · **Status:** Changed

## What this covers
Who may send from a chat and who may only read, on every way in.

## Behaviour
- **03.1** In-app: head admins, admins, ops, super admins, and managers with `editor` on `messages` can send. Viewers, and managers with `viewer` or nothing, cannot.
- **03.2** SMS and email follow the same rule. A refusal is 403, "Your role can read messages but not send them", before anything is sent.
- **03.3** People who cannot send can still read.
- **03.4** Another company's staff, a deactivated member and a visitor can neither send nor read.
- **03.5** A renter can write only in their own chat and only as a customer.

## Worked examples
None.

## Database
Migration `20261212170000_chat_send_rights.sql` (undo file beside it): function `chat_staff_can_send(channel_id)`, and the insert policy `chat_messages_staff_insert` uses it. `anon` cannot run the function. Reading and marking as read are unchanged.

## Functions
`maySendMessages()` in `_shared/conversation-ownership.ts`, called by `send-sms-message`, `send-email-message` and `send-conversation-message-v2`.

The rule is in three places because the three cannot share code: the portal (`canEdit("messages")`), the functions (`maySendMessages`) and the database (`chat_staff_can_send`). 03.1 and 03.2 run every role through the last two, so a difference fails an eval.

## Screens
Messages: "View only. Your role can read these messages but not send them." in place of the box (04.5).

## Money and safety
Each text costs the company money. Only people trusted to send can cause one.

## Proof
| Statement | Proved by |
|---|---|
| 03.1–03.5 | `evals/03-who-can-send.mjs` |
| Super admin sends | Checked by hand, 14 Dec (staging) |

## Not in this spec
Who may call. That is feat-023, 03.2.
