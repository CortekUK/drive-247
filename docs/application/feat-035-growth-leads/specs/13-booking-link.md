# Spec 13 · Turning a lead into a booking

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 18, 22 · **Status:** Built

## What this covers
The Create-booking button, the card moving to Booked by itself when the rental is made, the
link to the rental, and recording the Demo report-back. Part 4.

## Behaviour
- 13.1 Linking a booking moves the card to Booked and stores the rental id; it records a `booked` event.
- 13.2 A booked lead is recorded for report-back only when that source's Demo switch is on; nothing
  is ever sent to the ad platform (demo only).
- 13.3 The Create-booking button opens New Rental carrying the lead; the rental's `growth_lead_id`
  makes the DB move the card. (QA — the page flow)
- 13.4 Moving to Booked cancels any queued follow-ups (via the stage-change trigger).
- 13.5 The person's name, phone and email ride along as prefill params for the New Rental screen. (QA — prefill wiring is a known gap)

## Database
`rentals.growth_lead_id` (nullable FK), `growth_report_back`, `growth_link_booking(lead, rental)`
SECURITY DEFINER, trigger `growth_rental_booked` on `rentals` (fires only when `growth_lead_id`
is set, never breaks rental creation). Migration `20261225160000_growth_leads_part4.sql`.

## Functions
None new (edge). The link is a DB trigger.

## Screens
`lead-dialog.tsx` Create-booking button → `/rentals/new?growth_lead=…`; New Rental page adds
`growth_lead_id` to its insert payload.

## Money and safety
Creating the booking does not change any price or take any payment (the New Rental screen does
that as normal). The trigger is exception-safe so a growth failure never blocks a rental.

## Proof
| Statement | Proved by |
|---|---|
| 13.1, 13.2, 13.4 (move cancels — see 10.3) | `evals/07-automations-backend.mjs` |
| 13.3, 13.5 | QA report (the New Rental flow and prefill) |

## Not in this spec
Intake (07); the follow-up engine (10).
