# Buying credits from an old tab · No more bare error

For Haris. Written Thursday 3 Dec 2026.

## What happened

On 3 Dec, globalmotiontransport (portal on its own domain, `portal.globalmotionrentals.com`) clicked "Buy 400 credits" and got **"Edge Function returned a non-2xx status code"**.

Credits were retired for every company that day (feat-005, Ghulam's D3/D7). `create-credit-checkout` was deployed to production at 12:37 UTC and now refuses every purchase. The portal without credits went live about 10 minutes later. The company's tab had been open since before that, so it still showed the Buy button. When a function answers with a failure status, the old page can only show that bare sentence.

## The fix

The old page's code can't be changed. So the function now always answers **200**, in a shape the old page already handles:

| Where the click came from | Answer | What the old tab does |
|---|---|---|
| A drive-247.com portal, or a company's own portal domain (`tenants.custom_portal_domain`) | `{ url: "<that portal>/subscription" }` | Loads Billing. That's a full page load, so the tab picks up the current portal, where credits are gone. |
| Anywhere else | `{ error: "Credits are no longer needed. E-signatures, verifications and messages are now included in your plan." }` | Shows that sentence in a toast. |

Code: `supabase/functions/_shared/credits-retired.ts` and the top of `supabase/functions/create-credit-checkout/index.ts`. Nothing is sold, and Stripe is never called.

## Checked

- 10 cases of the origin rule. These include a lookalike domain (`evil-drive-247.com`), plain http, and no origin at all.
- Staging, called for real: a drive-247 portal origin gets `url`; an unknown origin gets the sentence. Both return 200.
- Production, after the deploy: see the commit message.

Only `create-credit-checkout` refused because of the retirement. Every other credits path was changed to charge nothing, so it doesn't fail.
