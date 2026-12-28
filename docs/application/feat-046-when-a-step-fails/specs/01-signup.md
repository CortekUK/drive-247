# Spec 01 · Signup: the trial that cannot start, and the wrong email

**Feature:** feat-046 · When a step fails · **PRD stories:** 1, 2 · **Status:** Built

## What this covers
The "Starting your free trial" step on the landing site, and "Wrong email?" in the Portal's verify window.

## Behaviour
- 01.1 When starting the trial fails, the loader is replaced by the reason and a "Try again" button. Pressing it starts the same step again and, when that works, goes on to building the workspace.
- 01.2 The step is repeated only by a press, never by itself. A repeat uses the same trial: the server reuses the unfinished one.
- 01.3 Every error on this step has a message, "setup is missing" included (it showed nothing).
- 01.4 "Wrong email?" also corrects the company's `contact_email` and `admin_email` where they hold the old address (capitals and spaces ignored).
- 01.5 An address the owner has since changed is left alone.
- 01.6 The billing customer at Stripe gets the new email too.
- 01.7 A failure in 01.4 or 01.6 is logged and not shown: the login is already corrected.

## Worked examples
None.

## Database
None new. Writes `tenants.contact_email` and `tenants.admin_email`.

## Functions
`signup-verify-email`, action `change_email` (signed-in owner, own account only). Answers are unchanged.

## Screens
`apps/web` `onboarding-screen.tsx`, payment step.

## Money and safety
Nothing is charged. The trial is reused, not made twice.

## Proof
| Statement | Proved by |
|---|---|
| 01.4, 01.5 | `evals/01-signup.test.ts` (Vitest) |
| 01.1 to 01.3, 01.6 | QA report: a screen, and Stripe's own page |
| 01.7 | Read in the code: each has its own `try` |

## Not in this spec
Companies whose email was corrected before this.
