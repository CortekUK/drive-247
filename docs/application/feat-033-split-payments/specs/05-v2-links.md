# Spec 05 · v2 links

**Feature:** feat-033 · Split payments, one kind of rental, and v2 links · **PRD stories:** 23 to 27 · **Status:** Built

## What this covers
A company still on v1 reaching v2 at `v2-<slug>`, for its portal and its booking site, and what v1 shows for a rental made there.

## Behaviour
- 05.1 `v2-<slug>.portal.<site>` is the portal of the company `<slug>`, shown as v2 for that request. `<slug>.portal.<site>` is unchanged: v1 for a v1 company.
- 05.2 `v2-<slug>.<site>` is the booking site of the company `<slug>`, served as the v2 site. `<slug>.<site>` is unchanged.
- 05.3 The company, its data and its logins are the same on both addresses. Only what is shown differs.
- 05.4 The header that says "this request came in on a v2 link" is set by our own middleware and removed from whatever the browser sent.
- 05.5 Links the portal makes to the booking site from a v2 address go to the v2 booking address.
- 05.6 The booking flow's server function (`simple-booking`) answers for a v1 company when the request's Origin is that company's own v2 address, or when it is about a rental that has a payment plan. Another company's v2 address, or a look-alike host, is "not found".
- 05.7 The same Origin rule lets a v1 company's customers sign in by code, Google or Apple on its v2 booking address, and its staff use the v2 ID check.
- 05.8 The code email, and invite and verify links, come back to the address they were asked from, v2 addresses included.
- 05.9 Emails the hourly job sends for a v1 company's v2 rental link to its v2 booking address.
- 05.10 In v1, the page of a rental that has a payment plan shows "This rental was made in v2. You can see it here, but it is changed and paid for in v2." and "Open in v2". Everything under the notice is shown and cannot be used. A rental without a plan renders exactly as before, and so does one whose plan could not be read.
- 05.11 Super admin → a company → "v2 links": the two addresses, each to open or copy. For a company already on v2 they are its own addresses, and the card says so.
- 05.12 No company can be created with a slug that starts with `v2-`, on the signup form or on the server.
- 05.13 A super admin working on a v2 address is resolved to the company without the prefix.

## Worked examples
| Address | Company | Shown |
|---|---|---|
| `ghulam.portal.drive-247.com` | ghulam (v1) | v1 portal |
| `v2-ghulam.portal.drive-247.com` | ghulam (v1) | v2 portal |
| `v2-ghulam.drive-247.com` | ghulam (v1) | v2 booking site |
| `northwind.portal.drive-247.com` | northwind (v2) | v2 portal, as today |
| `v2-ghulam.staging.drive-247.com` | ghulam | v2 booking site on staging |

`simple-booking`, `card-setup` for the v1 company `qa-meta-two-rentals` on staging, by Origin:

| Origin | Answer |
|---|---|
| `https://qa-meta-two-rentals.staging.drive-247.com` | not found |
| `https://v2-qa-meta-two-rentals.staging.drive-247.com` | ok |
| `https://v2-qa-meta-two-rentals.portal.drive-247.com` | ok |
| `https://v2-northwind.staging.drive-247.com` | not found |
| `https://v2-qa-meta-two-rentals.evil.com` | not found |
| `https://v2-qa-meta-two-rentals.drive-247.com.evil.com` | not found |

## Database
None. The marker for "made in v2" is the plan row (spec 02.6).

## Functions
- The rule, once: `supabase/functions/_shared/v2-link.ts` (`readSiteLabel`, `fromV2Link`, `v2SiteLabel`). The portal and the booking site re-export it (`apps/*/src/lib/v2-link.ts`).
- Portal: `src/proxy.ts`, `lib/tenant-server.ts`, `lib/v2-server.ts`, `contexts/TenantContext.tsx`, `lib/booking-origin.ts`, `lib/booking-url.ts`, `lib/site-v2-url.ts`, `app/pwa-icon/[name]/route.tsx`.
- Booking: `src/middleware.ts`, `lib/server/public-booking.ts`, `northwind-site/lib/constants.ts`, `contexts/TenantContext.tsx`, `app/pwa-icon/[name]/route.tsx`.
- Edge: `_shared/lean-tenants.ts` (`readTenantOnV2ById` takes the request), `_shared/booking-site-origin.ts`, `_shared/resolve-tenant.ts`, `_shared/tenant-provisioning.ts`, `simple-booking`, `verification-v2`, `customer-google-link`, `customer-email-login`, `agreements-v2`.

## Screens
- v1: `apps/portal/src/components/rentals/v2-rental-lock.tsx`, around the v1 rental page.
- Super admin: `apps/admin/components/admin/v2-links-card.tsx`, `apps/admin/lib/v2-links.ts`.

## Money and safety
A v2 address is not a way into another company: the company is still decided by the slug, and staff still need their own login for it. The Origin rule only decides which screens and flows a company's own people are offered.

## Proof
| Statement | Proved by |
|---|---|
| 05.1, 05.2, 05.3, 05.6, 05.10 | Walked on 18 Dec 2026 on local sites against staging with the v1 company `qa-meta-two-rentals` (table above; rental R-fca0e2 made on the v2 address and opened in v1). |
| 05.4, 05.5, 05.7 to 05.9, 05.11 to 05.13 | QA report |

## Not in this spec
- Agreements on a v1 company's v2 address: the change is written (`agreements-v2/auth.ts`) and not deployed to staging, where the feat-031 version of that function is being tested. It ships with feat-031.
- Other server gates that read whether a company is on v2 (add-on billing, messaging, the weekly emails) still read the company's row. A v1 company on its v2 address gets v1's answer from them.
