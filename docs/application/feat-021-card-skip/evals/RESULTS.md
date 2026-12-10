# Eval results · feat-021-card-skip

**FAIL** · 38/46 statements proved · 67 checks · 2026-12-10 14:48 UTC

Run on staging by `npm run eval -- feat-021`, at commit `cbd7ac0bf` on `haris/feat/meta-every-trial` (with uncommitted changes).
This file is written by the command. Do not edit it by hand.

| Statement | Result | Checks | Eval |
|---|---|---|---|
| 01.1 | pass | 1 | `01-switch-and-card-page.test.ts` |
| 01.2 | pass | 1 | `01-switch-and-card-page.test.ts` |
| 01.3 | FAIL | 1 | `01-switch-and-card-page.test.ts` |
| 01.4 | FAIL | 1 | `01-switch-and-card-page.test.ts` |
| 01.5 | pass | 1 | `01-switch-and-card-page.test.ts` |
| 01.6 | pass | 1 | `01-switch-and-card-page.test.ts` |
| 01.7 | pass | 1 | `01-switch-and-card-page.test.ts` |
| 02.1 | pass | 6 | `02-skip-builds-the-portal.test.ts` |
| 02.2 | pass | 1 | `02-skip-builds-the-portal.test.ts` |
| 02.3 | pass | 1 | `02-skip-builds-the-portal.test.ts` |
| 02.4 | pass | 1 | `02-skip-builds-the-portal.test.ts` |
| 02.5 | FAIL | 1 | `02-skip-builds-the-portal.test.ts` |
| 02.6 | pass | 1 | `02-skip-builds-the-portal.test.ts` |
| 02.7 | FAIL | 1 | `02-skip-builds-the-portal.test.ts` |
| 02.8 | pass | 1 | `02-skip-builds-the-portal.test.ts` |
| 03.1 | FAIL | 5 | `03-banner-and-add-card.test.ts` |
| 03.2 | pass | 1 | `03-banner-and-add-card.test.ts` |
| 03.3 | pass | 1 | `03-banner-and-add-card.test.ts` |
| 03.4 | pass | 1 | `03-banner-and-add-card.test.ts` |
| 03.5 | pass | 1 | `03-banner-and-add-card.test.ts` |
| 03.6 | pass | 1 | `03-banner-and-add-card.test.ts` |
| 03.7 | pass | 1 | `03-banner-and-add-card.test.ts` |
| 03.8 | FAIL | 1 | `03-banner-and-add-card.test.ts` |
| 04.1 | pass | 1 | `04-site-on-hold-and-publish.test.ts` |
| 04.2 | pass | 1 | `04-site-on-hold-and-publish.test.ts` |
| 04.3 | pass | 1 | `04-site-on-hold-and-publish.test.ts` |
| 04.4 | pass | 1 | `04-site-on-hold-and-publish.test.ts` |
| 04.5 | pass | 1 | `04-site-on-hold-and-publish.test.ts` |
| 04.6 | pass | 1 | `04-site-on-hold-and-publish.test.ts` |
| 05.1 | pass | 1 | `05-reminder-emails.test.ts` |
| 05.2 | pass | 8 | `05-reminder-emails.test.ts` |
| 05.3 | pass | 1 | `05-reminder-emails.test.ts` |
| 05.4 | pass | 1 | `05-reminder-emails.test.ts` |
| 05.5 | pass | 2 | `05-reminder-emails.test.ts` |
| 05.6 | pass | 1 | `05-reminder-emails.test.ts` |
| 05.7 | FAIL | 1 | `05-reminder-emails.test.ts` |
| 06.1 | pass | 1 | `06-tracking.test.ts` |
| 06.2 | pass | 1 | `06-tracking.test.ts` |
| 06.3 | pass | 1 | `06-tracking.test.ts` |
| 06.4 | pass | 1 | `06-tracking.test.ts` |
| 06.5 | FAIL | 1 | `06-tracking.test.ts` |
| 06.6 | pass | 1 | `06-tracking.test.ts` |
| 07.1 | pass | 1 | `07-admin-signups.test.ts` |
| 07.2 | pass | 5 | `07-admin-signups.test.ts` |
| 07.3 | pass | 1 | `07-admin-signups.test.ts` |
| 07.4 | pass | 1 | `07-admin-signups.test.ts` |

## What failed

- **01.3** the link under the main button, which keeps its words (`01-switch-and-card-page.test.ts`): AssertionError: expected '"use client";\n\n/**\n * Step 2 of th…' to contain 'Skip for now, I\'ll add it later'
- **01.4** above the form: No charge today. Your trial is free until [date] (`01-switch-and-card-page.test.ts`): AssertionError: expected '"use client";\n\n/**\n * Step 2 of th…' to contain 'data-testid="skip-trial-free-until"'
- **02.5** tenant_subscriptions as today: card fields only when there is a card (`02-skip-builds-the-portal.test.ts`): AssertionError: expected '// ==================================…' to contain 'const card = await resolveCard(stripe…'
- **02.7** the answer says cardSkipped and gives no StartTrial id (`02-skip-builds-the-portal.test.ts`): AssertionError: expected '// ==================================…' to contain 'const trackStartTrial = trackMeta && …'
- **03.1** #1 now 2026-12-03T12:00:00Z: Your free trial ends on 17 December (14 days left). Add a card to keep your account and booking site. (`03-banner-and-add-card.test.ts`): AssertionError: expected 'Your free trial ends on December 17 (…' to be 'Your free trial ends on 17 December (…' // Object.is equality
- **03.1** #2 now 2026-12-14T12:01:00Z: Your account closes on 17 December (3 days left). Add a card to keep your account and booking site. (`03-banner-and-add-card.test.ts`): AssertionError: expected 'Your account closes on December 17 (3…' to be 'Your account closes on 17 December (3…' // Object.is equality
- **03.1** #3 now 2026-12-16T13:00:00Z: Your account closes on 17 December (1 day left). Add a card to keep your account and booking site. (`03-banner-and-add-card.test.ts`): AssertionError: expected 'Your account closes on December 17 (1…' to be 'Your account closes on 17 December (1…' // Object.is equality
- **03.8** ?addCard=1&src= opens the form and is taken off the address (`03-banner-and-add-card.test.ts`): AssertionError: expected { Object (title, line) } to deeply equal { Object (title, line) }
- **05.7** the button: a hashed token, a fresh sign-in link, the card form open (`05-reminder-emails.test.ts`): AssertionError: expected '/**\n * card-link · feat-021: the "Ad…' to contain 'const next = `/?addCard=1&src=${encod…'
- **06.5** PostHog: signup_card_skipped, card_added_later, card_reminder_email_sent; production only (`06-tracking.test.ts`): AssertionError: expected '"use client";\n\nimport {\n  createCo…' to match /captureSignup\("signup_card_skipped",…/
