# Spec 13 · Verified once: licence details, skipping the check, and an expired licence

**Feature:** feat-003 · Driver verification, part 1 · **PRD stories:** 23, 24, 25 · **Status:** Draft

## What this covers

Three rules added on 30 Nov 2026, for the v2 screens only (Northwind, where the new verification is on):
the details read off the licence are kept on the customer; a customer who is verified with a licence still
valid does not check again when booking; and a licence that has expired, or has no expiry on file, means
checking again. The same rule decides on the portal's rental screen and on the booking site.

## Behaviour

- **13.1** When a check reads the licence, the customer keeps: the name as printed on it (`licence_name`), the licence number (`license_number`), the expiry date (`licence_expiry_date`) and the issue date (`licence_issue_date`), alongside the date of birth, state and address already kept (spec 07.25).
- **13.2** A field the check could not read is left as it was; a check never blanks a saved value. A failed check saves nothing (spec 07.26), because the licence may not be the customer's.
- **13.3** One rule, `verificationStanding(status, expiry, onDay)` in `_shared/verification/standing.ts` (the portal keeps a byte-for-byte copy), answers: `verified` (skip the check), `licence_expired`, `expiry_unknown`, `under_review`, `in_progress`, `failed` or `not_verified`, with one plain sentence. Only `verified` may skip.
- **13.4** `verified` means status Verified and an expiry date on or after the day asked about (today). The booking site's identity step then shows "Verified" with "Your licence is already verified with <company>. There is nothing to do on this step." and the renter goes straight to the insurance step.
- **13.5** Status Verified with an expiry before today is `licence_expired`; with no expiry on file it is `expiry_unknown`. Both count as not verified for a new booking: the booking site asks for the check again ("The licence I have on file for you has expired. Please check your current licence."), and the new check takes fresh photos of the licence.
- **13.6** Needs a look is `under_review`: on the booking site the renter's part is done (they are not asked again); on the portal the rental waits for staff, as for any customer who is not verified.
- **13.7** For Northwind the booking site's identity step follows only this rule. An old photo upload (`booking_document_links.identity_status`) no longer counts.
- **13.8** The portal's v2 rental screen uses the same rule: a customer who is `verified` shows "Verified. The licence is valid until <date>." and the rental can be created; anyone else shows the rule's sentence and Verify (or Remind) right there, which opens the new Verify dialog. The rental cannot be created until then, except through the company's existing manual verification or waiver (unchanged).
- **13.9** While a check is out, the rental screen looks again every 10 seconds, so it moves on by itself when the renter finishes.
- **13.10** The customer's Licence & driving section shows "Name on licence", "Issued" and "Expires" read off the licence.

## Worked examples

Today is 30 Nov 2026.

| # | Status | Expiry on file | Standing | Skip? |
|---|---|---|---|---|
| 1 | verified | 2029-05-01 | verified | yes |
| 2 | verified | 2026-11-30 | verified (valid through today) | yes |
| 3 | verified | 2026-11-29 | licence_expired | no |
| 4 | verified | none | expiry_unknown | no |
| 5 | needs_review | 2029-05-01 | under_review | no |
| 6 | in_progress | none | in_progress | no |
| 7 | failed | 2029-05-01 | failed | no |
| 8 | not_verified | 2029-05-01 | not_verified | no |

## Database

Migration `20261130120000_verification_licence_name_issue.sql`: `customers.licence_name text`,
`customers.licence_issue_date date`. Applied to staging on 30 Nov; production needs the same file in a relay.

## Functions

- `_shared/verification/standard.ts` `readDetails`: adds `full_name` (Didit's `full_name`, else first and last) and `issued` (Didit's `date_of_issue`).
- `_shared/verification/store.ts` `finishStandard`: saves them (13.1, 13.2).
- `_shared/verification/booking.ts`: `bookingVerificationState` returns `{ enabled, status, standing, reason }`; `identityStatusFromV2(standing)`.
- `booking-documents-link` `open`: `identityStatus` from the rule only (13.7); `verificationV2.standing` for the page.

## Screens

- Booking site: `site-v2/booking/documents-screen.tsx` (Verified card), `didit-identity-step.tsx` (expired words, "Check my licence again").
- Portal: `rentals-v2/rental-create-v2.tsx` (identity card and the submit check), `rental-verification-notice.tsx` (warnings only there), `customer-detail/section-licence.tsx` (13.10).

## Proof

| Statement | Proved by |
|---|---|
| 13.3, worked examples 1 to 8, and 13.1 for reading the name and issue date | `evals/13-verified-once.test.ts` |
| 13.3 (the portal's copy is the server's), 13.4, 13.5, 13.6, 13.7 on the booking site's function | `evals/13-verified-once.mjs` |
| 13.1 and 13.2 saved from a real licence, 13.8 to 13.10 on screen | QA report (Didit's test mode always returns a passport, which fails, and a failed check saves nothing) |

## Not in this spec

- Watching a licence during a rental (coming soon in the dialog).
- The old photo check for other companies, which is unchanged.
