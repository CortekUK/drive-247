# Eval results · feat-003-driver-verification

**FAIL** · 50/62 statements proved · 73 checks · 2026-11-28 18:33 UTC

Run on staging by `npm run eval -- feat-003`, at commit `?` on `?` (with uncommitted changes).
This file is written by the command. Do not edit it by hand.

| Statement | Result | Checks | Eval |
|---|---|---|---|
| 00.0 | FAIL | 12 | `07-standard-check.mjs`, `08-premium-checks.mjs`, `09-prices-and-charges.mjs`, `10-next-bill.mjs`, `11-rental-warning.mjs`, `12-safety.mjs`, `04-verify-dialog.test.ts`, `07-didit-decisions.test.ts`, `07-standard-check.test.ts`, `08-premium-checks.test.ts`, `09-prices-and-charges.test.ts`, `11-rental-warning.test.ts` |
| 01.1 | pass | 1 | `01-data.mjs` |
| 01.2 | pass | 1 | `01-data.mjs` |
| 01.3 | pass | 1 | `01-data.mjs` |
| 01.4 | pass | 1 | `01-data.mjs` |
| 01.5 | pass | 1 | `01-data.mjs` |
| 01.6 | pass | 1 | `01-data.mjs` |
| 01.7 | pass | 1 | `01-data.mjs` |
| 01.8 | pass | 1 | `01-data.mjs` |
| 01.9 | pass | 1 | `01-data.mjs` |
| 01.10 | pass | 1 | `01-data.mjs` |
| 01.11 | pass | 1 | `01-data.mjs` |
| 01.12 | pass | 1 | `01-data.mjs` |
| 01.13 | pass | 1 | `01-data.mjs` |
| 01.14 | pass | 1 | `01-data.mjs` |
| 01.15 | pass | 1 | `01-data.mjs` |
| 01.16 | pass | 1 | `01-data.mjs` |
| 01.17 | pass | 1 | `01-data.mjs` |
| 01.18 | pass | 1 | `01-data.mjs` |
| 02.3 | pass | 1 | `02-add-customer.mjs` |
| 02.4 | pass | 1 | `02-add-customer.mjs` |
| 02.5 | pass | 1 | `02-add-customer.mjs` |
| 02.10 | pass | 1 | `02-add-customer.mjs` |
| 03.1 | pass | 1 | `03-status-and-button.mjs` |
| 03.2 | pass | 1 | `03-status-and-button.mjs` |
| 03.8 | FAIL | 1 | `03-status-and-button.mjs` |
| 03.11 | FAIL | 1 | `03-status-and-button.mjs` |
| 03.12 | FAIL | 1 | `03-status-and-button.mjs` |
| 03.13 | FAIL | 1 | `03-status-and-button.mjs` |
| 03.14 | FAIL | 1 | `03-status-and-button.mjs` |
| 03.15 | FAIL | 1 | `03-status-and-button.mjs` |
| 03.16 | FAIL | 1 | `03-status-and-button.mjs` |
| 04.1 | pass | 1 | `04-verify-dialog.mjs` |
| 04.8 | pass | 1 | `04-verify-dialog.mjs` |
| 04.9 | FAIL | 1 | `04-verify-dialog.mjs` |
| 04.17 | FAIL | 1 | `04-verify-dialog.mjs` |
| 05.1 | pass | 1 | `05-session-and-sending.mjs` |
| 05.4 | pass | 1 | `05-session-and-sending.mjs` |
| 05.5 | FAIL | 1 | `05-session-and-sending.mjs` |
| 05.6 | FAIL | 1 | `05-session-and-sending.mjs` |
| 05.7 | pass | 1 | `05-session-and-sending.mjs` |
| 05.8 | pass | 1 | `05-session-and-sending.mjs` |
| 05.9 | pass | 1 | `05-session-and-sending.mjs` |
| 05.10 | pass | 1 | `05-session-and-sending.mjs` |
| 05.11 | pass | 1 | `05-session-and-sending.mjs` |
| 05.12 | pass | 1 | `05-session-and-sending.mjs` |
| 05.13 | pass | 1 | `05-session-and-sending.mjs` |
| 05.14 | pass | 1 | `05-session-and-sending.mjs` |
| 05.15 | pass | 1 | `05-session-and-sending.mjs` |
| 05.16 | pass | 1 | `05-session-and-sending.mjs` |
| 05.17 | pass | 1 | `05-session-and-sending.mjs` |
| 06.2 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.3 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.4 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.5 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.6 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.7 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.11 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.12 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.13 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.16 | pass | 1 | `06-link-and-renter-pages.mjs` |
| 06.20 | pass | 1 | `06-link-and-renter-pages.mjs` |

## What failed

- **03.8** The old status column keeps being written with values the old screens understand (`03-status-and-button.mjs`): SQL failed: connection dropped
- **03.11** A viewer's start request is refused with 403 (`03-status-and-button.mjs`): fetch failed
- **03.12** Head admins, admins and managers with Customers edit may tick premium checks (`03-status-and-button.mjs`): SQL failed: connection dropped
- **03.13** Ops may send the standard check only; a premium tick is refused with premium_not_allowed (`03-status-and-button.mjs`): fetch failed
- **03.14** Premium checks need an active or trialing subscription; otherwise 402 subscription_required (`03-status-and-button.mjs`): SQL failed: connection dropped
- **03.15** The standard check needs no subscription (`03-status-and-button.mjs`): SQL failed: connection dropped
- **03.16** Another company's staff are refused with not_enabled (`03-status-and-button.mjs`): fetch failed
- **04.9** Sending saves the ticks for the company, so another staff member sees the same next time (`04-verify-dialog.mjs`): fetch failed
- **04.17** One call gives the screen everything: services, ticks, rights, subscription, state, open session, last verified (`04-verify-dialog.mjs`): fetch failed
- **05.5** A text is refused with sms_not_available when the company cannot send texts (`05-session-and-sending.mjs`): fetch failed
- **05.6** qr records code_shown and copy records link_copied; both return the link and send nothing (`05-session-and-sending.mjs`): SQL failed: connection dropped
- **00.0** The eval ran to the end (`07-standard-check.mjs`): It stopped before printing a result. Does it end with `await run(import.meta.url)`?
- **00.0** The eval ran to the end (`08-premium-checks.mjs`): It stopped before printing a result. Does it end with `await run(import.meta.url)`?
- **00.0** The eval ran to the end (`09-prices-and-charges.mjs`): It stopped before printing a result. Does it end with `await run(import.meta.url)`?
- **00.0** The eval ran to the end (`10-next-bill.mjs`): It stopped before printing a result. Does it end with `await run(import.meta.url)`?
- **00.0** The eval ran to the end (`11-rental-warning.mjs`): It stopped before printing a result. Does it end with `await run(import.meta.url)`?
- **00.0** The eval ran to the end (`12-safety.mjs`): It stopped before printing a result. Does it end with `await run(import.meta.url)`?
- **00.0** The math tests ran (`04-verify-dialog.test.ts`): Vitest could not load the file. See the output above.
- **00.0** The math tests ran (`07-didit-decisions.test.ts`): Vitest could not load the file. See the output above.
- **00.0** The math tests ran (`07-standard-check.test.ts`): Vitest could not load the file. See the output above.
- **00.0** The math tests ran (`08-premium-checks.test.ts`): Vitest could not load the file. See the output above.
- **00.0** The math tests ran (`09-prices-and-charges.test.ts`): Vitest could not load the file. See the output above.
- **00.0** The math tests ran (`11-rental-warning.test.ts`): Vitest could not load the file. See the output above.

An eval did not finish or did not clean up after itself. See the run's output.
