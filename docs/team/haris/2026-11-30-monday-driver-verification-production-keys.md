# Driver verification, part 1 · Keys production needs

For Haris. Written Monday 30 Nov 2026.

## Where things stand

Driver verification, part 1, was merged to production on 30 Nov. It stays **Northwind only**, on staging and on production. No other company sees it.

On production it does not work yet, because production has no Didit or RentID keys. Staging has test keys; those must never be copied to production.

**No key is ever written in this file, in the repo, or in the group.** This file lists names only. Values go straight into Supabase.

## What production is missing

These are edge function secrets on the production Supabase project.

| Secret | What it is | Where the value comes from |
|---|---|---|
| `DIDIT_API_KEY` | Drive247's live Didit key. Every company uses this one account (decision D21). | Didit console, the live application |
| `DIDIT_WORKFLOW_ID` | The id of the live Didit workflow that sets which checks run | Didit console. The live workflow must be built to match the test one. |
| `DIDIT_WEBHOOK_SECRET` | The secret Didit signs its webhooks with | Didit console, shown when the live webhook is added |
| `RENTID_API_KEY` | Drive247's live RentID key | RentID account |
| `RENTID_WEBHOOK_SECRET` | The secret RentID signs its webhooks with | RentID account, when the live webhook is added |

Already done on production on 30 Nov, nothing needed from you:

| Item | State |
|---|---|
| The database change, the five `verification-v2*` functions, the private `verification-documents` bucket, the price list | Done |
| `VERIFICATION_SWEEP_SECRET` and its matching row in `private.platform_config` | Done, with a fresh value made for production |
| The `verification-v2-sweep` scheduled job, every 5 minutes | Done. Its first run, at 13:15 UTC, succeeded. |

## Room for the keys

Supabase allows 100 secrets per project and production was full. Ghulam had six old ones removed on 30 Nov (four Veriff, `TWILIO_WHATSAPP_NUMBER`, `META_WHATSAPP_CONFIG_ID`). One slot went to the sweep secret. **Exactly five are left, which is the five keys above.** Do not add a sixth name; if the design needs one, tell Ghulam first so another old secret can be removed.

## What you need to do

| # | Step | Who |
|---|---|---|
| 1 | In Didit, create the live application and a live workflow with the same checks as the test one | Haris |
| 2 | In Didit, add the live webhook: `https://hviqoaokxvlancmftwuo.supabase.co/functions/v1/verification-v2-didit-webhook` | Haris |
| 3 | In RentID, get the live key and add the live webhook: `https://hviqoaokxvlancmftwuo.supabase.co/functions/v1/verification-v2-rentid-webhook/<check id>` (confirm the exact form RentID wants against your spec) | Haris |
| 4 | Send Ghulam the five values privately, not in the group and not in a file in the repo | Haris |
| 5 | Ghulam (or Claude on his word) sets the five secrets on production | Ghulam |
| 6 | One real check on the Northwind tenant in production, then tick part 3 of the QA report | Haris |

## Things to settle while doing this

| Question | Why it matters |
|---|---|
| Does Didit bill the live account from the first check? | The standard check is free to companies; Drive247 pays about $0.33 each. |
| Is the RentID live account approved for licence status checks in every state we serve? | Your evals showed the RentID test side leaving licence and driving checks pending. |
| Does the code refuse a test key on production and a live key on staging? | It checks for `sk_test_` in one place. Confirm it covers both directions. |

## Until the keys are in

On production, a Northwind staff member who presses Verify will get an error. That is accepted for now. Nobody else can reach the feature.

Keys and tokens are never kept in this folder.
