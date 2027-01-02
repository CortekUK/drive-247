# Spec 02 · Landing in the portal after the card

**Feature:** feat-001 · Account creation and the account · **PRD stories:** 1, 2 · **Status:** Draft

## What this covers

What happens between the card being accepted and the person using their portal: the build
screen, Bryan's call offer, and being signed in to `{slug}.portal.drive-247.com` without a
password.

## Behaviour

- 02.1 After `signup-provision` succeeds, it always returns a one-time `portalSignInUrl` (a magic
  link to `{portalUrl}/login`). The `SIGNUP_PORTAL_MAGICLINK` switch is removed.
- 02.2 Opening that link signs the person in to their own portal. They are never shown a password
  field on the way.
- 02.3 The link works once. Opening it again shows the normal login page.
- 02.4 The link only signs in to the portal of the company just created; on another company's
  portal it is refused (the existing wrong-portal sign-out).
- 02.5 ~~The build animation and Bryan's call offer still show before the portal; "Not now" goes
  straight on to the portal. While the offer shows its two buttons it has no cross (Ghulam, 23 Dec 2026).~~
  Removed 24 Dec 2026 (Neema and Ghulam): see 02.14.
- 02.6 If making the link fails, the person is sent to `{portalUrl}/login?email=…` and can use the
  sign-in code (spec 05).
- 02.7 The new company's portal is on the site the signup came from, picked from the fixed list in
  `_shared/drive247-sites.ts` (review 1, answer 2.2): drive-247.com or www → `{slug}.portal.drive-247.com`;
  staging → `{slug}.portal.staging.drive-247.com`; ray1, ray2, ray3 → `{slug}.portal.rayN.drive-247.com`;
  `http://localhost:4003` → `http://{slug}.portal.localhost:4002`.
- 02.8 A signup from any other address (not on the list, or the right host on the wrong scheme) gets
  the portal from `PORTAL_ROOT_DOMAIN`, as before review 1. An address the browser sends is never
  used unless it is on the list.
- 02.9 Someone coming back to a signup whose company already exists (a second tab, a retry, a
  Google account that signed up before) gets the portal of the site they came back on, by the same
  list, not the address saved on the first run: a company set up from ray3 and reopened from ray2
  opens on `{slug}.portal.ray2.drive-247.com`. A saved one-time link that points at the old address is
  dropped. From an address not on the list, the saved address stands. Such a Google account is not
  asked to name a company again; it goes straight to the one it has (found on ray2, 28 Nov).
- 02.10 ~~Someone who said "Book a call" gets Bryan's calendar once the portal is built, over "You're
  live.". It is the portal's calendar (feat-004 spec 09), the same in look, words, steps and free
  times (Ghulam, 23 Dec 2026). The outside LeadConnector calendar is no longer used in the signup.~~
  Removed 24 Dec 2026 (Neema and Ghulam): see 02.14.
- 02.11 ~~The signup books through the portal's own `book_onboarding_call`, so a time taken in the
  signup is taken in the portal, and the portal's card shows the booked call.~~
  Removed 24 Dec 2026 (Neema and Ghulam): see 02.14.
- 02.12 The apps do not share code, so the signup has a copy of the calendar
  (`apps/web/src/components/onboarding/call-calendar`). The two change together: the time and
  calendar-link files are identical, and the calendar differs only in where the person's name and
  email come from.
- 02.13 ~~The cross, or "Done" after booking, goes on to the portal. A tap beside the window does not
  close it, so nobody leaves the signup by accident.~~
  Removed 24 Dec 2026 (Neema and Ghulam): see 02.14.
- 02.14 From "Create my workspace" to the portal there is one screen: the logo, and one line under it.
  "Starting your free trial…" while the account and the trial are made, "Building your portal…" while the
  company is made, then "Opening your portal…". No steps, no call offer, no cross. It is one screen that stays: only the
  line changes. The portal's own first screen is the same logo with the same last line.
  Since 2 Jan 2027 (Neema) the card step comes first, straight after "Create my workspace"
  (feat-048 spec 04). This one screen starts once a card is saved or "Skip for now" is pressed, and
  its first line is then "Building your portal…".
- 02.15 The portal opens by itself as soon as it is ready. If the build fails, the screen shows what
  went wrong with "Try again", "Email support" and a cross.
- 02.16 Before the portal opens, only what it needs is done: the account, the trial, the company, its
  owner, its plan and the sign-in link. The booking site's starter pages, the welcome email,
  the notice to our team, the Stripe labels and the ad reports are finished on the server after that,
  whether or not the tab is still open.
- 02.17 A trial younger than two minutes at the end of signup keeps its end date. An older one (someone
  who came back later) starts again from now, as before.
- 02.18 `signup-begin`, `signup-begin-oauth`, `signup-payment-intent-v2` and `signup-provision` run in
  the database's region (eu-west-2), wherever the visitor is.
- 02.19 While the logo is on screen the browser already loads the files the dashboard is made of
  (`/api/portal-files`, `lib/portal-warm.ts`), from the address the new portal will have. The list is
  only ever read from our own sites. If it fails, the portal loads its files when it opens.
- 02.20 The sign-in link opens the dashboard directly, not the sign-in page first. The database's list of
  allowed addresses must include `https://*.portal.<site>/` (staging does; check production before the relay).
- 02.21 The trial step (`signup-payment-intent-v2`) looks up the price and the coupon while the Stripe
  customer is made, and writes the customer's notes and the attempt record after it has replied.

## Worked examples

None.

## Database

None.

## Functions

`signup-provision`: `portalSignInUrl` is always set on success, from
`auth.admin.generateLink({ type: "magiclink", redirectTo: `${portalUrl}/login` })`.

## Screens

`apps/web/src/components/onboarding/provisioning-screen.tsx` (one logo screen). Portal `app/(auth)/login/page.tsx` accepts the link's session.

## Money and safety

The link is a credential. It is single use, short lived (Supabase's link expiry), and only
returned to the session that owns the company.

## Proof

| Statement | Proved by |
|---|---|
| 02.1, 02.3 | `evals/02-landing-in-the-portal.mjs` |
| 02.7, 02.8, 02.9 | `evals/02-sites.test.ts` (Vitest, the fixed list itself) and the QA report (a signup on ray2 lands on portal.ray2; a returning Google signup on ray2 opens portal.ray2) |
| 02.14, 02.15, 02.19, 02.20, 02.21 | QA report (a screen, and timing on a real connection) |
| 02.16, 02.17, 02.18 | `evals/02-landing-in-the-portal.mjs` |
| 02.2, 02.4, 02.6 | QA report (crosses two sites in a browser) |
| 02.12 | `evals/02-call-calendar.test.ts` (Vitest, compares the two copies) |

## Not in this spec

The quick tour (not this feature). The verify window after the tour (03).
