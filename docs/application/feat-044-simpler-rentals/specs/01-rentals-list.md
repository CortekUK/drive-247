# Spec 01 · The Rentals list

**Feature:** feat-044 · Simpler rentals · **PRD stories:** 1, 2, 3 · **Status:** Built

## What this covers
The Rentals list in the portal, for companies on the new Rentals: which word a rental gets, the buttons above the list, and the Owed column. Approved by Hamza on 28 Dec 2026 from a drawing. The rental's own page is spec 02.

## Behaviour
- **01.1** A rental that is Active and past its return is "Late", never "Completed". Its status reads "1 day late" or "27 days late", in red.
- **01.2** Days late are counted as the bill counts them: an hour of grace at the return time and at each day after it, on the company's own clock. No return time means the end of the return day. A rental that renews by itself, or has no return day, is never late.
- **01.3** A Pending, Closed, Cancelled or Rejected rental is never late.
- **01.4** Only a closed rental is "Completed". An Active one inside the hour of grace is still "Active".
- **01.5** Above the list are buttons: All, Late, Active, Upcoming, Pending, Completed, Cancelled, each with how many it would show. Rejected appears only when there is one. The counts follow the search and the other filters. Pressing a button switches the list at once, without loading it again.
- **01.6** Status is no longer in the filter panel, and does not count in the number on the filter button.
- **01.7** Owed is what is still to pay on the rental's charges, the refundable deposit left out: an amount in red, "Paid" when it is all paid, or a dash when nothing was charged or the rental was cancelled or rejected. If the money could not be read it is a dash, never "Paid".
- **01.8** A manager without Payments sees neither Total nor Owed, on screen or in the CSV file.
- **01.9** The CSV file says the same status words and has an Owed column.
- **01.10** The graph is 72px tall instead of 140px, on the Rentals page only.
- **01.11** A company that worked in v1 and is only looking at v2 keeps the old words: nobody closed its old rentals.
- **01.12** The customer's own portal, the older Rentals page and the analytics page are unchanged.
- **01.13** The status buttons pick rows, not the graph: it follows the search and the other filters only, so its figures and height do not change when a button is pressed.
- **01.14** Under Late, the car gone longest is first. Every other list stays newest first.
- **01.15** On a phone, where Owed and Status are a swipe away, a late or owing rental says so under its number: "27 days late", "$124.30 owed". A manager without Payments sees no amount.

## Worked examples
Days late. New York is five hours behind UTC in December.

| # | Due back (New York) | Now (New York) | Working | Days late |
|---|---|---|---|---|
| 1 | Dec 1, 10:00 | Dec 28, 07:00 | 26 days 21 h, less 1 h = 26 whole days, + 1 | 27 |
| 2 | Dec 9, 10:00 | Dec 28, 07:00 | 18 days 21 h, less 1 h = 18 whole days, + 1 | 19 |
| 3 | Dec 28, 10:00 | Dec 28, 10:30 | inside the hour of grace | 0 |
| 4 | Dec 28, 10:00 | Dec 28, 11:01 | past the hour | 1 |
| 5 | Dec 27, 10:00 | Dec 28, 10:59 | 1 day and 59 min: inside the second day's grace | 1 |
| 6 | Dec 27, 10:00 | Dec 28, 11:01 | past the second day's grace | 2 |
| 7 | Dec 27, no time | Dec 28, 00:30 | due 23:59, inside the hour | 0 |
| 8 | Dec 27, no time | Dec 28, 01:00 | due 23:59, 61 min over | 1 |
| 9 | Jan 15, 10:00 | Dec 28, 07:00 | not due yet | 0 |

What is owed:

| # | Status | Left on each charge | Charged | Owed | Shown |
|---|---|---|---|---|---|
| 1 | Active | $100.00, $24.30 | $455.20 | 100 + 24.30 | $124.30 |
| 2 | Active | $0, $0 | $455.36 | 0 | Paid |
| 3 | Closed | $50.85 | $200.00 | 50.85 | $50.85 |
| 4 | Pending | no charges | $0 | 0 | — |
| 5 | Cancelled | $300.00 | $300.00 | not collected | — |
| 6 | Active | $0.10, $0.20 | $0.30 | 0.30, to the cent | $0.30 |
| 7 | Active | $12.50, blank | $12.50 | 12.50 | $12.50 |
| 8 | Active | −$20.00 | $50.00 | never below 0 | Paid |

## Database
None.

## Functions
None. `components/rentals-v2/rental-late.ts` holds every rule here. The days-late sum is `lateDays` in `supabase/functions/_shared/split-payments-rules.ts`, the one the bill uses.

## Screens
Portal, `/rentals`: `rentals-list-v2.tsx`, `rental-status-buttons.tsx`, `rentals-filter-panel.tsx`, `hooks/use-enhanced-rentals.ts` (its `showLate` option), and the shared table's `showOwed`.

## Money and safety
Nothing here takes or changes money. Owed is hidden from managers without Payments.

## Proof
| Statement | Proved by |
|---|---|
| 01.1 to 01.5, 01.7, both tables of worked examples | `evals/01-late-owed-and-status.test.ts` (Vitest) |
| 01.1, 01.5 to 01.15 on screen | QA report items 1 to 4 and 9 (a person has to see it) |

## Not in this spec
The calendar, which already says "Overdue" for these rentals (feat-024). Late rentals are not moved to the top of the full list.
