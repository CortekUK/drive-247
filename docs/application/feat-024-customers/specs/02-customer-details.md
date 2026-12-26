# Spec 02 · What a customer's details may hold

**Feature:** feat-024 · Customers · **PRD stories:** 1, 3, 4, 7, 11 · **Status:** Draft

## What this covers
The checks on a customer's name, phone, birth date, status and documents, wherever they are typed: the portal's Add form and customer page, CSV import, and renter sign-up on the booking site. One set of rules in one file, and the database as the last line.

## Behaviour
- **02.1** A name with no letter in it (empty, only spaces, only digits or symbols) is refused.
- **02.2** A name is stored trimmed: "  Ada  " is stored as "Ada".
- **02.3** A phone with fewer than 7 digits is refused; spaces, dashes, brackets and a leading + do not count as digits.
- **02.4** A birth date before 1 January 1900 is refused.
- **02.5** A birth date after today (the company's timezone) is refused, in the form and in CSV import.
- **02.6** Status Rejected without a reason (empty or only spaces) is refused.
- **02.7** Every document type the Add document list offers saves: Driver's License, Insurance Certificate, Social Security, Address Proof, ID Card/Passport, Other.
- **02.8** A document whose content is not the type its name claims (a Windows program named .pdf, a PDF named .jpg) is refused, both in the portal's Documents and in the renter's gig driver proof.
- **02.9** Customer photos and documents are not readable by a public link; they are served through signed links that expire.
- **02.10** Typing quickly into a field on the customer page keeps every character: the value saved is the value typed. (Since spec 10 it is typed in a window and saved with Save.)
- **02.11** At renter sign-up, a name containing a digit is refused.
- **02.12** The renter's password rule is the same at sign-up, reset and change: at least 12 characters with an upper-case letter and a number.
- **02.13** Blocking a customer says which numbers were added to the blocklist, or that there were none to add.

## Worked examples
None.

## Database
Migration `supabase/migrations/20261211100100_customer_checks.sql`:
- `customers`: check `name ~ '[[:alpha:]]'`; check `date_of_birth is null or date_of_birth between '1900-01-01' and current_date`; check `status <> 'Rejected' or nullif(trim(rejection_reason), '') is not null`. Added `not valid` so existing rows stay; new and changed rows are checked.
- `customer_documents.document_type` accepts the six names in 02.7 (the old UK names mapped to them).
- Buckets `customer-photos`, `customer-documents` and `gig-driver-images` set to private.

## Functions
- `supabase/functions/_shared/customer-rules.ts` (new, pure, no imports): `validName`, `cleanName`, `validPhone`, `validBirthDate(date, today)`, `validRejection(status, reason)`, `validPassword`, `sniffFileType(bytes)`. The portal, the booking site and the import all call these.
- `sniffFileType` reads the first bytes: `%PDF` → pdf, `FF D8 FF` → jpg, `89 50 4E 47` → png, `MZ` → exe.

## Screens
- Portal `customers-v2` Add form, the customer page's Edit windows, Change status and Files (spec 10), Import CSV.
- Booking sign-up, `portal-v2/settings` Account, gig driver page.

## Money and safety
No money. 02.8 and 02.9 keep a program from being stored as a document and keep ID photos off public links.

## Proof
| Statement | Proved by |
|---|---|
| 02.1 – 02.5, 02.11, 02.12, 02.8 (the rule) | `evals/02-customer-details.test.ts` |
| 02.1, 02.4 – 02.7, 02.9 (the database) | `evals/02-customer-details.mjs` |
| 02.8 (upload refused on screen), 02.10, 02.13 | QA report (a person types and uploads) |

## Not in this spec
Who may change a customer (spec 01).
