# Spec 02 · The bill and the plan

**Feature:** feat-033 · Split payments, one kind of rental, and v2 links · **PRD stories:** 1, 2, 5, 9, 10, 14 to 17, 19 to 22 · **Status:** Built

## What this covers
What is stored for a rental made the v2 way, how its bill is written, and the database functions that move it on. The sums are spec 01. Taking money by itself is spec 03.

## Behaviour
- 02.1 The ledger only ever holds what has been BILLED. At booking it gets part 1 and every one-off cost. Each later part waits in `rental_split_payments` and goes on the ledger when it is billed. So "what the rental owes" is read exactly as before.
- 02.2 `v2_bill_rental` writes a new booking's bill and plan in one transaction: part 1's Rental and Tax charges, the one-off charges from the invoice (Service Fee, Insurance, Delivery Fee, Collection Fee, Extras, and Security Deposit when the company charges deposits), one `rental_payment_plans` row, and one `rental_split_payments` row per part (part 1 `billed`, the rest `scheduled`).
- 02.3 It refuses a plan whose parts are not in order, not back to back from the rental's pickup day to its return day, or do not add up to the invoice's rental price and tax within half a cent. Nothing is written.
- 02.4 It refuses a rental that is not Pending and unpaid, that already has a plan, or that already has a received payment.
- 02.5 It first removes the charges an old v1 rule gives any rental of a month or more (one "Rental" charge of the whole total per month). Without this a 90-day v2 booking was billed three times its total and could not be paid.
- 02.6 A rental paid at once also gets a plan row, with one part and no split. A row in `rental_payment_plans` is what marks a rental as made in v2.
- 02.7 The plan starts as `draft`. It becomes `active` when the rental's `payment_status` becomes `fulfilled` (trigger `trg_v2_plan_follow_rental`).
- 02.8 A booking made with `pay_way = 'link'` gets `hold_expires_at` 24 hours after it is written.
- 02.9 `v2_bill_split_payment` bills one waiting part: a Rental (or Extension Rental) charge and its Tax (or Extension Tax) charge, due on its day, or today when it is billed early. It is refused when the plan is not `active`, the rental is not Pending or Active, the part is cancelled, or an earlier part is still waiting. Billing a part twice bills it once.
- 02.10 When the rental becomes Closed, Cancelled or Rejected, every part still `scheduled` becomes `cancelled`, the plan becomes `ended`, and an open request to stay longer is withdrawn. Parts already billed are left as they are.
- 02.11 When part 1's Rental charge is deleted (the rental was re-priced before paying), the plan becomes `void` and its waiting parts are cancelled, so the rental is billed all at once from the invoice and no part is ever billed on top.
- 02.12 `v2_request_extension` records a request for a later return day. Only for a Pending or Active rental and a day after the current return day. An earlier open request is withdrawn first.
- 02.13 `v2_extend_rental` moves the return day and adds the new parts (`kind = 'extension'`). It is refused when the parts are not back to back from the old return day to the new one, when the plan is still `draft`, or when the car is already booked for the new days (the rental's own overlap rule). A part whose day has come is billed at once.
- 02.14 `v2_charge_late_days(rental, days)` adds only the days not already added, at the plan's daily price, with tax at the rental's rate, as Extension Rental and Extension Tax charges. Only for an Active rental. `late_days_charged` then holds the days added.
- 02.15 A rental made before this feature gets its plan the first time one is needed (`v2_ensure_plan`). A rental that renews by itself, or that has v1 extensions, is refused: "Manage it there."
- 02.16 Who may: the service role; staff of the rental's company who are not view-only; a super admin. A renter may only bill their own next part early, ask to stay longer, and answer the end question. Anyone else is told the rental does not exist.
- 02.17 Plans, parts and requests are read by the company's staff and by the renter whose rental it is. They are written only by these functions. The two settings are readable by everyone and written by the company's staff who are not view-only.
- 02.18 The two triggers do nothing for a rental with no plan, and a failure inside one never fails the write it rides on.
- 02.19 A rental made before this feature has no row for its booking, so its first row is extra days. Its plan counts as intact (`v2_plan_intact`) and the extra days are billed on their day. Migration `20261219160000_extra_days_on_an_older_rental.sql`.

## Worked examples
A 90-day booking on staging (rolled back), invoice: rental 5,400.00, tax 445.50, service fee 25.00, delivery 50.00, collection 50.00.

| Step | Ledger charges | Owed |
|---|---|---|
| The rental is saved (old rule) | Rental 5,970.50 × 3 | 17,911.50 |
| `v2_bill_rental`, every 30 | Rental 1,800.00 · Tax 148.50 · Service Fee 25.00 · Delivery Fee 50.00 · Collection Fee 50.00 | 2,073.50 |
| Part 2 billed | + Rental 1,800.00 · Tax 148.50 | 4,022.00 |
| 2 late days at 60.00 | + Extension Rental 120.00 · Extension Tax 9.90 | |
| 1 more late day | + Extension Rental 60.00 · Extension Tax 4.95 | |

## Database
Migration `supabase/migrations/20261218120000_split_payments.sql`. New tables only; no column is added to `rentals` or `tenants`.

- `tenant_payment_settings` (tenant_id PK, split_payments_enabled default false, split_every_days default 30, 1 to 365).
- `rental_payment_plans` (rental_id PK; status draft/active/ended/void; split_every_days; total_days; rental_total; tax_total; daily_rate; first_payment_total; pay_way; hold_expires_at; hold_released_at; end_asked_week_at; end_asked_day_at; end_answer; end_company_told_at; late_notified_at; late_days_charged).
- `rental_split_payments` (rental_id + seq unique; kind; period_start; period_end; charge_on; label; rental_amount; tax_amount; total_amount; status scheduled/billed/cancelled; rental_charge_id; tax_charge_id; attempts; last_attempt_at; last_error; link_sent_at; stopped_at).
- `rental_extension_requests` (status pending/approved/declined/withdrawn; asked_by customer/staff).
- View `rental_split_payments_view` (security invoker): each part with `remaining_amount` from its two charges and `state`: cancelled, scheduled, paid, failed (tried, refused, still owed) or due.
- Triggers: `trg_v2_plan_follow_rental` on `rentals` (after update of status, payment_status); `trg_v2_plan_follow_ledger_delete` on `ledger_entries` (after delete).
- Scheduled job `split-payments-run`, every hour at :07.

## Functions
SQL: `v2_bill_rental`, `v2_bill_split_payment`, `v2_request_extension`, `v2_answer_end`, `v2_extend_rental`, `v2_decline_extension`, `v2_charge_late_days`, and the helpers `v2_is_service`, `v2_is_staff_of`, `v2_is_any_staff_of`, `v2_is_renter_of`, `v2_plan_intact`, `v2_void_plan`, `v2_ensure_plan`, `v2_bill_split_row`.

App: `apps/booking/src/northwind-site/lib/booking/create-booking.ts` calls `v2_bill_rental` in place of `generate_first_charge_for_rental`, and treats a draft billed another way (split or not, days, way of paying) as a different booking. `apps/booking/src/app/api/booking/create/route.ts` replaces a visitor's split with the company's own setting, or none.

Edge: `split-payments` (JWT on). Body `{ action, ... }`: `take`, `late`, `extend`, `decline` (staff); `pay-early`, `ask-extension`, `answer` (the renter, or staff). The database functions are called as the person who pressed, so both layers check who is asking.

## Screens
None (spec 04).

## Money and safety
The parts are checked against the invoice before anything is written. Later parts are billed from stored amounts, never from a screen. A part is billed once however often it is asked for. Late days are counted against what is already on the bill. Nothing here cancels a rental.

## Proof
| Statement | Proved by |
|---|---|
| 02.1 to 02.14, 02.18 | Walked on staging on 18 Dec 2026 inside a transaction that was rolled back, and on four real test bookings (R-4a142b, R-ed2997, R-e892b2, R-fca0e2). An eval script is still to be written. |
| 02.15, 02.17 | QA report |
| 02.16 | Walked on staging 18 Dec 2026: a view-only member, another company's admin and another renter were each refused. QA report. |

## Not in this spec
The sums: spec 01. What happens by itself each hour: spec 03.
