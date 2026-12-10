# Spec 05 · A renter's agreement from sent to signed

**Feature:** feat-024 · Customers · **PRD stories:** 15 · **Status:** Built (05.1, 05.2, local, not committed)

## What this covers
What happens after staff send an agreement: the renter signs on BoldSign, the company and the renter both see it as Signed, and the signed copy opens.

## Behaviour
- **05.1** The portal's Check turns BoldSign's signed time, given in Unix seconds, into a proper date before saving it.
- **05.2** After the renter signs, Check sets the agreement and the rental to `completed`, with the signed time.
- **05.3** BoldSign's webhook for a staging company reaches staging and marks the agreement signed without anyone pressing Check.
- **05.4** A company's BoldSign mode on staging is `test`.
- **05.5** The agreement on BoldSign shows the rental number (R-…), not the first part of its id.
- **05.6** The agreement's Date line is filled in when it is signed, or removed.
- **05.7** The renter's Agreements page has a Sign button for an agreement waiting for them, opening the same signing page as the email.
- **05.8** The renter can open the signed copy from their Agreements page (with spec 01.14).

## Worked examples
05.1: `1796922240` seconds → `2026-12-10T17:04:00Z`. `"2026-12-10T17:04:00Z"` (already a date) → unchanged. Neither → the time of the check.

## Database
None. 05.4 is a data change on staging (`tenants.boldsign_mode`), made only with Ghulam's go-ahead.

## Functions
- `apps/portal/src/app/api/esign/status/route.ts` (05.1, 05.2, built). The conversion moves to one exported helper so it can be tested.
- BoldSign webhook settings for staging (05.3), and `boldsign-webhook`.
- The agreement template (05.5, 05.6).

## Screens
Portal rental Agreement step. Booking `portal-v2/agreements`.

## Money and safety
No money. A renter's agreement is private (spec 01).

## Proof
| Statement | Proved by |
|---|---|
| 05.1 | `evals/05-agreements.test.ts` |
| 05.4 | `evals/05-agreements.mjs` |
| 05.2, 05.3, 05.5 – 05.8 | QA report (signing on BoldSign's own page) |

## Not in this spec
Who may download an agreement (spec 01).
