# QA report · feat-013 · Booking-site SEO

**Checked by:** Haris · **Status:** 0 of 4 checked · **Evals:** 01-seo.test.ts (8 of 8), 02-local-pages.mjs (2 of 2)

### 1. A car's search fields
- **Do:** portal on ray1 → a car → Listing → Search (Google). Note the placeholders, press "Fill in automatically", change the title, save.
- **You should see:** the preview updates; on the booking site the car's page tab title is your new title (view source: meta description and keywords).
- [ ] Checked

### 2. A local page
- **Do:** Website → Settings → Local pages → Add → City "Tampa" → Draft from my details → Live on → Save.
- **You should see:** the draft names your own cars, prices and pickup places; northwind.ray1.drive-247.com/car-rental/tampa shows it; the footer shows "Car rental in Tampa".
- [ ] Checked

### 3. The similarity warning
- **Do:** add "Orlando" with the same text as Tampa, only the city changed.
- **You should see:** the amber warning with the percentage.
- [ ] Checked

### 4. Structured data and sitemap
- **Do:** paste a car page and the Tampa page into Google's Rich Results test; open /sitemap.xml.
- **You should see:** Product and AutoRental detected; the sitemap lists the cars and /car-rental/tampa.
- [ ] Checked
