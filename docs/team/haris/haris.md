# Haris

Everything Haris has been asked to do on Drive247, in order. One file per task, in this folder.

## How Haris works

| | |
|---|---|
| Branch | `ray1` |
| Landing page | `ray1.drive-247.com` |
| Super admin | `admin.ray1.drive-247.com` |
| Portal | `northwind.portal.ray1.drive-247.com` |
| Booking site | `northwind.ray1.drive-247.com` |
| Database | Staging. Never production. |
| Path for every task | PRD, specs, evals, QA report, then a pull request from `ray1`. |

## Tasks

| Day | Task | File | State |
|---|---|---|---|
| Sat 28 Nov 2026 | Driver verification, part 1: verify from the Customers tab, all checks, premium charges | [2026-11-28-saturday-driver-verification-part-1.md](2026-11-28-saturday-driver-verification-part-1.md) | Brief written 28 Nov. First asked on Thu 26 Nov without a brief. Due date to be set by Ghulam (the old one was end of day Sat 28 Nov). |
| Mon 30 Nov 2026 | Driver verification: 11 statements not proved on merged staging | [2026-11-30-monday-driver-verification-unproved-evals.md](2026-11-30-monday-driver-verification-unproved-evals.md) | Owed. Merged to production on 30 Nov at 127/138; Haris reruns with the Didit test keys. |
| Mon 30 Nov 2026 | Driver verification: keys production needs | [2026-11-30-monday-driver-verification-production-keys.md](2026-11-30-monday-driver-verification-production-keys.md) | Owed. Production has no Didit or RentID keys, so it does not work there yet. Northwind only. |
| Mon 30 Nov 2026 | RentID insurance, three parts: the renter's own insurance check, RentShield, Period X | [2026-11-30-monday-rentid-insurance-three-parts.md](2026-11-30-monday-rentid-insurance-three-parts.md) | Brief written 30 Nov. feat-006, 007, 008, in that order. Part 3 waits for Ghulam's word before building. Bonzah must not be disturbed. |
| Tue 8 Dec 2026 | Google Ads and SEO: answers to his 6 questions (offer date, 308, Search Console, tag IDs, "Became paying", Bryan's PDF, Neema's review) | [2026-12-08-tuesday-google-ads-seo-answers.md](2026-12-08-tuesday-google-ads-seo-answers.md) | Answered 8 Dec. His work is not on GitHub yet: merge `main` into `ray1` and push. 308 goes on the day www goes live. |
| Sat 5 Dec 2026 | Turo Sync: make the flow work end to end (stuck trips, imports that never closed, page access, wording) | [2026-12-05-saturday-turo-sync-flow.md](2026-12-05-saturday-turo-sync-flow.md) | Built 5 Dec on `haris/fix/turo-sync-flow`, on staging DB and functions. Hamza tests. 7 overdue Turo rentals closed in production. |
| Fri 4 Dec 2026 | Sign in with Apple: landing page signup, v2 booking site, v2 portal | [2026-12-04-friday-sign-in-with-apple.md](2026-12-04-friday-sign-in-with-apple.md) | Live 4 Dec (main 78142971e), Google and Apple on all three. The portal had been stuck on a 28 Nov build; today's was put live. Client secret expires 2 Jun 2027. |
| Fri 4 Dec 2026 | Go-live checks: offer bar, pricing text, test sites out of Meta/PostHog, skip event source | [2026-12-04-friday-golive-checks.md](2026-12-04-friday-golive-checks.md) | Done 4 Dec. Neema's PDF items 1–6. Staging still needs the Meta test code. |
| Fri 4 Dec 2026 | Booking sites: remove or change the chosen car without starting over (v1 and v2) | [2026-12-04-friday-booking-change-car.md](2026-12-04-friday-booking-change-car.md) | Done 4 Dec. Bryan's suggestion. Checked on ray1 with screenshots. |
| Thu 3 Dec 2026 | Buying credits from an old tab: no more bare error | [2026-12-03-thursday-credits-old-tab.md](2026-12-03-thursday-credits-old-tab.md) | Done 3 Dec. Old tabs land on Billing instead of an error. |
| Thu 3 Dec 2026 | St Rent: cancel the trial at the owner's request | [2026-12-03-thursday-st-rent-cancellation.md](2026-12-03-thursday-st-rent-cancellation.md) | Done 3 Dec. Ends at trial end, 9 Dec 23:12 UTC, with no charge. Check on 10 Dec. |

## Decisions already made for his tasks

| Date | Decision |
|---|---|
| 28 Nov | Add customer no longer verifies. Verify is its own button on the row and the customer page. |
| 28 Nov | The standard check is free and runs on Didit. Premium checks run on RentID and cost the company our cost plus $0.50, added to the next subscription bill. |
| 28 Nov | Only Drive247, Didit and RentID checks are live. The rest show as "Coming soon". |

The full list (D1 to D20) is in the task file. The research is in `docs/research/driver-verification-module.md`.

## Open

- Black Friday (BF30): moving it into a campaign is now Hamza's (decided 27 Nov). See `../hamza/`.

Keys and tokens are never kept in this folder.
