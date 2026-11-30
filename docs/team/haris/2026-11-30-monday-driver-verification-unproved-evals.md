# Driver verification, part 1 · 11 statements not proved on merged staging

For Haris. Written Monday 30 Nov 2026.

## What happened

On 30 Nov all four features were merged into `staging` (commit `bba2bc14`): account creation (001), promo codes (002), driver verification (003) and call booking (004). Ghulam asked for every feature's evals to be run on the merged code before it went to production.

`npm run eval -- feat-003` on merged staging ended with:

```
EVALS feat-003  127/138 statements proved  FAILED
```

Ghulam decided to merge to production anyway. These 11 are now owed.

## Why they failed

They were run on Ghulam's machine, which does not hold the Didit test keys. The evals read them from `.staging-credentials.local`:

| Name the evals read | Used for |
|---|---|
| `DIDIT_WEBHOOK_SECRET` | Signing the fake Didit webhooks the evals send |
| `DIDIT_SANDBOX_API_KEY` | Asking Didit's test side about a check |

So this run does not say your code is broken. It says these 11 have not been shown to pass on the merged code. Only a machine with those two values can prove them, and that is yours.

## The 11 statements

| No. | Statement | What the run said |
|---|---|---|
| 07.1 | The Didit check is made with our workflow, our session as vendor_data and the company in its metadata | `vendor_data`: expected the session id, got undefined |
| 07.6 | A webhook without a valid signature, or with a stale signed timestamp, is refused with 401 | No webhook secret on the machine, so nothing could be signed |
| 07.7 | The webhook's own body is never the result: a signed "Approved" for a check Didit has not finished changes nothing | Same |
| 07.8 | The company comes from our session row, never from the webhook | Same |
| 07.9 | A webhook for a finished session changes nothing and answers 200 | Same |
| 07.10 | The same webhook delivered twice gives one moment (Didit's event_id) | Same |
| 07.11 | The sweep fetches the decision when the webhook was missed | Expected 200, got 401 |
| 07.23 | A decision we could not read is Needs a look, never Verified | Session stayed `in_progress`, expected `needs_review` |
| 07.24 | Didit declining with no line we can name fails the check as "Didit declined the check" | Session stayed `in_progress`, expected `failed` |
| 07.29 | A result writes the standard_result moment, the check's lines and the statuses | Expected ten lines, finished, raw kept; got none |
| 08.2 | When the standard check fails, every premium check is not_run and never sent | Premium check stayed `pending`, expected `not_run` |

07.23, 07.24, 07.29 and 08.2 follow from the webhook ones: with no signed webhook, the session never moves on.

07.1 and 07.11 are worth a closer look. 07.1 reads the check back from Didit, and 07.11 calls the sweep; both may fail for the same missing keys, but check that they are not a real fault.

## What to do

1. Bring `staging` into `ray1` (or check out `staging`), so you are on the merged code.
2. Run `npm run eval -- feat-003`.
3. If it ends `138/138 statements proved`, commit the new `evals/RESULTS.md` and say so in the group.
4. If any of the 11 still fail with the keys in place, that is a real fault from the merge. Fix it on `ray1` and tell Ghulam the same day, because the code is already in production.

## Also from the merge

- Your two screens `billing-page-v2.tsx` and `section-verification.tsx` clashed with Hamna's tours. Both sides were kept. Open Billing and a customer's Verification section on staging and confirm your parts still look right.
- Those two files had been saved with Windows line endings, which made git see every line as changed. They are back on normal line endings. Two more of your files still have Windows line endings; please set your editor to LF.
- The feature is numbered 003. Hamna's call booking is now 004.

Keys and tokens are never kept in this folder.
