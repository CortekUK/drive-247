# Spec 04 · The reminder and the 3-day block

**Feature:** feat-001 · Account creation and the account · **PRD stories:** 7, 11 · **Status:** Draft

## What this covers

When the window from spec 03 appears, what happens when it is closed, and the point after which
the portal waits for it.

## Behaviour

- 04.1 On the first visit the window opens straight after the quick tour ends or is skipped. If
  the tour is not shown, it opens on load. It waits for the first-run questions and for any tour
  card, prompt or transit on screen (`data-first-rental-tour`, `data-tour-prompt`,
  `data-tour-transit`), read from the page so the tours themselves are not changed. *(Found testing
  step 5: without this, the verify window opened underneath the Trax tour card.)*
  It also waits for a tour that has not started yet or is part way through: until the tour's saved
  state has been read, the tour has started once, and that run is finished or closed. After the
  deadline (04.4) this wait applies on the dashboard only, where the tour starts. *(Hamza, 22 Dec
  2026: the window opened, the tour started over it, and the window came back after the tour.)*
- 04.2 The email code can't be skipped: while the email is not proved the window has no "Not now",
  no close button, and Esc or a click outside does nothing *(Haris, 2 Dec 2026: "it must have to
  verify its email")*. Once the email is proved, closing the password part lets the person use the
  portal until the deadline.
- 04.3 On every later visit (each new page load or sign-in) the window opens again while a pending
  flag is set.
- 04.4 The deadline is 72 hours after the account was created (`auth.users.created_at`), in UTC.
- 04.5 After the deadline the window cannot be closed, and the rest of the portal is not usable
  until both parts are done. `/settings` and `/subscription` are not exempt; only signing out is.
- 04.6 Before the deadline the password part says how long is left (the email part says "Enter it to keep using your portal."). Over a day left, whole days are
  counted up ("3 days left" straight after signup); under a day, whole hours ("23 hours left"),
  then "Less than an hour left".
- 04.7 A person with no pending flag (Google signups, people who finished) never sees the window.
- 04.8 The deadline is checked on the server too: after it, `signup-verify-otp` and
  `signup-set-password` are the only signup-flag functions a pending account may call, and the
  dashboard data still loads behind the window (nothing is deleted).
- 04.9 While the "Add a card" window is open the window waits, and opens about 4 seconds after the
  card window closes. Together, the code window sat behind the card window and the card could not be
  typed in (22 Dec 2026).

## Worked examples

| Account created (UTC) | Now (UTC) | Hours since | Blocked? |
|---|---|---|---|
| 26 Nov 10:00 | 29 Nov 09:59 | 71.98 | No |
| 26 Nov 10:00 | 29 Nov 10:00 | 72 | Yes |
| 28 Nov 23:30 | 1 Dec 23:30 | 72 (crosses a month end) | Yes |

## Database

None.

## Functions

None beyond spec 03.

## Screens

Portal `app/(dashboard)/layout.tsx` and `verify-account-dialog-v2.tsx`. The dialog takes
`blocking: boolean` from a shared `isSignupVerifyOverdue(createdAt, now)` in
`apps/portal/src/lib/signup-verify.ts`, the one place the 72-hour rule lives.

## Money and safety

The trial keeps running whether or not the window is done; nothing is charged or cancelled by it.

## Proof

| Statement | Proved by |
|---|---|
| 04.4 (worked examples) | `evals/04-reminder-and-block.test.ts` (Vitest) |
| 04.7 | `evals/04-reminder-and-block.test.ts` |
| 04.2 | `evals/04-reminder-and-block.test.ts` (the dialog's source), QA report item 33 |
| 04.1, 04.3, 04.5, 04.6, 04.8, 04.9 | QA report (a flow across visits; the clock is moved on a test account) |

## Not in this spec

The quick tour itself; another person is building it. How the two are joined is settled when the
branches meet.
