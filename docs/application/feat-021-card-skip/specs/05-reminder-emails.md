# Spec 05 · The four "Add card" emails

**Feature:** feat-021 · **PRD story:** 7 · **Status:** Built (not deployed)

## What this covers

The emails on days 1, 7, 12 and 13 of the trial, their words, their button, and when they stop.

## Behaviour

- **05.1** `card-reminder-run` runs every hour (pg_cron) and looks only at companies whose subscription says `d247_card_skipped: "true"`, is `trialing`, and has no card (in our table and on Stripe).
- **05.2** When: day 1 = signup + 1 day; day 7 = signup + half the trial; day 12 = trial end − 2 days; day 13 = trial end − 1 day (`reminderSchedule`). An email goes once it is due and at most a day late; a later one wins over an earlier one also due; none after the trial ends.
- **05.3** Each is claimed in `card_reminder_sends` before it is sent, unique per company and day **and** per email address and day, so a retry, an overlapping run or a person with two accounts gets each once.
- **05.4** They stop the moment a card is added.
- **05.5** The words are Neema's (`reminderWords`): day 1 "Welcome to Drive247: 3 things to set up first" with the 3 steps; day 7 "You're halfway through your free trial" with the cars added so far; day 12 "Your free trial ends in 2 days"; day 13 "Your Drive247 account closes tomorrow". Signed "The Drive247 team", sent from the same address as the signup emails (support@drive-247.com, "Drive247").
- **05.6** The offer line (`offerLine`): NEWYEAR20 → "You're on our New Year offer: 20% off your first 3 months."; BF30 → "…Black Friday offer: 30%…"; otherwise none.
- **05.7** One button, **Add card**: a link to `card-link` with a token (hashed in `card_add_links`, good until the trial ends). Each press makes a fresh one-time sign-in link and lands on the portal with the card form open (`?addCard=1&src=email_dayN`). An unknown or expired token goes to the portal's sign-in page.

## Worked examples (14-day trial, signup 3 Dec 12:00 UTC, ends 17 Dec 12:00 UTC)

| # | Now | Sent already | Sends |
|---|---|---|---|
| 1 | 4 Dec 12:30 | — | day 1 |
| 2 | 5 Dec 13:00 | — | nothing (day 1 more than a day late) |
| 3 | 10 Dec 12:10 | 1 | day 7 |
| 4 | 15 Dec 12:00 | 1, 7 | day 12 |
| 5 | 16 Dec 12:00 | 1, 7, 12 | day 13 |
| 6 | 16 Dec 12:00 | 1, 7, 12, 13 | nothing |
| 7 | 17 Dec 12:01 | 1, 7 | nothing (trial over) |
| 8 | 10 Dec 12:10, 4 cars | 1 | day 7 says "you have 7 days left. So far you've added 4 cars." |

## Database

`card_reminder_sends`, `card_add_links`, the `card-reminder-run` cron job.

## Functions

`card-reminder-run`, `card-link`, `_shared/card-skip.ts`.

## Screens

The emails.

## Money and safety

No money. The link signs in only the person the email was sent to, and only until the trial ends.

## Proof

| Statement | Proved by |
|---|---|
| 05.2, 05.5, 05.6 and every worked example | `evals/05-reminder-emails.test.ts` (Vitest) |
| 05.1, 05.3, 05.4, 05.7 | `evals/05-reminder-emails.test.ts` (source); `evals/staging.mjs` (dry run with the test clock on staging); QA report (the real emails) |

## Not in this spec

Tracking (06).
