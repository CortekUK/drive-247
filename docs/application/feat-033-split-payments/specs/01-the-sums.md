# Spec 01 · The sums

**Feature:** feat-033 · Split payments, one kind of rental, and v2 links · **PRD stories:** 2, 3, 4, 5, 15, 21 · **Status:** Built

## What this covers
How a rental's price is cut into payments, what each payment is, when it is taken, and how late days and extra days are priced. Numbers only. Writing them to the bill is spec 02; taking the money is spec 03.

## Behaviour
- 01.1 Money is whole cents everywhere in these rules.
- 01.2 A rental is split only when Split payments is on for it, it is longer than the days between payments, and its rental price is above 0. Otherwise it is one payment.
- 01.3 The days are cut into parts of N days from the pickup day. The last part takes the days left over.
- 01.4 The rental price (after any discount) is shared over the parts by their days. Each part is the running total rounded to the cent, less what the earlier parts were given, so the parts always add up to the rental price exactly.
- 01.5 Tax is shared over the parts by their rental money, the same way, so the parts' tax always adds up to the rental's tax exactly.
- 01.6 Everything else in the total is taken once, with the first payment: delivery and collection, extras, the service fee, unlimited mileage, cover bought at booking. It is the total less the rental price, the tax and a charged deposit.
- 01.7 A deposit the company charges is taken in full with the first payment and is never split.
- 01.8 The first payment is part 1, its tax, every one-off cost and a charged deposit. First payment plus later payments equals the total the renter was shown.
- 01.9 Part 1 is taken on the booking day. Each later part is taken the day before its first day.
- 01.10 The daily price is the rental price divided by the days (a same-day rental counts as one day), rounded to the cent.
- 01.11 Staying longer: the new days are cut into parts of N days from the old return day, and their price and tax shared as in 01.4 and 01.5. Paid at once: one payment for all of them. A part whose day has already passed is taken on the day it is agreed.
- 01.12 Tax on extra or late days is the same share of their price as the rental's tax was of the rental price.
- 01.13 Late days: none in the first hour after the return time. After that, one day, plus one more for each further 24 hours, with the same hour of grace each time.
- 01.14 The days between payments are a whole number from 1 to 365; anything else is no number at all.
- 01.15 A booking waiting on a payment link holds its car for 24 hours, or until pickup if that is sooner.

## Worked examples

Parts of a rental (01.2 to 01.9). Pickup 4 Jan 2027, booked 18 Dec 2026.

| # | Days | Every | Rental | Tax | One-off | Deposit | Parts (rental + tax) | First payment | Later | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 90 | 30 | 5,400.00 | 0 | 0 | 0 | 1,800.00 · 1,800.00 · 1,800.00 | 1,800.00 | 3,600.00 | 5,400.00 |
| 2 | 10 | 7 | 600.00 | 0 | 0 | 0 | 420.00 · 180.00 | 420.00 | 180.00 | 600.00 |
| 3 | 14 | 7 | 840.00 | 0 | 50.00 | 0 | 420.00 · 420.00 | 470.00 | 420.00 | 890.00 |
| 4 | 3 | 1 | 100.00 | 0 | 0 | 0 | 33.33 · 33.34 · 33.33 | 33.33 | 66.67 | 100.00 |
| 5 | 90 | 30 | 5,400.00 | 445.50 | 0 | 0 | 1,948.50 × 3 (tax 148.50 each) | 1,948.50 | 3,897.00 | 5,845.50 |
| 6 | 21 | 7 | 1,000.00 | 70.00 | 0 | 0 | 333.33+23.33 · 333.34+23.34 · 333.33+23.33 | 356.66 | 713.34 | 1,070.00 |
| 7 | 7 | 7 | 420.00 | 29.40 | 15.00 | 0 | one payment | 464.40 | 0 | 464.40 |
| 8 | 90 | off | 5,400.00 | 0 | 0 | 0 | one payment | 5,400.00 | 0 | 5,400.00 |
| 9 | 60 | 30 | 3,600.00 | 360.00 | 25.00 | 500.00 | 1,980.00 · 1,980.00 | 2,505.00 | 1,980.00 | 4,485.00 |
| 10 | 17 | 7 | 655.71 | 65.57 | 20.00 | 0 | 270.00+27.00 · 270.00+27.00 · 115.71+11.57 | 317.00 | 424.28 | 741.28 |

Working for row 6: 1,000.00 × 7/21 = 333.33; × 14/21 = 666.67, less 333.33 = 333.34; the rest 333.33. Tax 70.00 × 333.33/1,000 = 23.33; × 666.67/1,000 = 46.67, less 23.33 = 23.34; the rest 23.33.

Working for row 10 (booked on staging, 18 Dec 2026): 655.71 × 7/17 = 270.00; × 14/17 = 540.00, less 270.00 = 270.00; the rest 115.71. Tax 65.57 × 270.00/655.71 = 27.00; again 27.00; the rest 11.57. First payment 270.00 + 27.00 + 20.00 = 317.00.

Days and the day each is taken (01.3, 01.9), row 1:

| Part | Covers | Taken |
|---|---|---|
| 1 | 4 Jan to 3 Feb | 18 Dec 2026 (booking) |
| 2 | 3 Feb to 5 Mar | 2 Feb |
| 3 | 5 Mar to 4 Apr | 4 Mar |

Staying longer (01.11, 01.12):

| # | Old return | New return | Every | Price | Tax | Agreed on | Parts | Taken |
|---|---|---|---|---|---|---|---|---|
| 1 | 14 Jan | 24 Jan | 7 | 600.00 | 0 | 10 Jan | 420.00 · 180.00 | 13 Jan · 20 Jan |
| 2 | 14 Jan | 17 Jan | off | 180.00 | 12.60 | 14 Jan | 192.60 | 14 Jan (its day, 13 Jan, has passed) |
| 3 | rental 5,400.00 with tax 445.50; extra days 180.00 | | | | 14.85 | | | |

Late days (01.13), return due 10:00:

| # | Back or looked at | Late days |
|---|---|---|
| 1 | 10:30 the same day | 0 |
| 2 | 12:00 the same day | 1 |
| 3 | 10:30 the next day (24.5 hours) | 1 |
| 4 | 11:00 the next day (25 hours) | 2 |
| 5 | 2 days and 38 minutes | 2 |
| 6 | 2 days and 61 minutes | 3 |
| 7 | 3 days exactly | 3 |

## Database
None. The numbers are stored by spec 02.

## Functions
The one place the sums live: `supabase/functions/_shared/split-payments-rules.ts` (no imports): `buildSchedule`, `shareOut`, `extensionPeriods`, `taxAtRentalRate`, `lateDays`, `zonedMs`, `todayIn`, `hourIn`, `cleanEveryDays`, `linkHoldEndsMs`, `splitState`. The booking site and the portal read it through `apps/booking/src/northwind-site/lib/split/split-rules.ts`, which adds `scheduleFromQuote` and `planForBilling`. The edge functions import it directly.

## Screens
None (spec 04).

## Money and safety
These decide what is charged and when. The database checks the parts against the invoice before it writes anything (spec 02.3), and the payment function refuses a first payment that differs from what the bill owes by more than a cent, so a screen showing other numbers cannot charge them.

## Proof
| Statement | Proved by |
|---|---|
| 01.1 to 01.15 | `evals/01-the-sums.test.ts` (Vitest, every worked example) and the QA report |

## Not in this spec
How the rental's own price is worked out (the booking quote). Writing the bill: spec 02. Taking the money: spec 03.
