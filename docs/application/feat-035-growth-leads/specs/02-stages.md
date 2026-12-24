# Spec 02 · Stages

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 4, 5 · **Status:** Built

## What this covers
The board's columns (stages): the five a board starts with, the three that carry a job and cannot
be removed or moved, creating / renaming / reordering / removing the owner's own stages, the
limits, and the `growth_lead_stages` table. It stops at the cards inside a stage (spec 03) and at
a stage's automatic messages (Part 3).

## Behaviour
- **02.1** A tenant's board, on first open, is seeded with five stages, in this order: New, Contacted, Interested, Booked, Lost.
- **02.2** Three stages carry a job: New (`role='new'`) sits first; Booked (`role='booked'`) sits second from last; Lost (`role='lost'`) sits last. Contacted and Interested are `role='custom'`.
- **02.3** The three job stages cannot be removed.
- **02.4** The three job stages cannot be moved: New stays first, Booked second-from-last, Lost last.
- **02.5** Any stage, the three job stages included, can be renamed. A renamed job stage keeps its job.
- **02.6** A new custom stage can be added; it is placed between New and Booked.
- **02.7** A custom stage can be renamed, removed, and dragged to any position strictly between New and Booked.
- **02.8** A board has at most ten stages. At ten, "Add stage" is not offered and one line says why.
- **02.9** A stage name is 1–30 characters after trimming. Empty, whitespace-only, or over 30 characters is refused.
- **02.10** Two stages in one tenant cannot share a name, compared trimmed and case-insensitively. A duplicate is refused.
- **02.11** Removing a stage that holds no cards removes it after one confirm.
- **02.12** Removing a stage that holds cards asks which remaining stage to move them to; on confirm the cards move there and the stage is removed.
- **02.13** Cards moved by a stage removal do **not** start the destination stage's messages (Part 3).
- **02.14** Stage order is stored as an integer `position`, contiguous per tenant; the display order follows it.
- **02.15** Reordering a custom stage persists; after a reload the order is unchanged.
- **02.16** Only a user who may edit (01.13) can add, rename, reorder or remove a stage; a look-only user's attempt is refused at the database.
- **02.17** Seeding is idempotent: a tenant is seeded once; re-opening the board never creates a second set of stages.
- **02.18** The seeded set is created only for the northwind tenant (the only tenant the feature is on); no other tenant's board is ever seeded.

## Worked examples
None.

## Database
- **Table `growth_lead_stages`** (in the Part-1 migration `supabase/migrations/<ts>_growth_leads_part1.sql`):
  - `id uuid pk default gen_random_uuid()`
  - `tenant_id uuid not null references tenants(id)`
  - `name text not null` — check `char_length(btrim(name)) between 1 and 30`
  - `position int not null` — contiguous per tenant
  - `role text not null default 'custom'` — check `role in ('new','booked','lost','custom')`
  - `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
  - Unique `(tenant_id, lower(btrim(name)))`
  - Partial unique: at most one `role='new'`, one `'booked'`, one `'lost'` per tenant (`unique (tenant_id, role) where role <> 'custom'`)
  - Index `(tenant_id, position)`
  - **RLS on.** Select: `tenant_id = get_user_tenant_id()`. Insert/update/delete: `tenant_id = get_user_tenant_id() AND growth_can_edit()`. Grants: `authenticated` select/insert/update/delete (gated by the policies).
- **Function `growth_seed_stages(p_tenant uuid)`** — `SECURITY DEFINER`, idempotent: if the tenant has no stages, inserts the five seeded stages in order; otherwise does nothing. Called from the board route's loader. Returns void.

## Functions
`growth_seed_stages` (database function, above). No edge function.

## Screens
- **portal** · the board (`/growth/leads`) column headers: the stage name, the card count, the ••• menu (Rename, Remove), "Add stage" after the last column, the "move cards to" confirm dialog, and the "at ten stages" line. Reorder by dragging a column (spec 03 covers the drag mechanism; this spec covers which columns may move and where).

## Money and safety
No money. Tenant isolation and look-only enforcement by RLS (above). A removed stage must never orphan cards: 02.12 moves them first.

## Proof
| Statement | Proved by |
|---|---|
| 02.1, 02.2, 02.6, 02.8, 02.9, 02.10, 02.11, 02.12, 02.14, 02.16, 02.17, 02.18 | `evals/02-stages.mjs` |
| 02.3, 02.4, 02.5, 02.7, 02.13 | `evals/02-stages.mjs` (data-provable parts: remove refused on job stages; rename keeps role; move-cards does not enqueue) |
| 02.4, 02.7, 02.15 (the drag itself) | QA report (visual reorder, persists after reload) |

## Not in this spec
Cards and the drag-and-drop mechanism (spec 03); a stage's On/Off and steps (Part 3, the mail
icon); stage colours or descriptions (not built — section 10.2).
