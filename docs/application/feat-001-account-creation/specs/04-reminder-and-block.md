# Spec 04 · The reminder and the 3-day block

**Feature:** feat-001 · Account creation and the account · **PRD stories:** 7, 11 · **Status:** Draft

## What this covers

When the window from spec 03 appears, what happens to the save that opened it, and the point after
which the portal waits for it.

## Behaviour

- 04.1 The window opens when the person saves a vehicle or a customer, or imports customers, while a
  pending flag is set. It is not shown at signup, after the tour, or on a later visit before the
  deadline. *(Ghulam and Neema, 24 Dec 2026. Before that it opened straight after the tour.)*
- 04.2 Nothing is saved until both parts are done. Then the save goes ahead by itself, with no second
  press. Closing the window with the cross or Esc saves nothing and leaves the form as it was
  typed; saving again opens the window again. A click outside does not close it.
- 04.3 A person who proved the email and closed the window before choosing a password starts at the
  password next time.
- 04.4 The deadline is 72 hours after the account was created (`auth.users.created_at`), in UTC.
- 04.5 After the deadline the window opens by itself, cannot be closed, and the rest of the portal is not usable
  until both parts are done. `/settings` and `/subscription` are not exempt; only signing out is.
- 04.6 ~~Before the deadline the password part says how long is left.~~ Removed on 24 Dec 2026: before
  the deadline the window only shows while something is being saved.
- 04.7 A person with no pending flag (Google signups, people who finished) never sees the window.
- 04.8 The deadline is checked on the server too: after it, `signup-verify-otp` and
  `signup-set-password` are the only signup-flag functions a pending account may call, and the
  dashboard data still loads behind the window (nothing is deleted).
- 04.10 Opening by itself (04.5), it waits for the first-run questions, a system notice, and any tour on
  screen or still to come. On pages other than the dashboard it does not wait for a tour that has not
  started.
- 04.11 If the email and password were finished somewhere else in the meantime (a password reset,
  another tab), the save goes ahead with no window.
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
`apps/portal/src/lib/signup-verify.ts`, the one place the 72-hour rule lives. The saves that open it
(`add-vehicle-dialog-v2.tsx`, `customer-form-dialog-v2.tsx`, `customer-csv-import-dialog.tsx`) call
`confirmAccountFirst` in `apps/portal/src/lib/verify-account-gate.ts` right before they write.

## Money and safety

The trial keeps running whether or not the window is done; nothing is charged or cancelled by it.

## Proof

| Statement | Proved by |
|---|---|
| 04.4 (worked examples) | `evals/04-reminder-and-block.test.ts` (Vitest) |
| 04.7 | `evals/04-reminder-and-block.test.ts` |
| 04.1, 04.2, 04.5 | `evals/04-reminder-and-block.test.ts` (the real gate, and the source of the window and the three saves), QA report items 104 and 105 |
| 04.3, 04.8, 04.9, 04.10, 04.11 | QA report (a flow across visits; the clock is moved on a test account) |

## Not in this spec

The quick tour itself; another person is building it. How the two are joined is settled when the
branches meet.
