# QA report · feat-011 · Portal activity

**Checked by:** Haris · **Status:** 0 of 2 checked · **Evals:** `evals/01-activity.mjs` (4 of 4)

### 1. The milestones show in Health

- **Why by hand:** spec 01.5, 01.6.
- **Do:** super admin on ray1 → Customer Management → Health → Incomplete and Trial stage.
- **You should see:** an Activity column with six pills (First login, Car added, Site published, Stripe connected, Bonzah submitted, First booking); the done ones green, with the date on hover.
- [ ] Checked

### 2. A new milestone appears

- **Why by hand:** spec 01.1 end to end.
- **Do:** in a test company's portal on ray1, add its first car (or publish its site).
- **You should see:** after Refresh in Health, that company's "Car added" pill turns green with today's date.
- [ ] Checked
