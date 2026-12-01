# Spec 01 · Companies in three groups, health as a checklist

**Feature:** feat-009 · Customer health groups (Bryan's document, item 1) · **Status:** Draft

## What this covers

Super admin → Customer Management → Health. Rental companies split into Fully operational, Incomplete
and Trial stage, an At risk list, 30/60/90-day numbers, and an instant email to the team for every new
signup. The existing 0–100 score stays underneath, unchanged.

## Behaviour

- **01.1** Health is a checklist of six items: site published (at least one website page published), at least one car, Stripe connected (the same rule as the score), Bonzah form sent, a booking created in the last 30 days, a login in the last 14 days. A company shows "n/6" with a tick or cross per item.
- **01.2** A company on its free trial is in **Trial stage**. Otherwise, one with all four setup items (site, car, Stripe, Bonzah) is **Fully operational**, and one missing any of them is **Incomplete**.
- **01.3** Incomplete shows exactly what is missing, in plain words: "Website not published", "No cars added", "Stripe not connected", "Bonzah form not sent".
- **01.4** Fully operational shows days since the last rental, the longest and average gap between rentals (the time since the last rental counts as a gap), days since the last login, and rentals in the last 30, 60 and 90 days. Rentals are read for 180 days: older than that reads "over 180 days".
- **01.5** At risk (paying companies only): due to pay within 7 days with no booking in 30 days, no login for 14 days, the last payment failed, or a cancellation is scheduled. Each reason is shown.
- **01.6** The cards above the tabs show bookings in the last 30, 60 and 90 days across companies past their trial (Fully operational and Incomplete), and how many of them had a booking in each period.
- **01.7** Trial stage lists everyone on a trial plus everyone who created an account but stopped at the card step: name, email, phone, business, city and state, fleet size, how they heard about us, plan, card added, trial end, days left (never negative), onboarding call booked (with the date, not counting a cancelled call), and whether they saw the exit offer.
- **01.8** Test companies and inactive companies are left out, as on the score.
- **01.9** Every new signup that starts a trial sends one email to the team list `ONBOARDING_CALL_NOTIFY_EMAILS` (the list Bryan's call notices already use): name, email, phone, business, city and state, fleet size, heard about us, plan and portal link. A failure to send never stops the signup.

## Worked examples

Today is 1 Dec 2026, 12:00 UTC.

| # | Case | Group | Checklist | Notes |
|---|---|---|---|---|
| 1 | Paid, site, 3 cars, Stripe, Bonzah, rental 2 days ago, login today | operational | 6/6 | not at risk |
| 2 | Paid, all setup, no rental for 45 days, login 20 days ago | operational | 4/6 | at risk: no login for 20 days |
| 3 | Paid, Stripe connected, Bonzah not sent, no site | incomplete | 2/6+ | missing: site, Bonzah |
| 4 | Trialing, nothing set up | trial | 0/6 | never at risk |
| 5 | Paid, all setup, pays in 5 days, no booking in 30 days | operational | 5/6 | at risk: "Pays in 5 days with no booking in 30 days" |
| 6 | Rentals on 1, 11 and 31 Oct; today 1 Dec | — | — | gaps 10 and 20, since last 31: longest 31, average 15 |
| 7 | Trial ends yesterday | trial | — | days left 0 |

## Database

No change. Reads `tenants`, `vehicles`, `cms_pages` (status published), `rentals`, `audit_logs`
(login_success), `tenant_subscriptions`, `tenant_subscription_invoices`,
`bonzah_onboarding_submissions`, `tenant_onboarding_calls`, and the existing `admin_signups()` RPC.

## Functions

`signup-provision`: after the welcome email, the new-signup notice (01.9).

## Screens

`apps/admin/components/admin/customer-management/health-groups-tab.tsx` above the existing score in
the Health section. Rules in `apps/admin/lib/customer-health/groups.ts`; loader
`loadGroupedTenants()` in `load.ts`.

## Proof

| Statement | Proved by |
|---|---|
| 01.1 to 01.6, worked examples 1 to 7 | `evals/01-groups.test.ts` (Vitest) |
| 01.7, 01.8 on screen, 01.9 email received | QA report |

## Not in this spec

Portal activity tracking (item 10) will sharpen "login" and add "site published" events; today the
login comes from `audit_logs` and the site from published pages.
