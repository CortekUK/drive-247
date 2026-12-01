# QA report · feat-014 · Review requests

**Checked by:** Haris · **Status:** 0 of 2 checked · **Evals:** 01-review-requests.mjs (4 of 4), 02-words.test.ts (4 of 4)

### 1. Settings
- **Do:** portal on ray1 → Website → Settings → Google reviews: paste a non-Google link, then a real g.page review link; save; switch on.
- **You should see:** the non-Google link refused with how to find the right one; the Google one saved; "0 requests sent so far".
- [ ] Checked

### 2. A real request
- **Do:** a test customer with your own email; a rental for them; return it (keys back, status Closed). Wait up to 15 minutes.
- **You should see:** one email "How was your trip with Northwind…?" with Leave a review opening the Google page; nothing a second time.
- [ ] Checked
