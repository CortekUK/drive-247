# Spec 04 · The lead's dialog: Details, Activity, Notes

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 6 · **Status:** Built

## What this covers
The dialog that opens when a card is clicked: its header (name, source, "Move to", and the Call /
Email / Create booking / Mark lost actions), and its three views — Details, Activity and Notes —
switched by the portal's sliding pill. The `growth_lead_events` table as the Activity and Notes
store. It stops at what "Create booking" does (Part 4) and at what "Mark lost" writes (spec 06).

## Behaviour
- **04.1** Clicking a card opens a dialog with a header and three views switched by the sliding pill: Details, Activity, Notes.
- **04.2** The header shows the person's name, the source mark, the stage as a "Move to" menu, and four actions: Call, Email, Create booking, Mark lost.
- **04.3** Create booking is the one coloured button in the dialog; the rest are quiet.
- **04.4** Call opens the phone (`tel:`) for the lead's phone; it is absent when the lead has no phone.
- **04.5** Email opens the mail app (`mailto:`) for the lead's email; it is absent when the lead has no email.
- **04.6** Details shows name, phone and email, each editable in place; whether the lead agreed to texts; where they came from (the source, and for an ad lead the form's and campaign's name when the ad network gave it); and every answer the lead gave, as question and answer.
- **04.7** Editing the name, phone or email saves the change and writes an `edited` activity event; editing counts as a human action for the quiet mark (spec 06).
- **04.8** Activity lists everything that happened, newest first, each with its time: arrived, moved (from, to, by whom), each message sent or skipped and why (Part 3), each reply (Part 3), asked again, alert sent (Part 2), note added, booked, lost and its reason.
- **04.9** Notes lists the notes, newest first, each with who wrote it, and has one box to add a note.
- **04.10** Adding a note saves it with the author and the time, writes a `note` activity event, and counts as a human action for the quiet mark.
- **04.11** The dialog itself does not scroll; a long Activity or Notes list scrolls inside its own area.
- **04.12** A look-only user (01.13) can open the dialog and read all three views, but cannot edit a field, add a note, move, mark lost or create a booking; each write is refused at the database.
- **04.13** An answer to a question Drive has no field for is kept and shown among the answers (edge case 3).
- **04.14** A lead with neither phone nor email shows "No contact details"; Call and Email are both absent (edge case 2).

## Worked examples
None.

## Database
- **Table `growth_lead_events`** (Part-1 migration) — the full `kind` check list introduced across Part 1: `'arrived'`, `'moved'`, `'edited'`, `'note'`, `'booked'`, `'lost'`, `'asked_again'`. (Part 2 adds `'alert_sent'`; Part 3 adds the message-send kinds. Add them in those parts' migrations.)
  - A `'note'` row carries the note body in `detail->>'body'` (or a `body text` column) and the author in `actor_app_user_id`.
  - RLS as in spec 03 (select tenant; insert tenant + `growth_can_edit()`).
- **Table `growth_leads`** — the editable Details fields (`name`, `phone`, `email`), the `answers jsonb` column (an array of `{question, answer}` kept verbatim, including questions with no Drive field), and the ad-form/campaign names columns used for 04.6 (`form_name text`, `campaign_name text`, nullable; filled in Part 2). Editing updates `updated_at` and `last_activity_at`.
- **Function `growth_add_note(p_lead uuid, p_body text)`** — `SECURITY INVOKER`: inserts a `note` event with the caller as author and bumps `last_human_activity_at` on the lead (spec 06). Returns the event row.

## Functions
`growth_add_note` (database function, above). Editing a Details field is a direct update under RLS
(or a thin `growth_edit_lead` rpc to write the `edited` event atomically — same pattern as `growth_move_lead`). No edge function.

## Screens
- **portal** · the lead dialog opened from the board: a Dialog (never a Sheet) with the sliding pill, the four header actions, the three views, and inner scroll areas for Activity and Notes.

## Money and safety
No money. The dialog shows a person's contact details and form answers — tenant-private; RLS keeps
them to the tenant, and 04.12 keeps writes to editors. `tel:`/`mailto:` open the owner's own apps;
nothing is sent by Drive from here.

## Proof
| Statement | Proved by |
|---|---|
| 04.6, 04.7, 04.8, 04.9, 04.10, 04.12, 04.13, 04.14 | `evals/04-lead-dialog.mjs` (what is stored/returned, the events written, look-only refusal, answer kept, no-contact case) |
| 04.1, 04.2, 04.3, 04.4, 04.5, 04.11 | QA report (layout, the pill, `tel:`/`mailto:` open, inner scroll) |

## Not in this spec
What Create booking does (Part 4). What Mark lost writes — the lost reason (spec 06). The message
and reply activity kinds (Part 3). The owner alert (Part 2).
