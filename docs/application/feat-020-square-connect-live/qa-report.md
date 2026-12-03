# QA report · feat-020 · New accounts connect Square live

**Checked by:** Haris · **Status:** 0 of 4 checked · **Evals:** see `evals/RESULTS.md`

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://northwind.portal.ray1.drive-247.com or staging (staging database) | 0 of 2 |
| 3. Production check | Dunn Tranportaion, live | 0 of 2 |

## Part 1 · Full check

### 1. A v2 account's Connect Square opens Square's real login

- **Why by hand:** spec 01.1, Square's own page.
- **Do:** Sign in to a v2 (lean) test account on the staging database whose `square_mode` is test and that has no Square connection. Open Integrations → Square and press "Connect Square".
- **You should see:** Square's normal sign-in page on `app.squareup.com` (or `squareup.com/oauth2/...`), not `app.squareupsandbox.com` and not the "first launch the seller test account" error. Close it without signing in.
- [ ] Checked

### 2. A v1 account is unchanged

- **Why by hand:** spec 01.1, nothing else moves.
- **Do:** On a v1 test account in Square test mode, open Settings → Payments and press Connect.
- **You should see:** The sandbox login as before (v1 keeps its own Test / Go live switch).
- [ ] Checked

## Part 3 · Production check

### 3. Dunn Tranportaion connects

- **Why by hand:** spec 01.1–01.2 with a real Square account; the case that found it.
- **Do:** Ask Bryan to have Dunn press Integrations → Square → Connect Square and sign in with their Square account.
- **You should see:** The real Square login, then back in the portal connected. Haris checks: `square_connections` has a live, active row for Dunn with a location, and `tenants.square_mode` is `live`.
- [ ] Checked

### 4. A booking payment reaches Dunn's Square

- **Why by hand:** money, the end of the chain.
- **Do:** When Dunn takes their first card payment on the booking site, look for it in their Square dashboard (ask Bryan).
- **You should see:** The payment in Square, not in the sandbox.
- [ ] Checked
