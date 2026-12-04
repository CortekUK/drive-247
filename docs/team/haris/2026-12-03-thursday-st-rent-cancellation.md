# St Rent · Trial cancelled at the owner's request

For Haris. Written Thursday 3 Dec 2026.

## The request

St Rent was on the free trial, due to end on 10 Dec. The owner asked to cancel by email. The team called and got no answer. The team then emailed back to ask why they were leaving. No reason came back, and the owner insisted on cancelling. The same owner had also filed a cancellation request inside the portal on 25 Nov, a few minutes after signing up.

| | |
|---|---|
| Company | st rent (`st-rent`) |
| Tenant id | `06f258c7-1d29-46a0-bf55-c23f004e69f4` |
| Stripe account | UAE, live |
| Subscription | `sub_1UfpMaQxk7lWkIyiWiRr2k6X`, Starter, $129/month, card on file |
| Trial end | 9 Dec 2026, 23:12 UTC (6:12pm ET) |

## What was done (3 Dec 2026, 16:13 UTC)

| Step | Result |
|---|---|
| Stripe: `cancel_at_period_end: true` | `cancel_at` = 9 Dec 2026 23:12 UTC, the moment the trial ends. The subscription ends then, with no charge. |
| Stripe metadata | `d247_cancel_request_id` = the portal request id, plus a note that the owner asked by email |
| `tenant_subscriptions.cancel_at` | Set to 9 Dec 2026 23:12 UTC, so super admin shows it at once |
| Portal request `a3d92b3c-d715-4077-86a2-4697ef90401c` (`go_live_requests`, type `subscription_cancellation`) | `pending` → `approved` |
| `audit_logs` | `subscription_cancellation_approved` row added |

The owner keeps access until the trial ends. On 9 Dec, Stripe ends the subscription and the webhook marks it canceled. The portal then shows the expired screen.

## How

This is the same path `approve-cancellation-request` (feat-005) takes: end at period end, no refund, and no cut-off today. That function is not on production yet, so a one-off function ran it once. That function was deleted from production right after and was never committed.

No email was sent from the platform. The team already replied by email.

## To undo before 9 Dec

Set `cancel_at_period_end: false` on the subscription in Stripe (UAE live dashboard). The webhook clears `cancel_at`. After 9 Dec the subscription can't be restored, and the owner would need to sign up again.

## Check on 10 Dec

- `tenant_subscriptions` for St Rent shows `canceled`.
- No invoice was paid on the subscription.
