# Spec 01 · The same answers with fewer reads

**Feature:** feat-047 · A faster Portal · **PRD stories:** 1 to 4 · **Status:** Built

## What this covers
Five places where the Portal read or downloaded the same thing more than once. What each screen shows stays the same.

## Behaviour
- 01.1 A company on the new dashboard no longer runs the old dashboard's reads (`dashboard-kpis`, the calendar, the old status checks).
- 01.2 Parts of a page that need the company record at the same moment (within 15 ms) share one read. Nothing is kept afterwards: each part keeps its own cache and refresh.
- 01.3 If the shared read is refused or fails, each part asks for its own columns, as before.
- 01.4 Typing in the Rentals search looks through the rentals already read and asks the database nothing. It matches the rental number, the customer's name and the plate, as before.
- 01.5 A company on the new rental pages does not download the old ones (`legacy-rental-detail.tsx`, `legacy-new-rental.tsx`). A company on the old pages still gets them, unchanged.
- 01.6 While an emailed payment link is waiting, only the link is asked about, every 5 seconds, and only while the tab is in view. The rest is read when the money lands and on return to the tab.
- 01.7 Staff who may not make rentals are still sent from New Rental to the list.
- 01.8 A tour is saved to the database only when this browser really changed it later than the saved copy. The two times are compared as moments, so `…452Z` and `…452+00:00` are the same.
- 01.9 The bell asks for the unread count only. The counts beside each filter are asked for while the notifications panel is open.
- 01.10 The dashboard's numbers (`dashboard-kpis`) are asked for once when the page opens. They follow the company's own timezone, which the function reads itself.

## Worked examples
None.

## Database
None.

## Functions
None.

## Screens
None changed.

## Money and safety
No price, payment or saving code is touched.

## Proof
| Statement | Proved by |
|---|---|
| 01.2 to 01.4, 01.8 | `evals/01-same-answers-fewer-reads.test.ts` (Vitest) |
| 01.1, 01.5, 01.9, 01.10 | Counted in the browser on ray2, before and after |
| 01.6, 01.7, 01.9 | QA report |

## Not in this spec
Settings and the other pages that still hold two designs in one file. The invoice check that runs every 30 seconds.
