# Spec 05 · New rental on a phone

**Feature:** feat-044 · Simpler rentals · **PRD stories:** the rental pages on a phone · **Status:** Built

## What this covers
The portal's New Rental, on a phone: mostly its first screen, "Choose your car". The screen is the booking site's own; only what staff see in the portal changes here.

## Behaviour
- **05.1** On a phone the place and the dates scroll away with the page. They do not stay at the top.
- **05.2** While the open calendar or its times are on screen, the bar with "Continue to payment" does not cover them.
- **05.3** With the calendar closed, or scrolled past, that bar stays at the bottom, edge to edge, resting on the bottom menu.
- **05.4** The open calendar ends with one full-width button: "See 3 free cars" with the real number, or "Done" while there is no number to give. It closes the calendar and shows the place, the dates and the cars.
- **05.5** "Pick your dates" in the bar, pressed from down the list, opens the calendar and brings it into view.
- **05.7** On a phone the end of each step can be scrolled clear of the bottom menu: the last car on the first step, the "Back" button on the payment step.
- **05.8** On a phone the filters stand in named blocks: "Dates" over the calendar, "Times" over one card with the pickup and return times, "Cars" over the search, sort, type and fuel. The times' heading names the company's city when the person is in another timezone.
- **05.9** On a phone search, sort, type and fuel are boxes two across, all in view. Each says its name and what is chosen. Type shows only with two types or more, fuel only when there is one to pick.
- **05.10** On a computer, in the portal and on the customers' booking site, the bar with "Continue to payment" is wider than the cars by 32px on each side; its words and its button line up with the cars.
- **05.6** Apart from 05.10, the customers' booking site and New Rental on a computer are as they were.

## Worked examples
None.

## Database
None.

## Functions
None.

## Screens
Portal, `/rentals/new`: `apps/booking/src/northwind-site/site-v2/book-simple/choose-screen.tsx` and `trip-panel.tsx`, inside `StaffBookingProvider`.

## Money and safety
None.

## Proof
| Statement | Proved by |
|---|---|
| 05.1 to 05.10 | QA report items 29 to 31 (a person has to see it) |

## Not in this spec
What the payment step does, and the same bars on the customers' booking site.
