# Spec 04 · The screens

**Feature:** feat-033 · Split payments, one kind of rental, and v2 links · **PRD stories:** 1 to 5, 9, 10, 12 to 16, 19, 21 · **Status:** Built

## What this covers
What a renter and staff see. No rule is decided on a screen: the sums are spec 01, and every button asks the server.

## Behaviour
- 04.1 Settings → Split payments (v2 only; follows the Tax and fees permission): a switch, off by default, that saves as it flips; and "Days between payments", which shows an example in the company's money and saves with its own Save once it is a whole number from 1 to 365. A view-only person cannot change either.
- 04.2 The pay screen shows a "Payment plan" block only when the booking is split: the number of payments, "Today" and its amount, each later payment with its day, and one line on how later payments are taken.
- 04.3 The Pay button reads "Pay $X today" for a split booking and "Pay $X" otherwise. The card form is asked for the first payment only.
- 04.4 A renter sees "Pay all now instead" under the button when the company splits and the booking is long enough, and "Pay in parts instead" after pressing it. Staff never see these links.
- 04.5 Klarna (its line and its tab) is only on the form when the booking is paid at once. The card form's rules come from the server for the way of paying that is chosen.
- 04.6 New Rental has a "Split payments" block: a switch and "A payment every N days" with 7, 14 and 30 one press away, filled in from the company's settings. Changing them changes the amounts at once and saves nothing to Settings.
- 04.7 With the switch on and a rental not longer than N days, New Rental says it is one payment.
- 04.8 "Paid in person" and "Email a payment link" name the first part, and the link says it holds the car for 24 hours.
- 04.9 New Rental opens for every company on v2, and for a v1 company on its v2 address.
- 04.10 The rental's Payments page shows, above the balance and only when there is something to say: the late bar; a request to stay longer with Say yes and Say no; the link's hold with its time; and the payment plan with each part's days, amount and state.
- 04.11 "Take now" is on the next waiting part; "Try the card" on a part that is due or failed. Each asks first, and says what happened in words.
- 04.12 "Keep the car longer" (and "Add period" on the Management tab) opens one dialog: a new return day, the price of the new days filled in at the daily price, and the payments it makes with the day each is taken.
- 04.13 The late bar reads "N days late · due back <day>", in red, with "Add N late days · $X" for the days not yet added.
- 04.14 The renter's rental page shows the payment plan with "Pay now" on their next part, and the end question: Keep it longer / I'll return it, a day to pick, "You asked to keep the car until…" with Take it back, or when and where to return it.
- 04.15 The renter's "paid of total" bar counts the parts still to come in the total, so a rental paid in parts does not read as paid in full after its first payment.
- 04.16 None of this shows for a rental that renews by itself in v1.
- 04.17 A rental made before plans existed and then made longer shows its one "Extra days" payment, to staff and to the renter, with the same buttons as any other part.

## Worked examples
None. Row 10 of spec 01 is the booking in the pictures: 317.00 today, 297.00, 127.28.

## Database
None.

## Functions
None.

## Screens
- Booking site and New Rental: `apps/booking/src/northwind-site/site-v2/book-simple/pay-screen.tsx` (holds the choice above the card form), `pay-plan.tsx` (new), `pay-form.tsx`, `pay-stripe.tsx`, `pay-square.tsx`, `staff-pay-choice.tsx`; `hooks/use-split-settings.ts`.
- Portal: `components/settings-v2/split-payments-v2.tsx`; `components/rentals-v2/rental-detail/split-plan.tsx`, mounted in `stage-payments.tsx`; `rail-management.tsx` (Add period); `components/rentals-v2/new-rental/staff-flow.ts`.
- Renter: `apps/booking/src/app/(northwind-v2)/northwind-site-v2/portal-v2/rentals/[id]/plan-card.tsx`, mounted in `page.tsx`.
- The booking site's styles are rebuilt with `node scripts/build-northwind-css.mjs`.

## Money and safety
The amount on the button is checked by the server against what the bill owes before any card is charged or payment recorded.

## Proof
| Statement | Proved by |
|---|---|
| 04.1 to 04.17 | QA report. Seen on local sites against staging on 18 Dec 2026: 04.1, 04.2, 04.3, 04.4, 04.6, 04.8, 04.9, 04.10, 04.12, 04.13, 04.14. |

## Not in this spec
The v2 addresses and the v1 notice: spec 05.
