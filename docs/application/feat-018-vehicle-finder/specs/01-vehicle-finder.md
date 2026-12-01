# Spec 01 · The Drive247 vehicle finder, version 1

**Feature:** feat-018 · Vehicle finder (Bryan's document, item 3) · **Status:** Draft

## What this covers

Version 1, kept simple as Bryan asked: a zip-code search on drive-247.com, a list of cars with photo,
price and distance, and a link out to the car on the company's own booking site. No accounts, payments
or reviews on Drive247. Only fully operational companies are listed. Click-outs are counted.

## Behaviour

- **01.1** Distances use the US Census zip code centres (public data, 33,791 zip codes, `apps/web/public/data/us-zip-centroids.json`), loaded only when someone searches.
- **01.2** Distance is the straight-line distance between the two zip centres, in miles.
- **01.3** A zip is 5 digits (zip+4 is accepted); anything else is refused with a plain message.
- **01.4** Cars within 50 miles are listed, nearest first, then cheapest.
- **01.5** An unknown zip says so; a known zip with nothing near says "No cars within 50 miles … yet".
- **01.6** "Book" opens the car on the company's own booking site (the car's page on the new site; the home page on the original site), tagged `utm_source=drive247&utm_medium=vehicle-finder`. "You book and pay on the rental company's own website."
- **01.7** Listed: companies that are fully operational, the same as Health's first tab (live, paying not trialing, website published, a car, Stripe connected, Bonzah form sent, not paused); only cars on the website with a daily price; the company's zip from its website contact details, else its address; one photo (the plate-hidden one where the company hides plates); its own domain when live.
- **01.8** A company on a trial, or missing a setup item, is not listed.
- **01.9** A click on "Book" is counted for that company (`finder_clicks`); a car the finder does not list is ignored.
- **01.10** Anyone can search and click; nobody but the company's staff and super admins can read click counts. Health's Fully operational tab shows "Sent by the finder (30d)" per company.

## Database

Migration `20261201190000_vehicle_finder.sql`: `vehicle_finder_cars()` (public), `finder_clicks`,
`record_finder_click()` (public).

## Screens

`apps/web/src/app/(marketing)/(content)/find-a-car/` (page + finder), footer link "Find a rental car",
sitemap. Rules in `apps/web/src/lib/vehicle-finder.ts`.

## Proof

| Statement | Proved by |
|---|---|
| 01.1 to 01.6 | `evals/01-finder.test.ts` (Vitest) |
| 01.7 to 01.10 | `evals/02-listing.mjs` (staging, rolled back) |
| On screen on a phone and a laptop; a real link out | QA report |
