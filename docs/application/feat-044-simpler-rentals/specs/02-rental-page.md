# Spec 02 · The rental page and the New Rental bar

**Feature:** feat-044 · Simpler rentals · **PRD stories:** 4, 5, 6, 7 · **Status:** Built

## What this covers
What one rental's page says without opening a part, on a computer and on a phone, and the bottom bar of New Rental.

## Behaviour
- **02.1** Payments in the left list says "$124.30 owed" in red, "Paid", or "Nothing to pay". The amount is the Payments part's own.
- **02.2** Extras says "None", Agreement "Not sent" and Insurance "Not added" when there is nothing. While an answer is still being read the line is blank, never a guess. A draft with no customer keeps its questions.
- **02.3** Handover says "Not picked up yet", "Car is out", "Not back yet" (late, in red), "Returned", or "Not needed" on a cancelled rental. Before pickup, how the keys are handed over is under it.
- **02.4** The rental's status is under its number in the left list, in the Rentals list's words. There is no "All rentals" link there, as Ghulam asked on 2 Oct 2026.
- **02.5** One bar is above every part when the car is late or money is owed: "27 days late · due back Dec 1 · $124.30 owed". With neither, there is no bar. Drafts, cancelled and rejected rentals have none.
- **02.6** The bar's buttons are "Take a payment" and "Mark as returned". When nobody recorded the pickup, the second one says "Go to Handover", because that part asks for the pickup first. "Take a payment" opens Payments with its payment window already up; the other opens Handover. Neither takes money or closes anything by itself. A button is not shown on the part it opens, or to staff who may only look.
- **02.7** Payments no longer repeats how late the car is. When late days are not on the bill yet it still says how many, with the button that adds them.
- **02.8** On a phone the top of the page shows the rental's number, the customer and the status. When the car is late the bar right under it says so, and the heading does not repeat it.
- **02.9** A manager without Payments sees no amount in the bar or the left list.
- **02.10** The bottom bar of New Rental is close to solid on a computer, as it already was on a phone, so its words are readable over a car's photo. The booking site shares it.
- **02.11** When the car is out but nobody recorded the pickup, Handover says "The pickup was never recorded" and what to do, instead of "The car can't go out yet".
- **02.12** A cancelled rental nobody paid for says "The $69.50 bill was never paid." When part was paid or given back it says "$23.33 of the bill was not paid." It never says the money was charged.
- **02.13** Nothing sticks out of a card or is cut inside one, on a computer or a phone. On a tall screen the cards fill the page as before. On a short one they keep their height and the part scrolls: the three ID photos, the car's photos, the map, the agreement and the insurance upload box all show in full.
- **02.14** The left list writes When & where without the year ("Jan 21 → Jan 22"), so the return date is never cut. A rental of about a year or more keeps the years.
- **02.15** On a phone every window opened from the rental page fits inside it. Its buttons are at the bottom, one to a row, the main one first. Add a charge shows its step there too, as Add customer does. Charges and Payments have a × beside the title. Payment plan gives each payment's name and days a line of their own. The agreement shows long values, such as an email, over two lines instead of cutting them. Titles and the text under them start at the left, and two buttons one above the other have a gap between them. In Add a charge, the due date's quick choices are above its calendar, so all seven days show.
- **02.16** On a phone the rental page has one scroll, the page's own. The heading and the steps move away with the page, the last card stops clear of the bottom menu, and moving to another part starts at its top. A computer keeps its own scroll in each column.
- **02.17** On a phone an action in a part's heading that cannot be used (Clear customer, Clear vehicle, Locked, Send the agreement, the insurance button, Take a payment, Cancel rental) is not shown. When it can be used it is. A computer still shows it grey, with the reason on hover.
- **02.18** On a phone the licence front, licence back and selfie are one under the other, each the full width of the card, on Customer and in the ID check window. One with no picture is a short box that says Not on file. A computer keeps the three side by side.
- **02.19** The small line of Mileage, of Pricing, and the delivery and collection fees in When & where start on the left whenever they are on a line of their own, on a phone and on a computer. Where they fit beside what comes before, they sit on the right of that row.
- **02.20** On a phone the small text of a card is under its title, not beside it: Add-ons (its note, then the days and total), Additional drivers, Photos, Payment plan and Payments. A status chip stays beside the title. A computer keeps them on one row.
- **02.21** On a phone each add-on that can still be changed shows its picture and full name on one line, and its count and price on the next.
- **02.22** When & where names its fees with a colon ("Delivery fee: Free", "Collection fee: Free"). On a phone each of Pickup and Drop-off reads down in this order: title, place, address, fee. The labels on the map do not cover its + and − buttons.
- **02.23** On a phone the promo code box and its Apply button are under the words "Promo code", across the card.
- **02.24** On a computer the right side (Management, Messages, Notifications, Activity, Trax) has a line down its left edge, from top to bottom, and its light tint starts at that line.
- **02.25** On a phone Notifications, Activity and Trax open on a light tinted ground. Each notification is its own card (a critical one has a red edge) with a button to mark it read; Activity is one card per day with a line between rows; Trax shows its questions one per row.
- **02.26** On a phone the first card in Management has space above it, so the outline round the open card shows on all four sides.
- **02.27** On a phone New Rental (choosing a car, paying, and the screens after it) starts and ends 16px from the edges, like the other portal pages, and its cross ends in line with the boxes under it. The customers' booking site keeps its own 20px.

## Worked examples
None. The sums are spec 01's.

## Database
None.

## Functions
None.

## Screens
Portal, `/rentals/[id]`: `use-rental-answers.ts` (the one read), `needs-bar.tsx` (the bar and the phone heading), `stages.ts` (`stageLines`), `app-sidebar-v2.tsx`, `split-plan.tsx`. New Rental: the booking site's `book-simple/choose-screen.tsx`.

## Money and safety
No button here charges anything. Adding late days to the bill works as before and still asks first.

## Proof
| Statement | Proved by |
|---|---|
| 02.3 (the words) | `evals/01-late-owed-and-status.test.ts` (Vitest) |
| 02.1 to 02.27 on screen | QA report items 5 to 10, 19 to 28, 32 and 33 (a person has to see it) |

## Not in this spec
Taking a payment and handing over a car, which are unchanged.
