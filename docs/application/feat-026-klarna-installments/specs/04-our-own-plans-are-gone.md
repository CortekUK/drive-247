# Spec 04 · Our own installment plans are gone

**Feature:** feat-026 · Installments with Klarna · **PRD stories:** 11 · **Status:** Code built. Database step waiting

## What this covers
Removing Drive247's installment plans from both portals, both booking sites, the edge functions and the database.

## Behaviour
- **04.1** Searching the apps and functions for "installment" finds only Klarna, the generated types (until 04.5 has run) and one transcript of a recorded talk in `apps/web`.
- **04.2** The 11 installment functions are gone from the code, and nothing calls them.
- **04.3** The five help articles no longer describe our plans; the one about installments is now about Klarna. The setup step that opened the old settings tab is hidden.
- **04.4** An agreement template that still has `{{installment_schedule}}` or another retired placeholder prints nothing there. On 12 December 2026, 49 templates that are kept had one.
- **04.5** The database step runs only after the code has been live for a day and Ghulam has said yes to it. It stops by itself if any company other than `drive-247` and `northwind` has a plan.
- **04.6** The database step changes no row in `payments` or `ledger_entries`.
- **04.7** A copy of the plans, their parts, their notifications, their payment links and the installment agreement templates is saved outside git before anything is dropped.

## Worked examples
None.

## Database
`20261212201000_installments_help_and_setup.sql` goes with the release (04.3). `PENDING_20261213_remove_installments.sql.txt` is the later step: jobs, functions, columns, tables, templates. `set_notification_tenant_id` is dropped too; it does nothing but read the installment tables.

## Functions
Deleted: `activate-installment-plan`, `create-installment-checkout`, `create-upfront-checkout`, `installment-pay-link`, `mark-installment-paid`, `pay-installment-early`, `process-installment-payment`, `refund-installment-payments`, `send-installment-failed`, `send-installment-receipt`, `send-installment-reminders`.

## Screens
Removed: installment settings, the plan card, the plan choice when booking or creating a rental, the customer's plan pages and the `/pay/[token]` page.

## Money and safety
The two daily jobs run until the database step. Close the two test plans first, so neither job charges a rental whose balance can now be paid in full.

## Proof
| Statement | Proved by |
|---|---|
| 04.1, 04.2, 04.4 | `evals/04-our-own-plans-are-gone.test.ts` |
| 04.3, 04.5, 04.6, 04.7 | QA report. 04.5 and 04.6 were also run on a throwaway copy of the schema on 12 December 2026 |

## Not in this spec
Old migrations. They are history and are not edited.
