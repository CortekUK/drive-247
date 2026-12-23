# Spec 08 · Every customer has an account

**Feature:** feat-024 · Customers · **PRD stories:** 1, 6, 7, 19, 20, 21, 22 · **Status:** Built

## What this covers
The login every new customer gets, the emails about it, the email check, the temporary password banner, and what a blocked customer is told. It covers the new portal and the new booking site; companies on the old ones are unchanged.

## Behaviour
- **08.1** When staff add a customer, the customer gets a login linked to them, marked as using a temporary password, with their email already confirmed and no code asked for.
- **08.2** When a customer registers from an invite link they get the same, but the login is marked as needing an email check.
- **08.3** The temporary password is never in an answer from the server or in the email log.
- **08.4** Sending the details again gives a new temporary password only while the customer has not set their own. A login in use keeps its password.
- **08.5** The password of a staff login is never changed, even when a customer has the same email.
- **08.6** A viewer, staff of another company and a visitor cannot send sign-in details.
- **08.7** A customer with no email, or a blocked one, gets no login and no email.
- **08.8** With `onlyIfMissing`, a customer who has a login gets nothing.
- **08.9** The blocked email goes only to a customer blocked in the last ten minutes.
- **08.10** A temporary password has at least 12 characters, letters and numbers, and no two are the same.
- **08.11** Add Customer has four steps. Address is on the fourth, and email is required.
- **08.12** A login marked as needing an email check gets a window over the customer portal that asks for the emailed code. It cannot be closed, and it comes back every time until a code, Google or a password reset proves the address. The code boxes, the check on the last digit and the 60 second wait before a new code are the same as a new company's window after signup.
- **08.13** While the password is temporary, every page of the customer portal has a line that opens the change-password window over that page. The window asks for the new password, then the emailed code, and looks like the operator portal's. Settings opens the same window. The line goes when a password is saved.
- **08.14** Guest and Authenticated are nowhere in the new portal's Customers.
- **08.15** A blocked customer who signs in is told the company restricted their account, that they were emailed, and the company's contact email. The staff's reason is in neither the page nor the email.
- **08.16** Someone who books on the website gets their login after paying, by the emailed code. They have no temporary password; a line they can close offers to set one.
- **08.17** Existing customers and imported ones are not emailed. Send sign-in details on their page does it one at a time.
- **08.18** The title of that code email is "123456 is your one-time account verification code". Other code emails keep their titles.
- **08.19** While the customer portal checks who is signed in, and while an invite link opens or its account is made, the customer sees the Drive247 logo loader. A company still on v1, on its v2 link, sees the ring without the logo.

## Worked examples
None.

## Database
No table changes. Two marks live on the login: `user_metadata.temporary_password`, which only shows the banner, and `app_metadata.email_check`, which only the server can change.

## Functions
- `_shared/customer-login.ts`: the one place that makes the login and sends both emails.
- `_shared/customer-email.ts`: how both emails look: plain text on white, one button in the company's colour, and the owner's name, email and phone at the end.
- `customer-login` (JWT): `{ action: "send", customerId, onlyIfMissing? }` for staff who may edit customers; `{ action: "blocked", customerId }` for staff who may block. Returns `{ sent, to?, reason? }`; 403 for a customer that is not theirs or does not exist.
- `submit-customer-registration`: does the same at the end of an invite, and returns `signInEmailed`.
- `custom-auth-email`: puts the code in the title when the login still needs its email check.
- Booking site `POST /api/booking/account` with `email-checked`: clears the email check, only for a session that proved the inbox.

## Screens
- Portal: `customers-v2/customer-form-dialog-v2.tsx`, `blocked-ids-dialog.tsx` (All and Blocked), `customer-detail/section-account.tsx`.
- Booking: `components/logo-loader.tsx`, `portal-v2/email-check.tsx`, `portal-v2/password-banner.tsx`, `auth-v2/login-v2.tsx`, `site-v2/register/invite-registration.tsx`.

## Money and safety
No money. The password is made on the server and only ever emailed. A login somebody uses is never taken over (08.4, 08.5).

## Proof
| Statement | Proved by |
|---|---|
| 08.1 – 08.10 | `evals/08-customer-accounts.mjs` |
| 08.11 – 08.19 | QA report C1 – C8 (screens and received emails) |

## Not in this spec
Signing up on the website by hand, Google sign-in, and the old portal and booking sites.
