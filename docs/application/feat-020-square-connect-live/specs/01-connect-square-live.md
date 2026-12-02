# Spec 01 · New accounts connect Square live

**Feature:** feat-020 · **PRD stories:** 1–4 · **Status:** Built

## What this covers

"Connect Square" for accounts on the new (v2, lean) portal, and what happens to the account's
Square mode once the connection is made. Found 3 Dec 2026: Dunn Tranportaion pressed Connect
Square and got Square's sandbox page, "To start the OAuth flow for a sandbox account, first launch
the seller test account from the Developer Console."

## Why it happened

Every account is created with `tenants.square_mode = 'test'` (the column default). The lean
portal has no test/live switch, and its Connect button sent the account's own mode, so it always
opened Square's sandbox login (`app.squareupsandbox.com`), which refuses every real Square account.

## Behaviour

- **01.1** On a lean account (`portal_experience = 'v2'`, or a slug on the lean list) "Connect Square" asks `square-oauth-start` for **live**, whatever `square_mode` says, so it opens Square's real login (`app.squareup.com`). Other accounts keep their own `square_mode` (default test), as before.
- **01.2** When a lean account's **live** connection is stored and can take cards (an active card-capable location in the account's currency), `square-oauth-callback` sets the account's `square_mode` to `live`, so payments use that connection.
- **01.3** The mode is not changed for: an account that is not lean; a sandbox (test) connection; a connection that cannot take cards (no card-capable location, or a location in another currency, which already returns "incomplete"); an account already live.
- **01.4** The rule is the same in the portal (`apps/portal/src/lib/lean-areas.ts`) and the edge functions (`supabase/functions/_shared/lean-tenants.ts`).
- **01.5** "Disconnect" still sends the account's own `square_mode`, so it removes the connection payments use.
- **01.6** If setting the mode fails, the operator is sent back with an error (`mode_not_set`), never "connected".

## Worked examples

| # | Account | square_mode | Connection | Usable | Connect opens | Mode after |
|---|---|---|---|---|---|---|
| 1 | v2 (Dunn) | test | live | yes | live login | live |
| 2 | v2 | test | live | no (no location) | live login | test (incomplete) |
| 3 | v2 | live | live | yes | live login | live (unchanged) |
| 4 | v1 | test | test | yes | sandbox login | test |
| 5 | v1 | live | live | yes | live login | live |
| 6 | v2 | test | test (an old sandbox one) | yes | n/a | test |

## Database

None. `tenants.square_mode` already allows `live`.

## Functions

`square-oauth-callback` (step 6, after the connection is stored). `square-oauth-start` unchanged:
it already accepts an explicit `mode`.

## Screens

Portal Integrations → Square (`_panels/square.tsx`). The v1 Payments settings page is unchanged:
it has its own "Connect live" and "Go live".

## Money and safety

No money moves. The switch to live only happens after the same checks `set-square-mode` makes
before going live (an active connection with a card-capable location in the account's currency),
so a lean account is never live without an account to charge.

## Proof

| Statement | Proved by |
|---|---|
| 01.1–01.6, every worked example | `evals/01-connect-square-live.test.ts` (Vitest: the rule and the shipped source) |
| 01.1, 01.2 with a real Square login | QA report |

## Not in this spec

Rental Kingdom's existing sandbox connection (to be settled with the owner). The v1 Payments page.
