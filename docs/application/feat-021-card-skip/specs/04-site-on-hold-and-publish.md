# Spec 04 · The booking site on hold, and Publish

**Feature:** feat-021 · **PRD story:** 6 · **Status:** Built (not deployed) · **Decision:** Haris, 3 Dec 2026: "Opening soon" page

## What this covers

What the public sees on a skipper's booking site, how the owner previews it, and "Publish".

## Behaviour

- **04.1** While `tenants.booking_site_held` is true, every page of the company's booking site shows "Opening soon" with the company's name and logo, and nothing to book (`/opening-soon`, not indexed).
- **04.2** The owner sees the real site with their private link `?preview=<token>` (checked by `booking_preview_ok()`; the token itself is never readable with the public key). The link sets a cookie for the rest of the visit. The portal's visual editor (`?cms-edit=1`) keeps working.
- **04.3** In the portal, **Publish** (the visual editor's main button, which reads "Publish your site" while the site is held; a page's "Publish" bar; the sidebar's page switch) first opens the Add card window (03.13): "Save a way to pay and your booking site goes live. No charge until [date]." After the card is added, the publish goes ahead in the same click. Closing the form publishes nothing.
- **04.4** Adding the card from anywhere (banner, an email, Publish) lifts the hold (`platform-card` `finish`); the public site shows the real pages within a minute.
- **04.7** A card added any other way lifts the hold too: Stripe's own billing page or a new subscription (`subscription-webhook`, when Stripe reports a live subscription with a card, or a new default card on its customer, which is all it reports for a card added under Wallet), and opening the card form when a card is already on file (`platform-card` `start`).
- **04.5** A company with no hold publishes exactly as before.
- **04.6** A booking site running before the database change keeps working (the middleware reads without the column if it is missing).
- **04.8** The first tour's booking site step says "Your booking site is ready to set up" and that visitors see "Opening soon" until a card is added, while the site is on hold. With no hold it says "Your booking site is already live", as before (29 Dec 2026).

## Worked examples

| # | Held | Request | Shows |
|---|---|---|---|
| 1 | yes | `/` | Opening soon |
| 2 | yes | `/fleet?preview=<right token>` | the real page (cookie set) |
| 3 | yes | `/fleet?preview=<wrong token>` | Opening soon |
| 4 | yes | `/?cms-edit=1` | the real page (editor) |
| 5 | no | `/` | the real page |

## Database

`tenants.booking_site_held` (granted to anon), `booking_preview_token` (not granted), `booking_preview_ok(slug, token)`.

## Functions

`platform-card` (`finish` lifts the hold, and `start` when a card is already there; `preview` returns the token to the company's admins). `subscription-webhook` (lifts the hold when Stripe reports the card).

## Screens

Booking: `src/middleware.ts`, `src/app/(held)/opening-soon/page.tsx`. Portal: `hooks/use-card-for-publish.ts` in `cms-visual-editor.tsx`, `cms-page-editor.tsx`, `app-sidebar-v2.tsx`.

## Money and safety

No money. Nobody can book on a held site except through the owner's preview.

## Proof

| Statement | Proved by |
|---|---|
| 04.8 | `evals/04-site-on-hold-and-publish.test.ts` (source); QA report item 19 |
| 04.1–04.7 | `evals/04-site-on-hold-and-publish.test.ts` (source); `evals/staging.mjs` (`booking_preview_ok` on staging); QA report (ray1 booking site, Publish) |

## Not in this spec

The card form itself (03).
