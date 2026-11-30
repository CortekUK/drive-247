# Promo codes, campaigns and referrals · 2 statements not proved on merged staging

For Hamza. Written Monday 30 Nov 2026.

## What happened

On 30 Nov all four features were merged into `staging` (commit `bba2bc14`). Ghulam asked for every feature's evals to be run on the merged code before it went to production.

| Feature | Result on merged staging |
|---|---|
| 001 Account creation | `62/62 statements proved` |
| 002 Promo codes, campaigns and referrals | `51/53 statements proved  FAILED` |

Ghulam decided to merge to production anyway. The two below are now owed.

## The 2 statements

Both are in `05-which-code-wins.mjs`.

| No. | Statement | What the run said |
|---|---|---|
| 05.4 | During a campaign the lookup refuses another code with campaign_applied | "a real campaign (Black Friday 2026) is running on staging: run this eval when none is" |
| 05.2 | The server credits a carried referral during a campaign (metadata + engine) | "set up": it could not start, for the same reason |

## Why

The eval makes its own test campaign. It refuses to do that while a real campaign is live on staging, so it does not disturb it. Black Friday 2026 is on staging as a scheduled campaign and ends on **1 Dec 2026 at 04:59 UTC** (30 Nov, 11:59pm ET).

So this is the same result you had on your own branch on 29 Nov. It does not say the merge broke anything. It says these two have never been shown to pass.

## What to do

1. After Black Friday has ended on staging (from Tuesday 1 Dec, 10:00 Pakistan time), check out the merged code: bring `staging` into `ray2`.
2. Run `npm run eval -- feat-002`.
3. If it ends `53/53 statements proved`, commit the new `evals/RESULTS.md` and say so in the group.
4. If 05.2 or 05.4 still fail, that is a real fault. Fix it on `ray2` and tell Ghulam the same day, because the code is already in production.

Worth thinking about: an eval that can only run when no campaign is live will be blocked again at the next campaign. A test clock, or a test campaign that does not clash with a real one, would let it run any day.

## One more thing from the run: the clean-up

`03-referrals.mjs` proved 9/9 but its clean-up failed:

```
update or delete on table "tenants" violates foreign key constraint
"referral_savings_tenant_id_fkey" on table "referral_savings"
```

The eval's test company ("Eval referrer") had a row in `referral_savings`, and the clean-up does not delete from that table before deleting the company. The leftover company was removed by hand on 30 Nov.

Please add `referral_savings` to the clean-up. It likely showed up now because the scheduled jobs on staging were switched on that day, so the referral job ran while the eval's company existed.

## Also from the merge

- Six of your functions on staging were still running the rounding rule from before your last fix (29 Nov, 02:46). They were redeployed on 30 Nov, with three more for the 27-day trial cap. After a change to a shared file, every function that uses it needs redeploying.
- Your feature numbers stay 001 and 002. Haris is 003, Hamna's call booking is 004.

Keys and tokens are never kept in this folder.
