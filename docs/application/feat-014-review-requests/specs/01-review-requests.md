# Spec 01 · Automatic review requests after each rental

**Feature:** feat-014 · Review requests (Bryan's document, item 12) · **Status:** Draft · v2 portal

## Behaviour

- **01.1** Every 15 minutes, each rental returned (status Closed) with its end date in the last 3 days, at a company with a Google review link and requests on, is picked once: claimed in `rental_review_requests` before anything is sent, so it is never asked twice.
- **01.2** No request without a review link, with requests switched off, for a rental still open, or ended more than 3 days ago (so switching it on does not email old renters).
- **01.3** The renter gets one email from the company ("How was your trip with <company>?", their first name, "Leave a review" to the company's own link), and a text when the company has texts set up and the renter has a phone. Test addresses (.test) are never emailed.
- **01.4** Only the scheduler (service role) can run it.
- **01.5** Nothing is pre-written: no star rating or review text is suggested; the renter writes on Google.
- **01.6** Portal: Website → Settings → Google reviews: the link (only a Google link is accepted, with how to find it), the on/off switch, and how many requests have gone out.

## Database

Migration `20261201150000_review_requests.sql`: `tenants.google_review_url`, `review_requests_enabled`; table
`rental_review_requests`; cron job `review-requests-run` every 15 minutes.

## Proof

| Statement | Proved by |
|---|---|
| 01.1 to 01.4 | `evals/01-review-requests.mjs` (staging, throwaway company, cleaned up) |
| 01.3 words, 01.5, 01.6 link check | `evals/02-words.test.ts` (Vitest) |
| 01.3 a real email received, 01.6 on screen | QA report |
