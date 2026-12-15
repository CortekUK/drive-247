# feat-024 · Who can read customer data · the plan

Ghulam, 12 Dec 2026: "Nobody can see anyone else's data. Company A sees A's data, company B
sees B's. If that isn't true, it is wrong." He asked Hamza to define what is needed.

## Where it stands (staging, 12 Dec)

377 tables. 149 are open in some way:

| | Tables |
|---|---|
| Row security switched off | 60 |
| Row security on, but a rule lets anyone in, no login | 22 |
| Row security on, but any logged-in person gets in (a renter of another company too) | 67 |

The open rules sit beside correct ones (staff limited to their own company, a renter to their
own records), and Postgres lets a request through if any one rule allows it. So the fix is
mostly to remove the open rules, once nothing depends on them.

What depends on them is the public booking site. Its three checkouts (old site and custom
site, Northwind v1, Northwind v2), the booking result pages, the ID check pages and a new
renter's first login all read and write these tables from the visitor's browser with no login.

## Phase 1 · core customer data (this pull request)

**Tables:** customers, rentals, payments, invoices, ledger_entries, identity_verifications,
customer_users, rental_extras_selections, and the two blocklists the checkout reads
(blocked_identities, global_blacklist).

**After phase 1:**

1. A visitor with no login reads and writes none of these tables directly.
2. A logged-in renter reads and changes only their own rows.
3. A company's staff read and change only their own company's rows; the super admin all.
4. The booking site's public pages do what they do today, through the booking site's own
   server, which sets the company from the site address (never from the browser), allows only
   the specific reads and writes a booking needs, and returns only the columns the page uses.
5. Car availability comes from a database function that returns booked date ranges, with no
   customer in them.
6. The three customer buckets (customer-documents, customer-photos, gig-driver-images) are
   private; pages show files through short-lived signed links.

**How it is proved:** feat-024 evals 01.1–01.6 and 02.9, plus a booking made through every
checkout on ray2, the result pages, an ID check from a phone, and a new renter signing up.

## Later phases (not in this pull request)

- **Phase 2 · money and documents:** fines, fine files, insurance policies and documents,
  installment plans, agreements, handover photos and key handovers.
- **Phase 3 · messages and notifications:** chat messages, customer notifications, email and
  reminder logs, contact requests.
- **Phase 4 · company setup:** promo codes, pickup and delivery locations, extras, CMS pages,
  templates, settings, manager permissions, subscriptions.
- **Phase 5 · leftovers:** the `_backfill_*`, `_recover_*`, `zz_*` copy tables (drop or lock).

Each phase: list the open rules, find what depends on them, move that to the server, remove
the rules, prove it.

## Order of release (phase 1)

Closing the tables breaks any booking site still running the old code: new bookings, renter
signup and the result pages stop working there. So the order is fixed, on staging and again on
production:

1. `20261212100000_public_vehicle_rentals.sql` and `20261212105000_customer_data_helpers.sql`.
   They only add functions. Both are on staging since 12 Dec.
2. The edge functions `process-ai-verification` and `trax-id-rescan-v2`, one at a time.
   They work with the files open or private.
3. The booking site and portal of this branch.
4. `20261212110000_close_customer_data.sql`, once every site on that database has step 3.
   On staging that means `staging`, `ray1`, `ray2` and `ray3`.

To undo step 4: `ROLLBACK_20261212110000_close_customer_data.sql.txt`. It was written from
staging's rules; take a fresh copy from production before closing production.

**Tested on 12 Dec without keeping the change** (run on staging inside a transaction that was
undone, with a second company's customer, booking, payment, charge and ID check added):
staff saw only their company's rows, a renter only their own, a visitor none, the super admin
all; the same for photos and gig proofs. The undo file put every rule back exactly.

## Found on the way, for a later phase

- The checkout server accepts the price of extras, the booking amount and the unlimited mileage
  charge from the browser, as the old checkout did. The server should work them out.
- A renter can change any column of their own customer row, such as blocked or ID status.
- `approve_payment`, `block_customer` and similar functions are closed to visitors, but still
  run for any login, without checking the company.
- `user_can_access_rental` trusts a company id the user can edit on their own login.

## Checked on 12 Dec, with the tables still open

| What | Where | Result |
|---|---|---|
| Both edge functions deployed and running | staging | Yes. The staff re-scan was not run: the staging staff password no longer works |
| The booking server's refusals | ray2 | Right |
| Car and extras availability | ray2, compared with the old code on staging | Same for the dates and places tried |
| Logged-in renter, up to "Your details" | ray2 | Works, $305.40 |
| Visitor with no login: book, pay (Stripe test card), reach the documents page | localhost, same commit | Works. Charges 174 + 17.40 + 20 + 35 + 35 + 24 = $305.40 |
| Renter portal: rentals, one rental, finances, insurances, gig proof upload and display | ray2 | Works, the picture opens through a signed link |
| Extension request: own booking only, later date only | staging, undone | Right |
| Staff portal: customers and rentals pages | ray2, a test company with no customers | Open |

Still to do: card payment on ray2 by hand, the older site designs, an ID check from a phone, a new
renter's sign-up, an invite link, and a staff look at a customer with photos and documents. All of
it again after the tables are closed.

## Ghulam's answers, edge cases (12 Dec)

| Found | Now |
|---|---|
| Anyone, with no login, could add, change or delete any company's car photos (rows and files) | Only that car's staff with edit access. Looking is still open to visitors |
| Staff could save an expense on another company's car | Refused |
| Ops and view-only staff could change a car's weekend and holiday prices outside the screen | Refused, the same people as the normal rates |
| View-only staff could add expenses outside the screen | Refused |
| Any staff member could set a car's price for one day | Refused, the same people as the normal rates; the Extras & surcharges screen is locked for ops |
| Anyone, with no login, could add, change or delete any company's extras and prices | Only the company's owner, admin, ops, or a manager with the Extras permission |
| Any staff member could set an extra's price on a car | Refused for ops and view-only staff; the pricing calendar and older vehicle page are view-only for them |
| Invite sign-up copied the licence number and birth date from a failed or unfinished check | Only from a passed one |
| The older ID check copied a blocked licence onto the customer, and every result onto an extra driver | Only from a passed one |
| Agreements printed the number a failed check read | The last passed check only |

`20261212120000_car_prices_expenses_photos.sql` is on staging since 12 Dec; its ROLLBACK file puts the
old rules back. Functions on staging: submit-customer-registration, process-ai-verification,
create-boldsign-document. On production they go together with that migration.

Open: any staff member can change the company-wide holiday surcharge (`tenant_holidays`). Ghulam to say
whether that is admin only. The database accepts a car with a purchase cost of 0; only the forms refuse it.

`20261212130000_car_day_prices.sql` (the single-day price) is on staging since 12 Dec, with its own ROLLBACK file.

New companies had no expense categories, so they could not save a car expense. Fixed separately:
`20261212140000_expense_categories_for_new_companies.sql`, branch `hamza/feat-022/expense-categories`.

`20261212150000_extras_prices.sql` (extras) is on staging since 12 Dec, with its own ROLLBACK file.

14 report views (profit per car, payments, rentals, customer statements and others) answered visitors with
no login. `20261212160000_close_reports.sql` closes 13 of them to visitors, on staging since 12 Dec, with its
own ROLLBACK file. Profit is now limited to the company. The customer, payment and rental reports still answer
any login, renters included, until `20261212110000` closes the tables behind them. `rental_extension_totals`
waits for that file too, because the booking site reads it.

## Sign-up opened an existing customer's record

Anyone could sign up with a guest's or invited customer's email, choose a password, and open that person's
record. No code was asked. Proved four ways on 12 Dec: the sign-up itself, another customer's id sent with
it, signing up at a second company then signing in at the first, and the Google join with a password login.

Now a login is joined to an existing customer only when the session proves the email (a code from the inbox,
Google or Apple). Sign-up asks for a six-digit code when the company already knows the email; a brand-new
person signs up as before. The typed password is set only after the code, which also ends any session a
stranger had. Invite sign-up with a passed check now fills both verified columns.

The code email carries the name of the company whose site asked for it (`custom-auth-email`, on staging).

Changed: `customer-signup`, `customer-google-link`, `submit-customer-registration`, the booking server's
`account` route, the sign-up pages. **The three functions are on staging and the pages on ray2 since 12 Dec.** The function and the pages
go together: an older page shows "Something went wrong" to a person whose email the company already knows.

Still open:
- A signed-in browser can write `customer_users` itself (proved), which gets round all of this. The sites on
  `main` still do that write, so the lock has to wait for this code to be released, with the customer tables.
- Someone who signs up first with an email nobody has used is never asked for a code. If its owner later
  books as a guest, that booking lands in the stranger's account. Asking everyone for a code closes it.
