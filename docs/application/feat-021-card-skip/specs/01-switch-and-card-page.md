# Spec 01 · The switch and the card page

**Feature:** feat-021 · **PRD stories:** 1, 2 and the rules · **Status:** Built (not deployed)

## What this covers

The super-admin switch, and what the signup's card step shows when it is on: "Skip for now, I'll
add it later", the "trial is free until" line, Apple Pay and Google Pay, and no leave popup after a
skip.

## Behaviour

- **01.1** `admin_settings.card_skip_enabled` (default **off**) is the one switch. Super admin → Settings → Signup → "Card step" turns it on and off for every row. `card_skip_enabled()` (anon-callable) is true when any row is on.
- **01.2** Off: the card step is exactly as today. No link, no new line, the server refuses a skip (spec 02).
- **01.3** On, on a free-trial card step: under the main button ("Start my 14-day free trial", unchanged) a smaller link "Skip for now, I'll add it later" (`data-testid="skip-card"`).
- **01.4** On: above the card form, "No charge today. Your trial is free until [trial end date]." (`skip-trial-free-until`). The New Year price shows exactly as now.
- **01.5** Apple Pay and Google Pay are in the card form (Payment Element wallets `auto`, shown only where the device supports them). Inside the Facebook / Instagram app they can't show; the "email me a link to finish in Safari" panel stays above the form.
- **01.6** Pressing Skip: the leave popup never shows to that person (marked seen, and the step's "covered" state); the build screen opens and its first line says "Starting your free trial · No card needed today." Since 24 Dec 2026 there are no step lines: the loading screen says "Starting your free trial…", then feat-001 spec 02.14.
- **01.7** The website reads the switch at most once a minute and treats any failure as off.
- **01.8** The landing page and `/turo-alternative` always say the trial needs no card, at the top ("No credit card required") and at the prices ("No card needed to start"), whatever the switch says. Signup has had no card page since 22 Dec 2026, so "card required" was not true (29 Dec 2026).

## Worked examples

None (no money).

## Database

`admin_settings.card_skip_enabled`, `card_skip_enabled()` (migration `20261203120000_card_skip.sql`).

## Functions

None for this spec (signup-provision checks the switch, spec 02).

## Screens

`apps/web`: `steps/payment-step.tsx`, `onboarding-screen.tsx`, `onboarding-provider.tsx` (`skipCard`), `provisioning-screen.tsx`, `lib/card-skip.ts`. `apps/admin`: `components/admin/card-skip-switch.tsx` in `settings-pages.tsx`.

## Money and safety

Nothing is charged. Off is the default and is what any failure reads as.

## Proof

| Statement | Proved by |
|---|---|
| 01.8 | `evals/01-switch-and-card-page.test.ts` |
| 01.1, 01.2, 01.7 | `evals/01-switch-and-card-page.test.ts` (source) and `evals/staging.mjs` (the RPC on staging) |
| 01.3–01.6 | `evals/01-switch-and-card-page.test.ts` (source); QA report (screens, iPhone, Facebook app) |

## Not in this spec

What the server does with a skip (02).
