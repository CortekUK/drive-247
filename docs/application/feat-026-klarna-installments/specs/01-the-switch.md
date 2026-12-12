# Spec 01 · The switch

**Feature:** feat-026 · Installments with Klarna · **PRD stories:** 1, 2, 10 · **Status:** Built, not deployed

## What this covers
Who can offer Klarna, who can turn it on, and the card on the portal's Integrations page. What the customer then sees is spec 02.

## Behaviour
- **01.1** Klarna is on for a company only when all three are true: its slug is in `KLARNA_SLUGS` (today only `northwind`), it is not on Square, and `tenants.klarna_enabled` is true. The column is `not null default false`.
- **01.2** `klarna-switch` refuses a caller who is not signed in (401), and staff of another company (403).
- **01.3** Any active staff member of the company can read the status. Only `head_admin`, `admin` and the super admin can turn it on or off; anyone else gets 403.
- **01.4** `on` is refused with 409 and a reason unless the standing is `ready`. Nothing is saved.
- **01.5** The standing is read from Stripe each time and never stored: `square`, `no_stripe`, `not_available`, or `ready`.
- **01.6** `ready` needs the company's currency to be one Klarna takes in the Stripe account's country, and Stripe to report Klarna as available and on for that account.
- **01.7** `off` always works, also when Stripe cannot be reached.
- **01.8** A company that is not in `KLARNA_SLUGS` gets 404 from the function and no card on its Integrations page.
- **01.9** The card sits after Square in Payments, with Klarna's logo. Opening it shows one sentence, Stripe's fee, and Turn on or Turn off. While it cannot be turned on it shows the reason and no Turn on button.
- **01.10** In super admin, Northwind's Stripe dialog has "Stripe test account": UAE or US. `stripe-test-account` writes `tenants.own_stripe_test_account_id`. No other company has it.
- **01.11** It refuses anyone who is not a super admin (401, 403), any company but Northwind (404), an account that is not one of the two (400), and Northwind outside test mode (409).
- **01.12** Switching to UAE also turns Klarna off. Each switch is written to `audit_logs`.

## Worked examples
None.

## Database
`tenants.klarna_enabled boolean not null default false`, in `20261212200000_tenants_klarna_enabled.sql`.

## Functions
`klarna-switch` `{ tenantId, action: 'status' | 'on' | 'off' }` → `{ enabled, standing }`. Errors: 400 unreadable request, 401, 403, 404 (01.8), 405, 409 (01.4), 500.

`stripe-test-account` `{ tenantId, action: 'status' | 'use', accountId? }` → `{ accounts, current }`. Errors: 01.11, 405, 500.

## Screens
Portal, `/integrations`, card "Installments with Klarna": `_panels/klarna.tsx`.
Super admin, the Northwind company page, Integrations → Stripe Connect: `components/tenants/stripe-test-account.tsx`.

## Money and safety
The browser never writes the switch itself. The tenant comes from the request, so the caller is checked against it before anything is read.

## Proof
| Statement | Proved by |
|---|---|
| 01.1, 01.6 (currency), 01.9 (the words) | `evals/01-the-switch.test.ts` |
| 01.2, 01.3, 01.4, 01.5, 01.7, 01.8, 01.11, 01.12 | `evals/01-the-switch.mjs`, on staging |
| 01.6 (Stripe's answer), 01.9 (the look), 01.10 | QA report: it needs a Stripe account Klarna has approved |

## Not in this spec
Opening Klarna to more companies. That is one line in `_shared/klarna.ts` and the same line in `_panels/klarna.tsx`.
