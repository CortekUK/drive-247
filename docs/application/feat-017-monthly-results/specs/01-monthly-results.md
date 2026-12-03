# Spec 01 · The monthly "your results" email to operators

**Feature:** feat-017 · Monthly results (Bryan's document, item 11) · **Status:** Draft

## Behaviour

- **01.1** "Money you kept" is the same figure as the Insights receipt: money that came in, minus refunds, minus money that was never the company's (tax, extension tax, security deposits), minus operating costs. Buying or selling a car is fleet investment, not money spent.
- **01.2** It uses the company's own category rules and single-entry corrections, as Insights does; a rule that does not fit its side is ignored.
- **01.3** "A marketplace taking 25% would have kept" is 25% of the month's earnings (operating revenue), to the cent.
- **01.4** Bookings are rentals created in the month, not cancelled or rejected.
- **01.5** One suggestion, the most useful first: connect Stripe; add photos to the cars without them; publish the website; add a local page; add the Google review link. None when all are done.
- **01.6** With bookings: "<name>, here is your <month>" with bookings, money that came in, money kept and the marketplace comparison, the suggestion with a button, and a link to Insights.
- **01.7** With no bookings: a short version offering a free call with Bryan (the onboarding booking link) and the suggestion.
- **01.8** Sent from support@drive-247.com (replies reach Bryan) to the company's admin email, at 14:00 UTC on the 1st to the 3rd, for the month just ended.
- **01.9** A dry run for one company works out its figures and sends nothing.
- **01.10** A company is sent each month once (`monthly_results_sends`, key tenant + month).
- **01.11** Only the scheduler (service role) can run it. Test companies (including team signups) and paused companies are not sent it.

## Worked examples

| # | Month | Kept | Marketplace 25% |
|---|---|---|---|
| 1 | Rental 1,000, tax 80, maintenance 200, refund 50 | 1,080 − 50 − 80 − 200 = 750 | 250 |
| 2 | Rental 500, bought a car 20,000 | 500 | 125 |
| 3 | Rental 300, "Fees" 40 moved to pass-through by the company | 300 | 75 |
| 4 | Rental 400 corrected to 250, fuel 90 left out, refund 30 left out | 250 | 62.50 |
| 5 | Rental 99.99, cleaning 10.005 | 89.99 | 25.00 |

## Proof

| Statement | Proved by |
|---|---|
| 01.1 to 01.5, worked examples | `evals/01-money.test.ts` (Vitest) |
| 01.9 to 01.11 | `evals/02-run.mjs` (staging) |
| 01.6 to 01.8 a real email; a calculator check of one company against Insights | QA report |
