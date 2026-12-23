# Spec 07 · Blocking a customer from the list

**Feature:** feat-024 · Customers · **PRD stories:** 7, 17, 18 · **Status:** Built

## What this covers
Blocking and unblocking on the Customers list, the "Blocked" filter that replaces the Blocked Customers page, the blocked IDs window, and the invite link card beside the graph (Ghulam, 23 Dec 2026). The Blocked Customers page stays for companies still on the old portal.

## Behaviour
- **07.1** Blocking a customer marks them blocked, with the reason and the time.
- **07.2** Blocking a customer adds their licence and ID number to the company's blocked IDs.
- **07.3** Unblocking clears the block and its reason, and takes their licence and ID number off the blocked IDs.
- **07.4** A viewer cannot block or unblock a customer, by any route.
- **07.5** Staff of another company cannot block or unblock this company's customer.
- **07.6** Every row of the Customers list ends with a Block button, or Unblock when the customer is blocked. Pressing it does not open the customer.
- **07.7** Block asks for a reason and does nothing until one is typed. Unblock asks to confirm first.
- **07.8** User type in the filters offers All, Authenticated, Guest and Blocked. The first three leave blocked customers out; Blocked shows only them, each with the reason under the name.
- **07.9** Blocked is offered only to staff who may see Blocked Customers. The buttons show only to staff who may edit it.
- **07.10** There is no Blocked Customers page or icon. Its old address opens the Customers list with the Blocked filter on.
- **07.11** While the Blocked filter is on, a Blocked IDs button opens the list of refused numbers, where one can be removed or added by hand.
- **07.12** Adding a licence or ID card number blocks every customer of the company who has it, and removing it unblocks the ones it blocked.
- **07.13** The card beside the graph is Invite link, and pressing it opens the invite link window.
- **07.14** On a phone, the button sits in the top corner of each customer's card and covers no text.
- **07.15** A manager can block only with edit access to Customers or Blocked Customers.
- **07.16** Head admins, admins and ops can block; a signed-in person who is not staff cannot.

## Worked examples
None.

## Database
Tables unchanged: `customers.is_blocked`, `blocked_at`, `blocked_reason`, and `blocked_identities`.

Migration `supabase/migrations/20261223100000_block_customer_rights.sql`: `can_block_customers(tenant)` (super admin; head admin, admin or ops of that company; a manager with edit access to Customers or Blocked Customers), checked by both functions below.

## Functions
- `block_customer(p_customer_id, p_reason, p_blocked_by)` and `unblock_customer(p_customer_id)`, which refuse anyone `can_block_customers` does not allow; called by the list and by the customer's own page through `use-customer-blocking.ts`.

## Screens
- Portal `/customers`: `app/(dashboard)/customers/page.tsx`, `customers-v2/customers-filter-panel.tsx`, `block-customer-dialog-v2.tsx`, `blocked-ids-dialog.tsx`; the card is `HERO_CARD.customers` in `lib/featured-cards.ts`.
- Portal `/blocked-customers`: sends v2 to `/customers?userType=Blocked`.

## Money and safety
No money. A block stops new bookings, so 07.4 and 07.5 matter: only this company's staff who may edit can set or lift one.

## Proof
| Statement | Proved by |
|---|---|
| 07.1 – 07.5, 07.15, 07.16 | `evals/07-blocking.mjs` |
| 07.6 – 07.14 | QA report (what a person sees and presses) |

## Not in this spec
The Block switch and Blocklist on the customer's own page (02.13), and the import, tour and add-customer screens.
