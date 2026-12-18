# Spec 01 · The sums

**Feature:** feat-034 · Final invoice · **PRD stories:** 2, 3, 4 · **Status:** Built

## What this covers
How a finished rental's charges, payments and refunds become the lines and totals of the final invoice, and what staff are warned about. Numbers and words only. Reading, showing and sending is spec 02.

## Behaviour
- 01.1 Total = every line + tax. Paid = total less what is still owed. Balance due = what is still owed, the Balance Due card's figure. Whole cents.
- 01.2 The rental line covers the days first booked. Each extension is its own line with its dates, in order.
- 01.3 Tax on the rental and on extensions is one line.
- 01.4 A cancelled, refunded or not yet approved extension counts only for what was paid on it.
- 01.5 An open or charged fine that has no charge on the ledger is added. A waived one is not.
- 01.6 Payments are listed one by one, oldest first, with method and date.
- 01.7 If the payments do not add up to what the charges show as settled, they become one line, "Payments and credits", and staff are warned.
- 01.8 Staff are warned about live extensions that start on or after the rental's end date, and about money still owed.
- 01.9 Any change to what is printed changes the fingerprint.
- 01.10 The invoice goes where the template says `{{invoice}}`, once; with no such place, at the end.
- 01.11 Words typed by people are printed as words, never as HTML.

Refunds are shown on their own line and do not change the balance. A deposit refund on a rental with excess mileage is a deduction, not money given back, and is left out (the rental page's rule).

## Worked examples
Booking: rental 345.00 + tax 24.15 = 369.15.

| # | Case | Working | Subtotal | Tax | Total | Paid | Refunded | Balance |
|---|---|---|---|---|---|---|---|---|
| 1 | Booking, paid | 345.00 + 24.15 | 345.00 | 24.15 | 369.15 | 369.15 | 0 | 0 |
| 2 | Two extensions, the second unpaid, fine 1,400 | 345 × 3 + 1,400; 24.15 × 3; owed 369.15 + 1,400 | 2,435.00 | 72.45 | 2,507.45 | 738.30 | 0 | 1,769.15 |
| 3 | Extension 300 + 21 cancelled after 100 was paid | 345 + 100; owed nothing | 445.00 | 24.15 | 469.15 | 469.15 | 0 | 0 |
| 4 | Rental 200, adjustment -50, mileage 100.75 unpaid | 200 - 50 + 100.75 | 250.75 | 0 | 250.75 | 150.00 | 0 | 100.75 |
| 5 | Booking, paid, 45 refunded | as 1 | 345.00 | 24.15 | 369.15 | 369.15 | 45.00 | 0 |
| 6 | Booking + mileage 80 taken from the deposit | 345 + 80 | 425.00 | 24.15 | 449.15 | 449.15 | 0 | 0 |
| 7 | Booking settled, only 300 of payments recorded | as 1, warned | 345.00 | 24.15 | 369.15 | 369.15 | 0 | 0 |
| 8 | Booking paid; open fine 60 not billed, waived fine 25 | 345 + 60 | 405.00 | 24.15 | 429.15 | 369.15 | 0 | 60.00 |

## Database
None. Reads `ledger_entries`, `rental_extension_totals`, `payment_applications`, `payments`, `fines`.

## Functions
`_shared/final-invoice-rules.ts`: `buildFinalInvoice`, `invoiceFingerprint`, `invoiceHtml`, `withInvoiceSlot`, `fillInvoiceSlot`. No database, no network.

## Screens
None.

## Money and safety
Charges nobody. The risk is a wrong total in front of a customer: hence the same rule as the Balance Due card, the warnings, and the person who looks first. On 19 Dec 2026 the rules were run, read only, over every finished production rental with charges: 267 of 267 balances equal the card's.

## Proof
| Statement | Proved by |
|---|---|
| 01.1 to 01.11 | `evals/01-the-sums.test.ts` |
