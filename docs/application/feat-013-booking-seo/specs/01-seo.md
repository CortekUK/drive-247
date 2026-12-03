# Spec 01 · Booking-site SEO: car pages, local pages, structured data, sitemap

**Feature:** feat-013 · Booking-site SEO (Bryan's document, item 2) · **Status:** Draft · v2 booking site and v2 portal

## Behaviour

- **01.1** Every car's page (`/booking/<id>`) has its own meta title, description and keywords: the ones written in the portal (car → Listing → Search), or automatic ones from year, make, model, the website's contact city, the daily price and the company name. A missing detail is left out, never written as an empty word.
- **01.2** The portal's Search section shows the automatic text as placeholders and a Google-style preview; "Fill in automatically" puts it in the fields to edit. An empty field means "automatic".
- **01.3** Local pages (portal: Website → Settings → Local pages) are one per city, zip code or airport, with a clean address `/car-rental/<slug>` made from the place name, unique per company.
- **01.4** "Draft from my details" writes the meta fields and the page text from the company's own cars and prices, pickup places, delivery and minimum age.
- **01.5** Two companies' drafts for the same place are not alike.
- **01.6** A page that is 70% or more the same as another of the company's pages (shared three-word runs) is flagged, because Google ranks pages lower when only the place changes.
- **01.7** The portal's text rules are a byte-for-byte copy of the booking site's.
- **01.8** `/car-rental` is a v2 route. A published local page shows its text, the company's cars with prices, a "See prices and book" link, and `AutoRental` structured data; the car page carries `Product` structured data with its daily price. The footer lists up to 8 local pages under "Areas we serve". The sitemap lists the site's pages, the blog, every car on the website and every published local page, on the company's own domain once it is live, otherwise the subdomain.
- **01.9** The public can read published local pages only; drafts are seen only by the company's staff.
- **01.10** A page address must be a clean slug and unique within the company.

## Database

Migration `20261201140000_booking_site_seo.sql`: `vehicles.seo_title`, `seo_description`, `seo_keywords`; table
`tenant_local_pages` with read for published pages and full access for the company's staff.

## Proof

| Statement | Proved by |
|---|---|
| 01.1, 01.3 to 01.8 | `evals/01-seo.test.ts` (Vitest) |
| 01.9, 01.10 | `evals/02-local-pages.mjs` (staging, rolled back) |
| 01.2 and 01.8 on screen, Google's Rich Results test | QA report |
