# QA report · feat-009 · Companies by stage: customer health in three groups

**Checked by:** Haris · **Status:** 0 of 5 checked · **Evals:** `evals/01-groups.test.ts` (10 of 10)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | Super admin on staging (or ray1), Customer Management → Health | 0 of 5 |

### 1. The three tabs and the cards

- **Why by hand:** spec 01.1 to 01.6 on the real screen.
- **Do:** open Customer Management → Health.
- **You should see:** three cards (30, 60, 90 days) with bookings and companies with a booking; tabs Fully operational, Incomplete, Trial stage and At risk, each with a count; the old score further down.
- [ ] Checked

### 2. Incomplete says what is missing

- **Why by hand:** spec 01.3.
- **Do:** pick a company in Incomplete and check its portal (website, cars, Stripe, Bonzah).
- **You should see:** the red chips match exactly what that company has not done.
- [ ] Checked

### 3. Trial stage

- **Why by hand:** spec 01.7.
- **Do:** compare three rows with the Signups list, including one that stopped at the card step.
- **You should see:** the same person, business, plan and trial end; "No · stopped at card" for the one without a card; days left never negative; call booked with its date.
- [ ] Checked

### 4. At risk

- **Why by hand:** spec 01.5.
- **Do:** open At risk.
- **You should see:** each company with its reasons in red, and its next payment date.
- [ ] Checked

### 5. The new-signup email

- **Why by hand:** spec 01.9, a real email received.
- **Do:** sign up a test company on the staging website (a test card), with an address on the `ONBOARDING_CALL_NOTIFY_EMAILS` list or check that inbox.
- **You should see:** "New signup: <business> (<name>)" with name, email, phone, business, city and state, fleet size, heard about us, plan and portal link.
- [ ] Checked

## Found while building

| # | Finding | What was done |
|---|---|---|
| 1 | There is no "site published" flag on a company. | "Site published" means at least one website page published (`cms_pages.status = 'published'`). |
| 2 | Logins are only those recorded in `audit_logs` as `login_success`. | Used as today; item 10 (activity tracking) will improve it. |
