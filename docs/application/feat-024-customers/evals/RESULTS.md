# Eval results · feat-024-customers

**FAIL** · 17/35 statements proved · 92 checks · 2026-12-10 18:24 UTC

Run on staging by `npm run eval -- feat-024`, at commit `746e71ef` on `hamza/feat-023/customers` (with uncommitted changes).
This file is written by the command. Do not edit it by hand.

| Statement | Result | Checks | Eval |
|---|---|---|---|
| 01.1 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.2 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.3 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.4 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.5 | pass | 1 | `01-privacy-and-permissions.mjs` |
| 01.6 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.7 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.8 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.9 | pass | 1 | `01-privacy-and-permissions.mjs` |
| 01.10 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.11 | pass | 1 | `01-privacy-and-permissions.mjs` |
| 01.12 | pass | 1 | `01-privacy-and-permissions.mjs` |
| 01.13 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 01.14 | FAIL | 1 | `01-privacy-and-permissions.mjs` |
| 02.1 | FAIL | 9 | `02-customer-details.mjs`, `02-customer-details.test.ts` |
| 02.2 | pass | 1 | `02-customer-details.test.ts` |
| 02.3 | pass | 6 | `02-customer-details.test.ts` |
| 02.4 | FAIL | 5 | `02-customer-details.mjs`, `02-customer-details.test.ts` |
| 02.5 | FAIL | 4 | `02-customer-details.mjs`, `02-customer-details.test.ts` |
| 02.6 | FAIL | 5 | `02-customer-details.mjs`, `02-customer-details.test.ts` |
| 02.7 | FAIL | 1 | `02-customer-details.mjs` |
| 02.8 | pass | 5 | `02-customer-details.test.ts` |
| 02.9 | FAIL | 1 | `02-customer-details.mjs` |
| 02.11 | pass | 3 | `02-customer-details.test.ts` |
| 02.12 | pass | 4 | `02-customer-details.test.ts` |
| 03.1 | pass | 7 | `03-renter-email-codes.test.ts` |
| 03.7 | pass | 1 | `03-renter-email-codes.mjs` |
| 04.1 | pass | 8 | `04-what-a-customer-owes.test.ts` |
| 04.2 | pass | 8 | `04-what-a-customer-owes.test.ts` |
| 04.3 | pass | 1 | `04-what-a-customer-owes.test.ts` |
| 04.4 | pass | 1 | `04-what-a-customer-owes.test.ts` |
| 04.8 | FAIL | 1 | `04-what-a-customer-owes.mjs` |
| 05.1 | pass | 5 | `05-agreements.test.ts` |
| 05.4 | pass | 1 | `05-agreements.mjs` |
| 06.1 | FAIL | 1 | `06-links-and-names.mjs` |

## What failed

- **01.1** A visitor with no login reads no rows from customers (`01-privacy-and-permissions.mjs`): customers rows returned to the public key (status 200): expected 0, got 5
- **01.2** A visitor with no login reads no rows from rentals (`01-privacy-and-permissions.mjs`): rentals rows returned to the public key (status 200): expected 0, got 5
- **01.3** A visitor with no login reads no rows from payments (`01-privacy-and-permissions.mjs`): payments rows returned to the public key (status 200): expected 0, got 5
- **01.4** A visitor with no login reads no rows from identity_verifications (`01-privacy-and-permissions.mjs`): identity_verifications rows returned to the public key (status 200): expected 0, got 1
- **01.6** A signed-in renter reads their own customer row and no other renter's (`01-privacy-and-permissions.mjs`): other renters' rows: expected 0, got 45
- **01.7** A viewer cannot change a customer (`01-privacy-and-permissions.mjs`): rows the viewer changed: expected 0, got 1
- **01.8** A manager with view-only Customers access cannot change a customer (`01-privacy-and-permissions.mjs`): rows the view-only manager changed: expected 0, got 1
- **01.10** Deleting a customer with a rental is refused and the rental stays (`01-privacy-and-permissions.mjs`): customer with a rental deleted: expected false, got true
- **01.13** The agreement view refuses a renter asking for another renter's agreement (`01-privacy-and-permissions.mjs`): status for {"agreementId":"7e5a81f1-a681-4537-a668-f015296a3a53"}: expected 404, got 401
- **01.14** The agreement view lets the renter through to their own agreement (`01-privacy-and-permissions.mjs`): own agreement passed the check (status 401)
- **02.1** The database refuses a customer name with no letter in it (`02-customer-details.mjs`): name "": expected "refused", got "saved"
- **02.4** The database refuses a birth date before 1900 (`02-customer-details.mjs`): year 2: expected "refused", got "saved"
- **02.5** The database refuses a birth date in the future (`02-customer-details.mjs`): tomorrow: expected "refused", got "saved"
- **02.6** The database refuses Rejected without a reason (`02-customer-details.mjs`): no reason: expected "refused", got "saved"
- **02.7** Every document type the list offers saves (`02-customer-details.mjs`): Driver's License: expected "saved", got "refused"
- **02.9** Customer photos and documents are not in public buckets (`02-customer-details.mjs`): buckets: expected ["customer-documents:false","customer-photos:false","gig-driver-images:false"], got ["customer-documents:true","customer-photos:true","gig-driver-images:true"]
- **04.8** No booking has two captured or held card payments for its first charge (`04-what-a-customer-owes.mjs`): rentals with more than one live card payment (830139ff-86c3-4aba-a4eb-6504676d4101): expected 0, got 1
- **06.1** An invite link made on staging, a ray site or localhost opens that same site (`06-links-and-names.mjs`): Could not sign in as ilyasghulam35+staging@gmail.com: Invalid login credentials
