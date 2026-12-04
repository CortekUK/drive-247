# Booking sites · Remove or change the chosen car without starting over

For Haris. Written Friday 4 Dec 2026.

## The request

Bryan, 4 Dec: a customer who picks the wrong car on a booking website has no easy way to replace it and has to start over. He asked for an X, or some way to swap the car, on that page. Both booking sites, v1 and v2.

## What changed

| Site | Where | What the customer sees |
|---|---|---|
| v1 (old booking site, `MultiStepBookingWidget`) | Car step, trip summary on the right | An **✕** beside the chosen car. It takes the car off; Next waits until another car is picked. |
| v1 | Car step, on a phone (no summary column) | A **"Your car"** strip above Back / Review & Pay, with the same ✕. |
| v1 | Review & Pay | **"Change car"** beside the car in the Rental Summary. It goes back to the car step with the dates, places and details kept. |
| v1, custom-site design (`custom-booking-page/vehicle-step.tsx`) | Car step summary, and the phone bar | An **✕** beside the car's name. |
| v2 (`site-v2/book`) | Car step, "Your trip" overview (a sheet on a phone) | An **✕** beside the chosen car. The overview then says "Choose a car from the list." and the button waits. |
| v2 | Checkout page (`/booking/<car>`) | **"Change car"** beside "Back to the fleet". It opens the car list on the same dates with that car still marked, so picking another is one tap. |

Picking another car's **Select** still swaps the car directly, as before. Prices, availability and payment are unchanged; only the way back to the car list is new.

Code: `apps/booking/src/components/MultiStepBookingWidget.tsx`, `BookingCheckoutStep.tsx`, `custom-booking-page/vehicle-step.tsx`, `northwind-site/site-v2/book/trip-overview.tsx`, `use-booking-flow.ts` (`seedFlowForCarChange`), `site-v2/booking/vehicle-booking-page.tsx`.

## Checked on ray1 (4 Dec), in a browser

| # | Check | Result | Screenshot |
|---|---|---|---|
| 1 | v1, desktop: choose a car → ✕ beside it in the summary | Shown ("Remove Honda Civic") | `v1-1-car-chosen.png` |
| 2 | v1: ✕ → car taken off, no card says Selected, Next disabled | Yes | `v1-2-car-removed.png` |
| 3 | v1: pick a car again after ✕ | Chosen again | |
| 4 | v1, phone: "Your car" strip with ✕; ✕ removes it | Yes | `v1-4-phone-car-chosen.png` |
| 5 | v1 custom-site design: ✕ in the summary; after it "Not selected" and "Choose a vehicle to continue" | Yes | `cbp-1-car-chosen.png` |
| 6 | v1 custom-site design, phone bar: ✕; after it "No vehicle chosen yet" | Yes | `cbp-3-phone-car-chosen.png` |
| 7 | v2: choose a car → ✕ in the overview; ✕ → "Choose a car from the list.", button disabled | Yes | `v2-1-car-chosen.png`, `v2-2-car-removed.png` |
| 8 | v2 checkout: "Change car" → `/booking?step=car`, same dates, same car marked | Yes | `v2-3-checkout-change-car.png`, `v2-4-back-on-car-list.png` |

v1 was tested on staging's `test` company. It was given two copied cars, a fixed address and (for check 5–6) the custom-site switch for the test only; all of that was put back afterwards.

Not clicked in a browser: v1's **"Change car" on Review & Pay**. Getting there needs the insurance and details steps filled in. It calls the same step change the Back buttons use.

Screenshots: `2026-12-04-booking-change-car/`.
