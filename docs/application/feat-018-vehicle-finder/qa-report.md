# QA report · feat-018 · Vehicle finder

**Checked by:** Haris · **Status:** 0 of 2 checked · **Evals:** 01-finder.test.ts (6 of 6), 02-listing.mjs (4 of 4)

Staging has no live paying companies, so the list is empty there until one is made fully operational
(the eval does it inside a rolled-back block). After the relay, production lists real companies.

### 1. The page
- **Do:** ray1.drive-247.com/find-a-car on a phone and a laptop: try 33602, then 1234, then 99501.
- **You should see:** the search box; "Type a 5-digit US zip code" for 1234; "No cars within 50 miles of 99501 yet" for Anchorage; the footer link "Find a rental car".
- [ ] Checked

### 2. A real listing (after the relay, on production)
- **Do:** search a fully operational company's zip; press Book.
- **You should see:** its cars with photo, price and miles; Book opens the car on its own site with utm_source=drive247; Health → Fully operational shows 1 more "Sent by the finder".
- [ ] Checked
