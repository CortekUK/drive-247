# Spec 10 · The simpler customer page

**Feature:** feat-024 · Customers · **PRD stories:** 3, 4, 5, 7, 8, 9, 22, 24 · **Status:** Built

## What this covers
The page of one customer in the portal. Asked for by Ghulam on 24 Dec 2026 ("it should be very simplified"). It replaces eleven sections in a side menu of their own, and the "At a glance" column, with one page and three tabs. The checks on what may be saved (spec 02), the money sums (spec 04) and blocking (spec 07) are unchanged.

## Behaviour
- **10.1** The portal's normal side menu and top bar stay on screen on a customer's page. There is no section menu and no right-hand column.
- **10.2** The page has three tabs: Details, Rentals and Money. It opens on Details.
- **10.3** The top is the same on every tab: a back arrow to Customers, the name, one status, and the ⋯ menu.
- **10.4** The status is a button. For someone never checked, or whose link is out, it opens the Verify window when staff may edit customers. For anyone else it opens the Verification window with the result and photos.
- **10.5** A coloured line shows under the name only when something is wrong. Red: blocked (with the reason), an ID of theirs is on Blocked IDs, rejected (with the reason), license expired (with the date). Yellow: the check left a warning, the account is inactive, money is owed.
- **10.6** The owed line is the same number as the Money tab and the list, and is not shown to a manager without Payments.
- **10.7** Details shows Contact (email, phone, born, address) and License (number, state, expires) as plain text, side by side on a computer and one under the other on a phone. An empty one says "Not added".
- **10.8** Edit opens a window with those fields. Nothing is saved until Save. A value that breaks a rule of spec 02 keeps the window open and says why. Cancel changes nothing.
- **10.9** Files (n) and More details start closed. More details holds the emergency contact, the company, gig driver with its proof, and the text message permission.
- **10.10** Turning text messages on saves today's date as the proof of permission; turning it off clears it.
- **10.11** Rentals is one table: car, dates, status, total. A row opens the rental. The staff rating is under it, closed, and only when there is one.
- **10.12** Money shows what they owe first, then every charge and payment with the balance, newest first; payment requests only when there are any; then fines. A manager without Payments sees no amounts there, and is told so. Fine amounts show with Payments or Fines access.
- **10.13** The ⋯ menu has Send sign-in details, Activity, Change status, Block (or Unblock) customer and Delete customer. Staff who may only look see Activity alone. Someone with Blocked Customers access also sees Block. Activity is a plain list of what happened, newest first. A window opens over the tab it was opened from.
- **10.14** Every address the page ever had still opens the place its content moved to. One nobody knows opens Details.
- **10.15** Someone with rentals cannot be deleted. The window says so and offers Set to Inactive.
- **10.16** Timezone, WhatsApp permission and "Other ID" are no longer on the page. What was saved stays saved.
- **10.17** Add New Fine is three steps: who and what, amount and dates, notes and files. Next checks its own step and says what is missing. The fine is saved only by Create Fine on the last step.
- **10.18** On a phone the customers list, and the Rentals, Money and Fines tables on a customer's page, fit the screen without scrolling sideways: the email, the dates, or the car sit under the first column, and the ID check, status, amount and balance stay in view.
- **10.19** On a phone every amount on the Statement can be read, Outstanding included.
- **10.20** On a phone the buttons of Collect Payment, Invite link and Statement are one per row.

## Worked examples
None. The sums are spec 04's.

## Database
None.

## Functions
None. `customer-view.ts` (`readCustomerView`, `customerHref`) is the one place that knows the page's addresses.

## Screens
Portal, `/customers/[id]`, for companies on the new Customers. In `components/customers-v2/customer-detail/`: `customer-detail-v2.tsx` (the page), `customer-head.tsx`, `customer-menu.tsx`, `customer-windows.tsx`, `edit-window.tsx`, `tab-details.tsx`, `customer-files.tsx`, `tab-rentals.tsx`, `tab-money.tsx`.

## Money and safety
Collect a payment and Statement are the same windows as before. Add a fine saves the same fine as before. Removing a file and deleting a customer still ask first.

## Proof
| Statement | Proved by |
|---|---|
| 10.2 (the addresses), 10.13 (a window over its tab), 10.14 | `evals/10-simpler-customer-page.test.ts` (Vitest) |
| 10.8 (the rules themselves) | `evals/02-customer-details.test.ts` |
| 10.1 to 10.13, 10.15 to 10.20 | QA report D1 to D8, D11, D12 (a person has to see it) |

## Not in this spec
The renter's own account on the booking site. The list (spec 07). Whether real companies use timezone, WhatsApp or "Other ID": on staging none of 340 customers has one; Ghulam to say.
