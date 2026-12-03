# Spec 01 · Activity tracking inside the operator portal

**Feature:** feat-011 · Portal activity (Bryan's document, item 10) · **Status:** Draft

## What this covers

The milestones that best predict who will pay, recorded per company and shown to the team: first
login, first car, site published, Stripe connected, Bonzah submitted, first booking. Every login
stays in `audit_logs` as today.

## Behaviour

- **01.1** Each milestone is recorded by a database trigger on the table where it happens (`vehicles`, `rentals`, `cms_pages`, `tenants`, `bonzah_onboarding_submissions`, `audit_logs`), so it is caught however it happens: portal, booking site, import or an edge function.
- **01.2** A milestone is kept once per company, at the first time it happened (`unique (tenant_id, event)`).
- **01.3** First login counts only a login by a user of that company (`audit_logs.activity_source = 'tenant_user'`); it keeps who logged in (`actor_id`).
- **01.4** Only super admins can read the table; nothing can write it except the triggers and the service role. A trigger never blocks the change it watches.
- **01.5** What happened before this existed is backfilled at the earliest time on record, marked `backfilled`.
- **01.6** Super admin → Health: the Incomplete and Trial stage tabs show the six milestones per company, ticked with their date; a trial row with no account yet says so. The person who signed up is linked through `tenant_id`, the same as the Signups list.

## Database

Migration `20261201130000_tenant_activity_events.sql`: table `tenant_activity_events`, function
`record_tenant_activity`, trigger function `trg_activity_from_row`, six triggers, backfill.

## Proof

| Statement | Proved by |
|---|---|
| 01.1, 01.2, 01.3, 01.4 | `evals/01-activity.mjs` (on staging, every change rolled back) |
| 01.5, 01.6 | QA report |
