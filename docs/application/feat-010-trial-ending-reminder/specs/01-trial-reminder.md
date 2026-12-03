# Spec 01 · The trial-ending reminder

**Feature:** feat-010 · Trial-ending reminder (Bryan's document, item 8) · **Status:** Draft

## What this covers

The card step promises "We'll email you 3 days before your trial ends". The renewal countdown
(customer-management-run, every 30 seconds) already emailed trials 3, 2 and 1 days before the first
charge, but with payment wording. A company on its trial now gets trial wording, with how to change
plan or cancel.

## Behaviour

- **01.1** A company whose subscription is trialing gets only the steps marked `on_trial` (and any step with no condition).
- **01.2** A company past its trial gets only the steps marked `not_on_trial` (the existing payment reminders).
- **01.3** Nobody gets both wordings for the same payment.
- **01.4** The trial email says when the trial ends, the plan, the price per interval, that the card is charged automatically on that date, and links to the portal's Subscription page (`{{billing_url}}`) to change plan or cancel. Replies go to support@drive-247.com.
- **01.5** Three trial emails, 3, 2 and 1 days before the trial ends. As today, only the latest due one is sent, so a company that comes in late gets one, not three.
- **01.7** A trial with no card (feat-021 "Skip for now") gets none of these: they say the card will be charged. That company gets feat-021's "Add card" emails instead.
- **01.6** New variables for every email: `{{trial_end_date}}` and `{{billing_url}}`. Super admin → Customer Management → Automation shows them, and explains the two new conditions.

## Database

Migration `20261201120000_trial_ending_reminder.sql`: the `send_if` check allows `on_trial` and
`not_on_trial`; the three payment reminders become `not_on_trial`; three trial steps are added. On
staging there were no payment reminder rows; on production there are.

## Functions

`customer-management-run`: `renewalStepsFor()` from `_shared/renewal-steps.ts` picks the steps by the
subscription status; the two new variables.

## Proof

| Statement | Proved by |
|---|---|
| 01.1 to 01.5 | `evals/01-trial-reminder.test.ts` (Vitest) |
| 01.4 a real email received, 01.6 on screen | QA report |

## Note for the relay

When this reaches production, a company already part-way through a trial countdown can get one trial
email after a payment-worded one. It happens once, only for trials ending in the next three days.
