# Spec 05 · Add a lead by hand, test leads, one card per person

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 11, 14, 17 · **Status:** Built

## What this covers
Adding a lead by hand (a phone call or a walk-in), the "Send a test lead" sample that carries the
signed-in person's own details, and the rule that one person is one card — matched by phone or
email, including when the same person comes in again. The dedup keys on `growth_leads`. It stops
at ad-source leads arriving (Part 2) and at a stage's messages running for a new lead (Part 3).

## Behaviour
**Add by hand**
- **05.1** "Add lead" at the top of the board opens a two-screen dialog (the portal's add pattern): screen 1 name, phone, email, and how they came (Phone call, Walk-in, Other); screen 2 a note and a tick "They agreed to get texts".
- **05.2** At least one of phone or email is required; the name may be empty. A submit with neither is refused with one clear line.
- **05.3** A by-hand lead lands in New, marked "By hand" (`source='by_hand'`), with its entry method recorded.
- **05.4** The tick on screen 2 sets the lead as "agreed to texts"; left unticked, it is not.
- **05.5** A by-hand lead writes an `arrived` activity event, and (Part 2/3) the New alert and New's messages run as for any lead.
- **05.6** Only an editor (01.13) can add a lead; a look-only user's add is refused at the database.

**Test leads**
- **05.7** "Send a test lead" is on every connected source card (Part 2) and on the empty board.
- **05.8** A test lead carries the signed-in person's own name, email and phone, so the alert and any stage messages reach them.
- **05.9** A test lead is marked **Test** (`is_test=true`) and goes through the same save path as a real lead (lands in New, writes `arrived`).
- **05.10** A test lead is left out of the numbers (spec 06) and (Part 4) is never reported back to Meta or Google.
- **05.11** A test lead gets a stage's messages like any other lead (Part 3).

**One card per person**
- **05.12** Within one tenant, two leads are the same person when their phone matches (compared as digits with the country code, so "(214) 555-0101" and "+12145550101" match) **or** their email matches (lower-cased and end-trimmed).
- **05.13** When the same person comes in again, no second card is made: the existing card gets an `asked_again` event with the new answers, an **Asked again** mark, and moves to the top of its column; the owner is alerted (Part 2).
- **05.14** If the matched card was in Lost, it moves back to New; in any other stage it stays where it is.
- **05.15** No stage's messages are sent again because of an "asked again" (Part 3 / 7.5).
- **05.16** The same ad lead delivered twice (same source + external lead id) is one card and the second delivery is ignored entirely — no event, no mark, no alert (Part 2; the dedup key is defined here).
- **05.17** Dedup is per tenant: the same phone or email in two different tenants is two separate cards.

## Worked examples
Phone normalisation (used by 05.12). Each row is a test case; the normalised key is digits only,
defaulting to the tenant's country when no country code is given (US `+1` for northwind):

| Input phone | Normalised key |
|---|---|
| `(214) 555-0101` | `12145550101` |
| `+1 214-555-0101` | `12145550101` |
| `214.555.0101` | `12145550101` |
| `+44 20 7946 0958` | `442079460958` |
| `` (empty) | `null` (no phone key; match on email only) |

Email normalisation (used by 05.12):

| Input email | Normalised key |
|---|---|
| `  Jane@Example.com ` | `jane@example.com` |
| `JANE@EXAMPLE.COM` | `jane@example.com` |
| `` (empty) | `null` (no email key; match on phone only) |

## Database
- **Table `growth_leads`** (Part-1 migration), added here:
  - `entry_method text` — check `entry_method in ('phone_call','walk_in','other')`, null for ad leads
  - `texts_consent boolean not null default false`
  - `asked_again_count int not null default 0`
  - `phone_key text`, `email_key text` — the normalised dedup keys (05.12), set by a trigger or by the write path from `phone`/`email`
  - `external_lead_id text` — the ad network's lead id (null for by-hand/test); Part 2 fills it
  - Dedup indexes: `(tenant_id, phone_key)`, `(tenant_id, email_key)`; a partial unique `(tenant_id, source, external_lead_id) where external_lead_id is not null` (05.16).
  - **Match is by lookup, not a DB unique constraint**, because "same person" is phone OR email and either may be null (05.12); the one place that match lives is `growth_find_duplicate()` below.
- **Function `growth_normalise_phone(text, p_default_country text)`** and **`growth_normalise_email(text)`** — the one place normalisation lives (used by the write path and provable by eval against the worked rows).
- **Function `growth_find_duplicate(p_tenant uuid, p_phone_key text, p_email_key text)`** — returns the existing lead id for the same person, or null. The single source of the "one card per person" rule.
- **Function `growth_upsert_lead(...)`** — `SECURITY DEFINER` (it is also the save path for webhooks in Part 2): normalises, calls `growth_find_duplicate`; if found, writes `asked_again` + bumps to top + the Lost→New rule (05.14) and does **not** create a row; else inserts a New-stage lead with `arrived`. For an ad lead it first checks the `(source, external_lead_id)` unique (05.16). RLS still applies to the by-hand caller via a wrapper that checks `growth_can_edit()`.

## Functions
The database functions above. No edge function in Part 1 (the ad webhooks that also call
`growth_upsert_lead` are Part 2).

## Screens
- **portal** · "Add lead" dialog (two screens, the `customers-v2/customer-form-dialog-v2.tsx` pattern); "Send a test lead" button on the empty board (and on source cards in Part 2); the Asked again mark on the card.

## Money and safety
No money. A test lead must only ever carry the signed-in person's own contact details (05.8) so no
real customer is messaged by a test. Dedup is strictly per tenant (05.17). RLS and `growth_can_edit()`
gate the by-hand add.

## Proof
| Statement | Proved by |
|---|---|
| 05.2, 05.3, 05.4, 05.6, 05.9, 05.10, 05.12, 05.13, 05.14, 05.17 | `evals/05-add-test-dedup.mjs` |
| 05.16 | Part 2 (delivery dedup on source + external lead id; there is no external-id path in Part 1, so this is proved when the ad webhook lands) |
| 05.12 (normalisation rows) | `evals/05-add-test-dedup.mjs` (every worked row, against the real SQL `growth_normalise_phone` / `growth_normalise_email` — where the rule lives; not Vitest, it is a database function, not money math) |
| 05.1, 05.7, 05.8 | QA report (the two-screen dialog; the test lead reaches the signed-in person) |
| 05.5, 05.11, 05.15 | Part 2 / Part 3 (alert and messages); this spec proves the lead is saved and marked |

## Not in this spec
Ad-source leads arriving from Meta/Google (Part 2) — only the dedup key and the shared
`growth_upsert_lead` save path are defined here. The New alert (Part 2). A stage's messages for a
new or asked-again lead (Part 3). Turning a lead into a booking (Part 4).
