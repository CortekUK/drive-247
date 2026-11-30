# Spec 04 · Campaigns

**Feature:** feat-002 · **PRD stories:** 21–28 · **Status:** Built (not deployed)

## What this covers

Campaigns Ghulam creates in super admin, how the site finds the running one, and Black Friday as the first campaign. In code a campaign is a **site offer** (`platform_site_offers`), because `platform_promo_codes.kind = 'campaign'` already means "a promo code our team made".

## Behaviour

- **04.1** A campaign has a name, a promo code (a word from the Codes tab, kind `campaign`), a start and an end, a banner line, a headline, small print, an optional leave offer code, and a status: draft, scheduled or stopped.
- **04.2** Saving is refused when the name, the code, the start, the end, the banner line, the headline or the small print is missing, when the end is not after the start, or when the code is not an active campaign code.
- **04.3** Two scheduled campaigns may not overlap. The function refuses in words naming the other campaign; the database refuses too (an exclusion constraint). Touching windows (one ends as the next starts) are allowed. Drafts never block.
- **04.4** A campaign runs from its start (inclusive) to its end (exclusive), only while scheduled.
- **04.5** Saving a scheduled campaign sets its code's `expires_at` to the campaign's end, so the two end at the same moment.
- **04.6** Stopping a campaign early marks it stopped and sets its code's `expires_at` to that moment.
- **04.7** Only a draft can be deleted.
- **04.8** `promo-code-lookup` `{ action: "current_offer" }` returns the running campaign (its code, words, end and the code's offer) and the leave offer code, or `campaign: null`. It is not rate-limited.
- **04.9** `current_offer` honours a test clock (`now`) on the staging project only.
- **04.10** The landing page shows the banner and the campaign prices only while `current_offer` returns a campaign. Open pages ask again every minute.
- **04.11** The list shows each campaign's state (Draft, Scheduled, Running, Ended) and how many companies redeemed its code while it ran.
- **04.12** Black Friday 2026 is added by the migration as a scheduled campaign: BF30, 24 Nov 2026 00:00 UTC to 1 Dec 2026 04:59:59 UTC, with today's banner, headline and small print, and BF30 as its leave offer code. It is added only where BF30 exists.
- **04.13** The site no longer contains any campaign: `apps/web/src/lib/black-friday.ts` is removed.
- **04.14** Drafts are not readable by anyone but the service role.

## Worked examples

| Moment (UTC) | Black Friday state |
|---|---|
| 23 Nov 23:59 | scheduled (not running) |
| 28 Nov 12:00 | running |
| 1 Dec 05:00:59 | ended |

## Database

`platform_site_offers` (see migration). Exclusion constraint `platform_site_offers_no_overlap` on `tstzrange(starts_at, ends_at)` where `status = 'scheduled'` (needs `btree_gist`). RLS: `SELECT` where `status <> 'draft'`; writes by service role only.

## Functions

`admin-promo-codes`: `list_site_offers` (sales may read), `save_site_offer`, `stop_site_offer`, `delete_site_offer` (super admin). `promo-code-lookup`: `current_offer`.

## Screens

Super admin → Promo codes → **Campaigns**: a table and a dialog (no side sheet, no browser pop-up). Times are entered and shown in the browser's time zone, which is named. Landing page: the indigo bar. Card step: the campaign box.

## Money and safety

The code's end follows the campaign's end, so an old tab can never get the discount late.

## Proof

| Statement | Proved by |
|---|---|
| 04.2–04.9, 04.11, 04.12, 04.14 | `evals/04-campaigns.mjs` |
| 04.4 (window math) | `evals/02-money.test.ts` |
| 04.13 | `evals/04-campaigns.mjs` (source check) |
| 04.10 | QA report |

## Not in this spec

Which code wins during a campaign (05).
