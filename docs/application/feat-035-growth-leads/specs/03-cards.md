# Spec 03 · Cards, moving them, arriving live

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 4, 7 · **Status:** Built

## What this covers
The lead cards on the board: what a card shows, how a card moves between stages (drag and the
"Move to" menu), how cards are ordered in a column, and how new and moved cards appear live in
every open window. The board-relevant parts of the `growth_leads` table and the `growth_lead_events`
activity rows for a move. It stops at the card's dialog (spec 04), at adding by hand / test leads /
one-card-per-person (spec 05), and at lost reasons, the quiet mark and the numbers (spec 06).

## Behaviour
- **03.1** Each lead is a card in exactly one stage (`stage_id`).
- **03.2** A card shows the person's name; when there is no name, their phone; when there is neither name nor phone, their email.
- **03.3** A card shows a small source mark: Meta, Google, or By hand.
- **03.4** A card shows one line: how long ago it arrived, or the most recent activity ("Email sent 2 min ago", "Replied 1 hour ago").
- **03.5** A card shows, when each applies: a **Test** mark, an **Asked again** mark, the quiet mark (spec 06), and a step-progress line "Step 2 of 3" (Part 3).
- **03.6** Within a column, cards are ordered by most recent activity first; a person cannot reorder cards by hand inside a column.
- **03.7** Dragging a card to another stage moves it; the screen updates at once (optimistic).
- **03.8** If the move fails to save, the card returns to its original stage and a toast reports it.
- **03.9** The card's dialog has a "Move to" menu that performs the same move (for the keyboard and for phones).
- **03.10** A successful move writes a `moved` activity event: from stage, to stage, and who moved it.
- **03.11** Moving a card onto Lost opens the lost-reason dialog (spec 06); cancelling returns the card and saves nothing.
- **03.12** A card can be moved to Booked by hand (for a booking made some other way); this records the move but links no rental (spec 06/Part 4 cover the rest).
- **03.13** A new lead appears on an open board within seconds, with no refresh, in every window signed in to that tenant.
- **03.14** A card moved in one window appears moved in other open windows within seconds.
- **03.15** Entering a stage (by arrival in New, or by a move) is the one trigger for that stage's messages (Part 3). This spec records the entry; Part 3 acts on it.
- **03.16** Only a user who may edit (01.13) can move a card; a look-only user cannot drag, and the "Move to" menu does nothing / is refused at the database.
- **03.17** A column with many cards (up to the 500 of edge case 19) opens quickly and loads more as it scrolls; the page itself does not scroll.
- **03.18** When two users move the same card to two different stages at nearly the same moment, the later write wins and both windows converge on that stage (edge case 8).

## Worked examples
None.

## Database
- **Table `growth_leads`** (Part-1 migration), board-relevant columns:
  - `id uuid pk default gen_random_uuid()`, `tenant_id uuid not null references tenants(id)`
  - `stage_id uuid not null references growth_lead_stages(id)`
  - `name text`, `phone text`, `email text`
  - `source text not null` — check `source in ('meta','google','by_hand')`
  - `is_test boolean not null default false`
  - `last_activity_at timestamptz not null default now()` — drives the in-column order (03.6) and the one-line "last happened" (03.4)
  - `updated_at timestamptz not null default now()`
  - (other columns — dedup keys, consent, answers, lost reason, quiet marker, rental link — are defined in specs 05/06 and later parts, all in the same table and the same migration)
  - Indexes: `(tenant_id, stage_id, last_activity_at desc)`
  - **RLS on.** Select: `tenant_id = get_user_tenant_id()`. Insert/update/delete: `tenant_id = get_user_tenant_id() AND growth_can_edit()`.
  - **Realtime:** `growth_leads` is added to the `supabase_realtime` publication — valid only because RLS is on; the client channel filters by `tenant_id` for convenience, not for security.
- **Table `growth_lead_events`** (Part-1 migration), the `moved` row written by 03.10:
  - `id uuid pk`, `tenant_id uuid not null`, `lead_id uuid not null references growth_leads(id) on delete cascade`
  - `kind text not null` — check in a list that includes `'moved'` (full list in spec 04/05/06)
  - `detail jsonb` — for a move: `{ from_stage_id, to_stage_id, from_name, to_name }`
  - `actor_app_user_id uuid references app_users(id)` — null for system
  - `created_at timestamptz not null default now()`
  - Index `(tenant_id, lead_id, created_at desc)`; RLS as above (select tenant; insert tenant + edit).
- **Function `growth_move_lead(p_lead uuid, p_to_stage uuid)`** — `SECURITY INVOKER` (runs under RLS, so a look-only user is refused): in one transaction it updates `stage_id`, bumps `last_activity_at`, and inserts the `moved` event with the actor. Returns the updated row. The one place a move is written, so the event always matches the move.

## Functions
`growth_move_lead` (database function, above). No edge function in Part 1.

## Screens
- **portal** · the board (`/growth/leads`): columns of cards, drag-and-drop with `@dnd-kit` (already in the portal), the card itself (03.2–03.5), and the "Move to" menu on the card dialog (03.9). Each column scrolls inside itself; the board scrolls sideways when there are many stages.

## Money and safety
No money. Tenant isolation and look-only enforcement by RLS on every table and by `growth_move_lead`
running as the caller. Realtime carries only rows the caller may already select, because RLS is on.

## Proof
| Statement | Proved by |
|---|---|
| 03.1, 03.6, 03.10, 03.16, 03.18 | `evals/03-cards.mjs` (move writes event; order by last_activity; look-only refused; last-write-wins) |
| 03.2, 03.3 | `evals/03-cards.mjs` (the name→phone→email fallback where it lives; the three source marks) + QA (the rendered card) |
| 03.4, 03.5 | QA report (the activity line and the Test / Asked again / quiet marks as drawn on the card) |
| 03.7, 03.8, 03.9, 03.11, 03.12 | QA report (drag, optimistic revert on failure, Move-to, Lost dialog) |
| 03.13, 03.14 | QA report (two windows side by side) |
| 03.17 | QA report (a column of 500, no page scroll, lazy load) |

## Not in this spec
The card's dialog contents — Details, Activity, Notes (spec 04). Adding a lead by hand, test
leads, one-card-per-person (spec 05). Lost reasons, the quiet mark, the numbers row (spec 06).
Automatic messages and the "Step n of m" progress (Part 3).
