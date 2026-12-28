# Spec 10 · Automatic messages

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 11, 12, 13, 14, 15, 16, 17 · **Status:** Built

## What this covers
The per-column follow-up steps, the engine that queues and stops them, quiet hours, the
composer with merge fields and a test send, and opt-out/reply handling. Part 3.

## Behaviour
- 10.1 When a card enters a column whose automations are on, its enabled steps are queued.
- 10.2 Steps are scheduled shortest wait first, counted from when the card entered the column.
- 10.3 Moving a card to another column stops (cancels) its queued follow-ups.
- 10.4 A text is not queued for a person who did not agree to texts, nor who opted out of texts;
  an email step is not queued for a person who opted out of emails.
- 10.5 A reply (email or text) stops the follow-ups, sets the reply time, and records a `replied` event.
- 10.6 Opting out of one kind stops that kind and leaves the other; it records `opted_out`.
- 10.7 The scheduler claims only messages due now (`scheduled_at <= now`), one worker at a time.
- 10.8 A column holds at most five steps; each column's steps reach a person only once. (unique (lead, step))
- 10.9 A text goes out only 09:00–20:00 in the company's time zone; one due outside waits for 09:00.
- 10.10 A text is sent through the company's own Telnyx connection; with none, the step is skipped. (QA — needs Telnyx)
- 10.11 Turning a column off, or editing its steps, cancels that column's in-flight sends. (via growth_set_automation / growth_save_steps; editor gated — QA)
- 10.12 The composer shows a live preview that fills {{first_name}} etc. as you type, an SMS cost
  counter, and a "Send a test to me" button. (QA)
- 10.13 Every follow-up email carries an Unsubscribe link; replying STOP to a text opts out of texts. (QA for the live link/STOP; the opt-out effect is 10.6)

## Worked examples
None. (The SMS segment count is a display aid, not money; its rule is 160/153 GSM-7, 70/67 otherwise.)

## Database
`growth_stage_steps` (≤5 per stage), `growth_messages` (one per lead+step; statuses
queued/sending/sent/skipped/failed/cancelled), `growth_leads.stage_entered_at` + `last_reply_at`.
Trigger `growth_stage_entered`/`growth_stamp_stage` on `growth_leads` drives enqueue. Functions
`growth_save_steps`, `growth_set_automation`, `growth_enqueue_stage`, `growth_mark_replied`,
`growth_opt_out`, `growth_claim_due_messages`, `growth_finish_message`. Migration
`20261225140000_growth_leads_part3.sql`.

## Functions
`growth-messages-run` (scheduler, `verify_jwt=false`, service-key guarded), `growth-message-test`,
`growth-unsubscribe` (`verify_jwt=false`, signed), `growth-inbound-sms` + `growth-inbound-email`
(`verify_jwt=false`; mark replied / STOP). Shared `_shared/growth-send.ts`, `_shared/growth-merge.ts`.

## Screens
`stage-automations-dialog.tsx` (mail icon on each column), hook `use-stage-automations.ts`,
composer preview `growth-merge.ts`.

## Money and safety
No charge to the lead; the company pays its own Telnyx. The scheduler claims atomically (no
double send). Unsubscribe is signed. Forwarding a reply into the company's own inbox/phone
(story 14) is wired with Hamza's messaging functions — flagged in the QA report.

## Proof
| Statement | Proved by |
|---|---|
| 10.1–10.7 | `evals/07-automations-backend.mjs` |
| 10.8 (once-only), 10.9 (quiet hours) | QA report + the scheduler's `withinTextHours` |
| 10.10–10.13 | QA report (live send, composer, Telnyx, Unsubscribe/STOP) |

## Not in this spec
Intake and the alert (spec 07); the booking link (spec 13).
