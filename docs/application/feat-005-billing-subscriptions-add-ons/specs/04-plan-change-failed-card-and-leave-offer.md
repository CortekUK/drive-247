# Spec 04 · Plan change with an add-on, a failed card, and the leave offer

**Feature:** feat-005 · Billing, subscriptions and add-ons · **PRD stories:** 10, 13, 14, 17–22 · **Status:** Built (being proved)

## What this covers

The billing flows walked by hand on ray2 and on staging's Northwind on 30 Nov – 1 Dec 2026: changing plan when an add-on is on the bill, adding an add-on, the leave ("price too high") offer, and a card that fails and is paid again. What is still to be built (downgrade at period end, billing emails, add-ons for every v2 company, credits) is listed under "Not in this spec".

## Behaviour

- **04.1** The plan line of a subscription is the line that is neither an add-on (product `d247_integration_*`) nor a per-use (metered) charge. It is never simply "the first line". (brief S1)
- **04.2** When a subscription has one line, a plan change goes through Stripe's own confirm page, as before (spec 02.9).
- **04.3** When a subscription has more than one line, Stripe's confirm page cannot be used ("cannot update … because it has multiple items"). Then `change-subscription-plan-v2` (`session`) changes the plan line itself, with `proration_behavior: always_invoice` and `payment_behavior: pending_if_incomplete`, and answers `{ applied: true }`. The portal then calls `confirm`, which records the plan as it does after Stripe's page. (findings F28)
- **04.4** In 04.3, only the plan line changes. Every other line (add-on, usage) and every discount stays.
- **04.5** In 04.3, if the card cannot be charged, Stripe keeps the old plan, and the company is told "Your card couldn't be charged for the change, so your plan stays as it is." (402)
- **04.6** In 04.3, a promo code cannot be added in the same change; the company is told to change plan first.
- **04.7** Adding a paid add-on charges nothing today. The next bill carries the add-on's monthly line and, when the add-on has a free first month, an equal negative line "first month free".
- **04.8** An add-on removed before its first bill can be added again and gets its free first month then. One that was on a bill does not get it again. (brief S9: cleared)
- **04.9** The leave offer shows the next bill after the offer, worked from the price before it. The "accepted" screen shows the same two amounts (before and after), not the offer taken off a second time. (findings F24)
- **04.10** The leave offer is made once per company. The second "price is too high" goes straight to the cancellation request.
- **04.11** A failed payment marks the subscription `past_due` in our database straight away (webhook).
- **04.12** While past due, the sidebar chip reads "Your payment is due", and Billing shows "Payment required" with "Pay your pending invoice" (Stripe's hosted invoice) and "Update payment method". The failed bill has its own "Pay now".
- **04.13** Paying the failed bill makes the subscription `active` again by itself; the chip and the Pay now link go.
- **04.14** The first-rental walkthrough steps aside while a payment is due and never runs on Billing or Settings; it never moves a company off those pages. (findings F26)
- **04.15** The "Your subscription is active" greeting is shown only for an `active` or `trialing` subscription; its amount is labelled "Plan price". (findings F27)

## Worked examples

Worked by hand. Starter $129.00, Growth $229.00.

| # | Case | Working | Result |
|---|---|---|---|
| 1 | Northwind next bill with the $20 add-on added (Starter $99 test plan, 3 licence checks at $3.49) | 9900 + 2000 − 2000 + 3 × 349 | $109.47 |
| 2 | The same after moving to Growth | 22900 + 2000 − 2000 + 1047 | $239.47 |
| 3 | Leave offer, Starter with BF30 and the 30% reward | 12900 − 3870 = 9030; − 10% (903) = 8127; − 30% (2438.1 → 2438) | $56.89 |
| 4 | A downgrade Growth → Starter in the same period, today (what it does now; D9 says it should not) | −22900 + 12900 | −$100.00 credit (F29) |

## Database

None.

## Functions

`change-subscription-plan-v2`: 04.1, 04.3–04.6 (deployed to staging 30 Nov). `integration-billing`: 04.7, 04.8 (unchanged).

## Screens

Portal: `upgrade-dialog-v2.tsx` (04.3), `cancel-flow-dialog-v2.tsx` (04.9), `(dashboard)/layout.tsx` and `hooks/use-first-rental-tour.ts` (04.14), `subscription/subscription-activated-dialog.tsx` (04.15).

## Money and safety

04.3 charges the saved card without Stripe's own page. It happens only after the company confirmed the amount in our dialog, and `pending_if_incomplete` keeps the old plan when the charge fails, so a company is never moved to a plan it has not paid for.

## Proof

| Statement | Proved by |
|---|---|
| 04.1, 04.3, 04.4, worked example 2 | Live on staging Northwind, 30 Nov: Starter → Growth with the add-on, $130.00 paid, add-on and free month kept, next bill $239.47 (findings F28) |
| 04.7, 04.8, worked example 1 | Live on staging Northwind (Stripe's preview of the next bill) |
| 04.9, 04.10, worked example 3 | Live on ray2 (Hamza Both Rounds); Stripe's next bill $56.89 |
| 04.11–04.13 | Live on ray2 (Hamza Email Test): failed bill, chip, Payment required, Hamza paid $69.98 on Stripe's page, active again |
| 04.14, 04.15 | Live on ray2 after the fix (Hamza Email Test, Hamza Ref Test) |
| 04.2, 04.5, 04.6 | QA report (not yet exercised by hand) |
| Worked example 4 | Stripe's preview on staging Northwind (F29, to be built) |

## Not in this spec

Downgrade at the end of the period (D9, F29). Billing emails (D13, F30). Retrying a failed card every day (F30). Add-ons for every v2 company and the premium add-ons' prices (G4, G5). Credits (G1–G3). Pausing (M5), the grace window running out, cancelling with an add-on (S5), refunds and disputes (G10). These are checked or built next.
