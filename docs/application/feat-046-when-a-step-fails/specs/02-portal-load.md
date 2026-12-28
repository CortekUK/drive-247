# Spec 02 · The Portal loses its connection

**Feature:** feat-046 · When a step fails · **PRD stories:** 3 · **Status:** Built

## What this covers
Reading the company in `TenantContext`, when the Portal opens and when it reads it again later.

## Behaviour
- 02.1 "We couldn't find a portal at this address" is shown only when the database answers that there is no such company, or the address has no company name in it.
- 02.2 With no answer, or a busy database, the same question is asked up to 3 times (after 0.5 and 1.5 seconds). A real answer is never asked twice.
- 02.3 A Portal that is already open stays open when a later read fails, with its last settings.
- 02.4 A Portal that is only opening shows "We couldn't load your portal" with "Try again". It also tries by itself when the browser is back online.
- 02.5 With no answer, fewer settings are not asked for instead: that would leave an open Portal with half its settings.

## Worked examples
None.

## Database
None.

## Functions
None.

## Screens
`apps/portal`: `tenant-load-failed.tsx` (new), chosen in `dynamic-theme-provider.tsx`.

## Money and safety
None.

## Proof
| Statement | Proved by |
|---|---|
| 02.1, 02.2 | `evals/02-portal-load.test.ts` (Vitest) |
| 02.3 to 02.5 | QA report: needs a browser without internet |

## Not in this spec
Saving work without internet.
