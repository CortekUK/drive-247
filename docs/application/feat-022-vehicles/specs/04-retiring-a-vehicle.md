# Spec 04 · Retiring a vehicle and undoing it

**Feature:** feat-022 · Vehicles · **PRD stories:** 8 · **Status:** Built (with a money gap)

## What this covers
Retiring a car that was sold (`dispose_vehicle`), undoing it (`undo_vehicle_disposal`), and what each does to the car and to its profit and loss.

## Behaviour
- **04.1** Retiring a car sets it to Disposed, marks it disposed, and stores the sale date and the sale price.
- **04.2** A retired car can no longer be read by a visitor, so it leaves the booking site.
- **04.3** Retiring books the sale price as Disposal revenue, so the car's P&L is the sale price minus what it cost (20,000 bought, 18,000 sold: 2,000 behind). Changed 7 Dec: it used to book the loss as a cost on top of the purchase cost, which counted the price twice.
- **04.4** Undo puts the car back to Available, clears the sale details and removes the Disposal line.

## Worked examples
| # | Purchase price | Sale price | Disposal cost booked today | Ledger total today | Should be |
|---|---|---|---|---|---|
| 1 | $20,000.00 | $18,000.00 | $2,000.00 (20,000 − 18,000) | $22,000.00 cost | $2,000.00 lost |
| 2 | $20,000.00 | $20,000.00 | $0.00 | $20,000.00 cost | $0.00 |
| 3 | $20,000.00 | $25,000.00 | profit, not a cost (not tested) | — | $5,000.00 gained |

Today the purchase stays as a full cost and the sale price is never recorded, so the portal shows "Behind by $22,000" for row 1. Fixing this needs a decision (record the sale as income, or write the purchase down).

## Database
`dispose_vehicle(p_vehicle_id, p_disposal_date, p_sale_proceeds, p_buyer, p_notes)`, `undo_vehicle_disposal(p_vehicle_id)`, `pnl_entries` (`category` Acquisition / Disposal), `vehicle_disposal_restore`.

## Functions
None beyond the two database functions.

## Screens
Portal → car → Money → Retire this vehicle (newer page). Known gap: the page keeps saying "On the booking site" until it is refreshed.

## Money and safety
The ledger gap above. Delete is a separate action on the older page only and is not covered here.

## Proof
| Statement | Proved by |
|---|---|
| 04.1 – 04.4 | `evals/04-retiring-a-vehicle.mjs` (row 1) |

## Not in this spec
Hard delete, pause.
