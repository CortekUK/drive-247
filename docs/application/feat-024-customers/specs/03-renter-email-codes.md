# Spec 03 · Email codes for the renter's password and email

**Feature:** feat-024 · Customers · **PRD stories:** 12, 13 · **Status:** Built (03.1 – 03.4, local, not committed)

## What this covers
How a renter's password reset, password change and email change get a 6-digit code by email on every site: live, staging, the ray sites and localhost.

## Behaviour
- **03.1** The return address a renter's code request sends to Supabase is the site the renter is on when that is a `drive-247.com` or `localhost` host; on a company's own domain it is `https://<slug>.drive-247.com`.
- **03.2** Forgot password on `northwind.localhost:3000` and on `northwind.ray2.drive-247.com` emails a 6-digit code, not a link.
- **03.3** Change password in Settings → Account emails a 6-digit code to the renter's address.
- **03.4** Change email emails a 6-digit code to the new address, and after it is typed both the login and the customer record carry the new address.
- **03.5** Changing the email also tells the old address that the email was changed, with no link or code in it.
- **03.6** The time a code lasts is the same in the email and on the page.
- **03.7** A wrong code is refused with "That code didn't work" and changes nothing.

## Worked examples
None.

## Database
None.

## Functions
- `apps/booking/src/northwind-site/lib/otp-redirect.ts` (new): `otpRedirectOrigin(slug)`. Used by `customer-auth-store.ts` (`resetPassword`) and `account-flows.tsx` (`codeRedirect`).
- `custom-auth-email`: sends the code when `?otp=1` arrives; for 03.5 also sends a notice to the current address on `email_change`; for 03.6 says the same lifetime as the page.

## Screens
Booking `/forgot-password`; `portal-v2/settings?section=account` Password and Email rows.

## Money and safety
No money. A code proves the renter holds the inbox; nothing changes without it.

## Proof
| Statement | Proved by |
|---|---|
| 03.1 | `evals/03-renter-email-codes.test.ts` |
| 03.7 | `evals/03-renter-email-codes.mjs` |
| 03.2 – 03.6 | QA report (an email arrives in an inbox) |

## Not in this spec
Staff sign-in and the staff portal's own password flows.
