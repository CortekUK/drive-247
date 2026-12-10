# Spec 06 · Links and names a renter sees

**Feature:** feat-024 · Customers · **PRD stories:** 5, 6, 14 · **Status:** Draft

## What this covers
The links staff send to a renter (invite, Verify), the company name on what a renter sees, and the pickup place on a booking.

## Behaviour
- **06.1** An invite link made on a site opens the company's booking site on that same environment: live → `https://<slug>.drive-247.com`, staging → `https://<slug>.staging.drive-247.com`, a ray site → `https://<slug>.rayN.drive-247.com`, localhost → `http://<slug>.localhost:3000`.
- **06.2** A Verify link follows the same rule as 06.1.
- **06.3** After Send in the Verify dialog, it says the link was sent and to which address.
- **06.4** The renter's sign-in, reset and Pay your balance screens show the company's name and logo, not Drive247's.
- **06.5** The renter's welcome notification names the company.
- **06.6** A renter gets a notification when a payment is recorded.
- **06.7** A booking made with "Collect from us" shows the company's address as Where, not another pickup place.
- **06.8** Typing in the birth-year list on the booking form raises no error.
- **06.9** On a phone, the floating buttons on a rental page cover no text.
- **06.10** Activity shows a rental's real status; an Active rental past its end date shows as overdue, not Completed.

## Worked examples
None.

## Database
None.

## Functions
- `create-customer-invite` and the Verify link builder: take the site's origin from the request, with the same allow rule as spec 03.1.

## Screens
Portal Invite and Verify dialogs, Activity. Booking sign-in, `/forgot-password`, Pay your balance, booking form, rental page.

## Money and safety
None.

## Proof
| Statement | Proved by |
|---|---|
| 06.1 | `evals/06-links-and-names.mjs` |
| 06.2 | QA report (making a Verify link sends a real email) |
| 06.3 – 06.10 | QA report (what a person sees) |

## Not in this spec
The email code flows (spec 03).
