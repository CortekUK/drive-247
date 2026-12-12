# Spec 01 · Who can read and change a customer

**Feature:** feat-024 · Customers · **PRD stories:** 9, 10, 16 · **Status:** Draft

## What this covers
Who can read a renter's records (details, rentals, payments, ID checks, agreements) and who can change or delete a customer, enforced by the database and the server routes, not only by the screens. It stops at what the screens show; that is in the other specs.

## Behaviour
- **01.1** A visitor with no login (the public key) reads no rows from `customers`.
- **01.2** A visitor with no login reads no rows from `rentals`.
- **01.3** A visitor with no login reads no rows from `payments`.
- **01.4** A visitor with no login reads no rows from `identity_verifications`.
- **01.5** A head admin of one company reads their own company's customers and none of another company's.
- **01.6** A renter signed in on the booking site reads their own customer row and rentals, and no other renter's.
- **01.7** A viewer cannot change a customer: an update sent as the viewer changes nothing.
- **01.8** A manager whose Customers access is view-only cannot change a customer.
- **01.9** A head admin, admin, ops user or manager with Customers edit access can change a customer of their own company.
- **01.10** Deleting a customer who has any rental is refused by the database, and their rentals, payments and ledger are untouched.
- **01.11** Deleting a customer with no rentals still works.
- **01.12** `POST /api/esign/view` on the booking site refuses a request with no login (401) and returns no document.
- **01.13** `POST /api/esign/view` refuses a signed-in renter asking for another renter's agreement (403 or 404) and returns no document.
- **01.14** `POST /api/esign/view` returns the renter's own agreement to them.

## Worked examples
None.

## Database
Migration `supabase/migrations/20261211100000_customers_privacy.sql`, applied to staging as a whole file:
- Row-level security on for `customers`, `rentals`, `payments`, `identity_verifications`, with policies:
  - staff: `tenant_id = get_user_tenant_id()` for select; insert/update only when the user's role is `head_admin`, `admin`, `ops`, or `manager` with `manager_permissions` `customers` = `editor`; super admins bypass through `is_super_admin()`.
  - renters: select their own rows through `customer_users.auth_user_id = auth.uid()`.
  - `anon`: no access.
- `rentals.customer_id` and `payments.customer_id` foreign keys changed from `on delete cascade` to `on delete restrict`; `ledger_entries.customer_id` likewise.
- Grants stated for `anon`, `authenticated`, `service_role`.

Needs Ghulam's go-ahead first: RLS on these tables touches every app, and he has kept it off on purpose elsewhere.

## Functions
- `apps/booking/src/app/api/esign/view/route.ts`: reads the caller's session; with none, 401. Looks up the agreement's rental and checks the rental's customer is linked to the caller in `customer_users`; otherwise 404. Only then uses the server key to fetch the PDF.
- `apps/booking/src/app/api/esign/sign/route.ts`: the same ownership check.

## Screens
None.

## Money and safety
Exposes no money. Closes the exposure of every renter's name, contact details, licence, payments and signed agreement to anyone holding the public key.

## Proof
| Statement | Proved by |
|---|---|
| 01.1 – 01.11 | `evals/01-privacy-and-permissions.mjs` |
| 01.12 – 01.14 | `evals/01-privacy-and-permissions.mjs` (calls the route on the local booking app, `EVAL_BOOKING_URL`, default `http://localhost:3000`) |

## Not in this spec
What each role sees on screen (already correct, checked by hand on 10 December 2026). Storage buckets (spec 02, 02.9).
