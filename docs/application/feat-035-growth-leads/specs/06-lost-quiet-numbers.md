# Spec 06 · Lost reasons, the quiet mark, the numbers

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 15, 19, 20 · **Status:** Built

## What this covers
Three board features: asking a reason when a lead is marked lost, the amber "quiet" mark a card
gets when no person has touched it for two days, and the row of numbers above the board (new
leads, booked, booked rate, lost) with its hover splits. The lost/quiet/count columns on
`growth_leads` and the counting rule. It stops at turning a lead into a booking (Part 4) and at
how the Booked stage is reached by a rental (Part 4).

## Behaviour
**Lost reasons**
- **06.1** Moving a card to Lost — by drag or by the "Mark lost" header action — opens one dialog: "Why was this lead lost?".
- **06.2** The reasons are a fixed list: Price, No car free, No answer, Went elsewhere, Other. "Other" takes a short note.
- **06.3** Cancelling the dialog returns the card to where it was and saves nothing.
- **06.4** Confirming sets the lead's lost reason, moves it to Lost, writes a `lost` activity event with the reason, and (for Other) stores the note.
- **06.5** The reason shows on the card and in Activity, and feeds the Lost split in the numbers (06.14).
- **06.6** Only an editor (01.13) can mark a lead lost; a look-only user's attempt is refused at the database.

**The quiet mark**
- **06.7** A card in any stage except Booked and Lost gets the quiet mark when no person has done anything with it for two days: a small amber dot and "Quiet for 2 days".
- **06.8** "A person did something" means: someone moved it, edited it, wrote a note, or pressed Call or Email; or the lead replied or asked again. Each of these sets `last_human_activity_at` to now.
- **06.9** A message sent by a step (Part 3) does **not** count as a human action, so a card with running steps can still go quiet.
- **06.10** The mark clears the moment a person does something (06.8 resets the two-day clock).
- **06.11** The two days are counted in the company's time zone (`tenants.timezone`).

**The numbers**
- **06.12** One quiet row above the board shows, as words and numbers (not cards or charts): New leads, Booked, Booked rate, Lost.
- **06.13** New leads = leads that arrived in the last 7 days; Booked = of those, the ones now in the Booked stage; Lost = of those, the ones now in the Lost stage; Booked rate = Booked ÷ New leads as a whole percent, shown "–" (never 0%) when New leads is 0.
- **06.14** Hovering New leads, Booked or Booked rate shows the same figure split by Meta, Google and By hand; hovering Lost shows the split by reason.
- **06.15** Test leads are never counted in any of the numbers.
- **06.16** "The last 7 days" is counted in the company's time zone.
- **06.17** The numbers update live as leads arrive and cards move (same realtime as the board).

## Worked examples
**Booked rate** (06.13). Rate = round(Booked ÷ New leads × 100) to a whole percent, half up; "–"
when New leads = 0. Only leads that arrived in the last 7 days, test leads excluded, are counted.

| New leads (7d) | Booked | Lost | Working | Booked rate shows |
|---|---|---|---|---|
| 20 | 5 | 3 | 5 ÷ 20 = 0.25 → 25% | 25% |
| 3 | 1 | 0 | 1 ÷ 3 = 0.333… → 33% | 33% |
| 7 | 0 | 2 | 0 ÷ 7 = 0 → 0% | 0% |
| 0 | 0 | 0 | no new leads | – |
| 8 | 1 | 0 | 1 ÷ 8 = 0.125 → 13% (0.125 rounds half up to 13) | 13% |
| 6 | 5 | 0 | 5 ÷ 6 = 0.8333… → 83% | 83% |

Note the counts are not a percentage of money; this spec has no currency math. Booked and Lost are
counts of cards whose `arrived` time is inside the 7-day window **and** that now sit in the Booked
or Lost stage respectively — a lead that arrived 8 days ago and booked today is in neither count.

## Database
- **Table `growth_leads`** (Part-1 migration), added here:
  - `lost_reason text` — check `lost_reason in ('price','no_car','no_answer','went_elsewhere','other')`, null until lost
  - `lost_note text` — only for `lost_reason='other'`
  - `last_human_activity_at timestamptz` — set on every human action (06.8); null means "use `created_at`" for the quiet clock
  - `created_at` (the `arrived` time) drives the 7-day window
  - Index to support the counts: `(tenant_id, created_at, stage_id)` and `(tenant_id, is_test)`
- **Function `growth_mark_lost(p_lead uuid, p_reason text, p_note text)`** — `SECURITY INVOKER`: validates the reason, moves the card to the tenant's Lost stage, sets `lost_reason`/`lost_note`, writes the `lost` event, bumps `last_human_activity_at`. The one place a lost is written.
- **Function `growth_lead_counts(p_tenant uuid, p_now timestamptz)`** — `SECURITY INVOKER` (runs under RLS): returns New leads, Booked, Lost, and the three source splits and the reason split, all for the trailing 7 days in the tenant's timezone, test leads excluded. The one place the counting rule lives (so the eval proves it and the screen calls it, not its own copy). `p_now` is passed in so the eval can fix the clock.
- The quiet mark is computed on read from `last_human_activity_at` (or `created_at`) vs `p_now` in the tenant timezone — no stored flag, so it is always current.

## Functions
`growth_mark_lost`, `growth_lead_counts` (database functions, above). No edge function.

## Screens
- **portal** · the lost-reason dialog (five choices + a note for Other, the portal's confirm pattern); the amber quiet dot and label on the card; the numbers row above the board with HoverCard splits.

## Money and safety
No money (the "booked rate" is a count ratio, not currency). Counts and the quiet mark are
tenant-scoped through RLS and `growth_lead_counts` running as the caller. Test leads excluded from
every number (06.15).

## Proof
| Statement | Proved by |
|---|---|
| 06.2, 06.4, 06.5, 06.6, 06.8, 06.9, 06.11, 06.13, 06.14, 06.15, 06.16 | `evals/06-lost-quiet-numbers.mjs` |
| 06.3 | QA report (cancelling the lost-reason dialog returns the card and saves nothing — a dialog interaction) |
| 06.13 (booked-rate rows) | `evals/06-lost-quiet-numbers.mjs` (every worked row end-to-end against `growth_lead_counts`, where the rule lives; not Vitest — a count ratio in SQL, not money math) |
| 06.7, 06.10 (the quiet-clock boundary) | `evals/06-lost-quiet-numbers.test.ts` (Vitest on the real `isLeadQuiet`, at 2 days − 1 min and 2 days + 1 min, and the booked/lost-never-quiet rule) |
| 06.1, 06.12, 06.17 | QA report (the dialog opens on drag/Mark lost; the row's look; live update) |

## Not in this spec
Turning a lead into a booking and the Booked stage being reached by a made rental (Part 4). The
report-back-to-Meta/Google mock (Part 4). A stage's messages (Part 3).
