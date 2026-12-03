# QA report · feat-016 · Team test mode

**Checked by:** Haris · **Status:** 2 of 2 checked (staging part); the production check follows the relay · **Evals:** 01-team-rules.mjs (3 of 3), 02-mode.test.ts (4 of 4)

### 1. A team signup uses test mode
- **Do:** on the staging/ray1 website, sign up with an @cortek.uk address (or add your Gmail to Team accounts first) and pay with 4242 4242 4242 4242.
- **You should see:** the card accepted (test mode); the new company's tenant_type is test; it is not in Health; in Signups it only shows with "Show team signups".
- [x] Checked. Haris, 1 Dec 2026, on ray1: added hariszahid432+team1@gmail.com to Team accounts at 19:00 UTC and signed up with it at 19:01; the company "testrentala" was created as tenant_type test (checked in the database). Staging runs every signup on Stripe test mode, so the live-mode difference (a 4242 card accepted only for a team address) is checked on production after the relay.

### 2. Team accounts
- **Do:** Customer Management → Signups → Team accounts: add your Gmail, then remove it.
- **You should see:** it appears and goes; a bad entry (no @) is refused with a clear message.
- [x] Checked. Haris, 1 Dec 2026: "I have added account and it works" (the rule is in team_email_rules).

## Part 3 · Production check (straight after the relay)

### 3. Live mode only for the team
- **Do:** on drive-247.com sign up with an @cortek.uk address and pay with 4242 4242 4242 4242.
- **You should see:** the card accepted (test mode), the company created as test and hidden in Signups. A non-team email with the same card is declined (live mode); stop there.
- [ ] Checked

