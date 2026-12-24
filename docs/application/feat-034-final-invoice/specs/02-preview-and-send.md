# Spec 02 · Preview and send

**Feature:** feat-034 · Final invoice · **PRD stories:** 1 to 10 · **Status:** Built

## What this covers
The button on the v1 rental page, the window that shows the email, sending it, and the company's own wording.

## Behaviour
- 02.1 Someone who is not signed in gets nothing.
- 02.2 View-only staff, and a manager who may only view rentals, are refused.
- 02.3 Staff of another company are told the rental could not be found.
- 02.4 A rental that is not finished, or has no charges, has no final invoice.
- 02.5 The preview is the whole email, with every charge, payment and the balance, and sends nothing.
- 02.6 The company's own wording is used, with the invoice where it says.
- 02.7 If a charge changed since the preview, nothing is sent.
- 02.8 Sending emails the customer, is written in the history, and the next preview says when.
- 02.9 A customer with no email address cannot be sent one.
- 02.10 The button shows on a completed v1 rental to staff who may edit rentals, and nowhere else.
- 02.11 The window warns when its balance is not the one on the page's Balance Due card.
- 02.12 "Final Invoice" is under Settings, Email Templates on v1 and is not listed on v2.

## Worked examples
None. See spec 01.

## Database
No change. Reads `email_templates` (`template_key = 'final_invoice'`); writes one `audit_logs` row, `final_invoice_sent`, per email.

## Functions
`send-final-invoice` (JWT on, and it checks the staff member itself). Body `{ action: "preview" | "send", rentalId, fingerprint?, requestId? }`. The browser sends no amount, address or wording.

| Status | Code | When |
|---|---|---|
| 400 | `bad_request` | unknown action, or no request id |
| 401 / 403 | `signed_out` / `not_staff`, `view_only` | who is asking |
| 404 | `not_found` | no such rental, or another company's |
| 409 | `not_finished`, `no_charges`, `no_email`, `changed` | nothing to send, or not what was shown |
| 502 | `not_sent` | the email service refused it |

## Screens
- Portal v1, `/rentals/[id]`: "Send Final Invoice" beside Renew, opening `components/rentals/send-final-invoice-dialog.tsx`.
- Portal v1, `/settings/email-templates/final_invoice`.

## Money and safety
- The request id, made when the window opens, is the email's idempotency key: two presses are one email.
- The email is shown in a sandboxed frame: no scripts, no links.
- A company that hides number plates has them left out, as in its other emails.

## Proof
| Statement | Proved by |
|---|---|
| 02.1 to 02.9 | `evals/02-preview-and-send.mjs` |
| 02.10 to 02.12 | QA report |
