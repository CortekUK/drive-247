# Spec 07 · Bryan's signups list

**Feature:** feat-021 · **PRD:** "How we know it is working" · **Status:** Built (not deployed)

## Behaviour

- **07.1** `admin_signups()` returns `card_on_file` (null with no portal) and `card_skipped`.
- **07.2** A portal on a live trial with no card shows a **No card** badge and "[n] days left in the trial" (red in the last 3 days), and counts under "No card yet".
- **07.3** The status line says "Skipped the card, portal live" (pressed Skip) or "Left at the card page" (left without pressing it).
- **07.4** A filter "No card, trial ends in the next 3 days", with its count.

## Worked examples (now 14 Dec 12:00)

| # | Status | Card | Trial ends | Badge | In the 3-day filter |
|---|---|---|---|---|---|
| 1 | provisioned, skipped | no | 17 Dec 12:00 | No card, 3 days left | yes |
| 2 | provisioned, skipped | no | 20 Dec 12:00 | No card, 6 days left | no |
| 3 | provisioned | yes | 17 Dec 12:00 | none | no |
| 4 | payment_pending | — | — | none ("Left at the card page") | no |
| 5 | provisioned, skipped | no | 13 Dec 12:00 | none (trial over) | no |

## Database

`admin_signups()` (migration `20261203120000_card_skip.sql`).

## Screens

`apps/admin/components/admin/customer-management/signups-tab.tsx`, `apps/admin/lib/signup-card-text.ts`.

## Proof

| Statement | Proved by |
|---|---|
| 07.2–07.4 and every worked example | `evals/07-admin-signups.test.ts` (Vitest) |
| 07.1 | `evals/staging.mjs` (the function's columns on staging) |
