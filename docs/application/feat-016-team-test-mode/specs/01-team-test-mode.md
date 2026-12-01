# Spec 01 · A test mode for the team

**Feature:** feat-016 · Team test mode (Bryan's document, item 9) · **Status:** Draft

## What this covers

Team members testing the live signup were creating live trials on real cards (charged unless cancelled)
and filling Stripe and PostHog with fake signups. A staging site already exists for internal testing
(staging and the ray sites, on Stripe test mode). This covers the live site.

## Behaviour

- **01.1** The team list (`team_email_rules`) holds `@domain` rules (everyone there) and full addresses; a match ignores case and never matches a look-alike domain. It starts with `@cortek.uk`, `@cortek.io`, `@drive-247.com`.
- **01.2** A rule must be `@domain` or one full address, in lower case.
- **01.3** Only super admins can read or change the list.
- **02.1** A signup from a team address is locked to Stripe TEST mode at account creation (email and Google alike): the card step loads Stripe's test keys, so no real card is charged, and the company is created as a test company (`tenant_type 'test'`, test subscription), which health, the newsletter and milestones already leave out.
- **02.2** The team's signup rehearsal keeps its own mode.
- **02.4** Super admin → Customer Management → Signups: a Team accounts card to add and remove rules, and team signups hidden from the list unless "Show team signups" is ticked.

## Database

Migration `20261201170000_team_test_mode.sql`: `team_email_rules` (+ seeds), `is_team_email()`.

## Functions

`signup-begin`, `signup-begin-oauth`: `signupModeFor(rehearsal, await isTeamEmail(...))`
(`_shared/team-email.ts`, `_shared/signup-mode.ts`).

## Proof

| Statement | Proved by |
|---|---|
| 01.1 to 01.3 | `evals/01-team-rules.mjs` (staging) |
| 02.1 to 02.4 | `evals/02-mode.test.ts` (Vitest) |
| A real team signup on the live site with a test card | QA report |
