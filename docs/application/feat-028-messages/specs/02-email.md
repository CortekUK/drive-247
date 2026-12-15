# Spec 02 · Emails sent from Messages

**Feature:** feat-028 · Messages · **PRD stories:** 6 · **Status:** Changed

## What this covers
The email a staff member sends from a customer's chat. Booking emails are not part of this.

## Behaviour
- **02.1** The From line is `"Company name" <noreply@drive-247.com>`. Quotes, angle brackets, backslashes and line breaks in a company's name are removed, so it can never change the address.
- **02.2** The senders read `company_name` only. They used to also ask for `tenants.email_from`, which does not exist, so the read failed and the name was lost.
- **02.3** What staff type is shown as typed. `<`, `>`, `&` and `"` are never read as HTML.

## Worked examples
None.

## Database
None.

## Functions
`send-email-message` and `send-conversation-message-v2` (both `verify_jwt` on). `fromHeader()` is in `_shared/conversation-ownership.ts`.

## Screens
Messages → Email. An email needs a subject and a body.

## Money and safety
No money. The address line cannot be forged through a company's name.

## Proof
| Statement | Proved by |
|---|---|
| 02.1, 02.3 | `evals/02-email.test.ts` |
| 02.2 | `evals/02-email.mjs` and `evals/02-email.test.ts` |
| The email as received | QA report 6 (an eval never sends a real email) |

## Not in this spec
Answering by email. It is not built; the email says not to reply.
