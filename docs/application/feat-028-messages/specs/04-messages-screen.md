# Spec 04 · The Messages screen

**Feature:** feat-028 · Messages · **PRD stories:** 1, 2, 5, 8, 9, 10, 11 · **Status:** Changed

## What this covers
What staff see in Messages, in a rental's Messages tab, and in the old portal's chat.

## Behaviour
- **04.1** The reply box starts on the channel of the last message. After a phone call it starts on SMS when the customer has a phone number, otherwise in-app. All three screens use `startingReplyChannel()`. In the old portal texting must also be set up. Before, no channel was selected after a call and the reply went in-app without saying so.
- **04.2** When a text or email is refused, the notice gives the reason the sending service gave. It never mentions Twilio. What was typed stays in the box.
- **04.3** SMS is green with a phone icon on every chat screen. No Twilio logo.
- **04.4** Unknown numbers are the first thing in the list and refresh every 15 seconds, and when the page is looked at again.
- **04.5** Someone who cannot send sees "View only" in place of the message box.
- **04.6** A call is "Incoming" or "Outgoing" by the direction the server stored.

## Worked examples
None.

## Database
None.

## Functions
None.

## Screens
`messages-v2/conversation-view.tsx`, `messages-v2/conversation-rail.tsx`, `rentals-v2/rental-detail/rail-messages.tsx`, `chat/ChatWindow.tsx`, `chat/ChatMessageBubble.tsx`.

## Money and safety
None.

## Proof
| Statement | Proved by |
|---|---|
| 04.1, 04.2 | `evals/04-messages-screen.test.ts` |
| 04.3–04.6 | `evals/04-messages-screen.test.ts` (source) and the QA report (a person has to see it) |

## Not in this spec
How a call is placed and answered: feat-023, spec 03 (03.7, 03.12 and 03.13 were changed by this work).
