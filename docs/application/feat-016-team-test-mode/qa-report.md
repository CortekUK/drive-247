# QA report · feat-016 · Team test mode

**Checked by:** Haris · **Status:** 0 of 2 checked · **Evals:** 01-team-rules.mjs (3 of 3), 02-mode.test.ts (4 of 4)

### 1. A team signup uses test mode
- **Do:** on the staging/ray1 website, sign up with an @cortek.uk address (or add your Gmail to Team accounts first) and pay with 4242 4242 4242 4242.
- **You should see:** the card accepted (test mode); the new company's tenant_type is test; it is not in Health; in Signups it only shows with "Show team signups".
- [ ] Checked

### 2. Team accounts
- **Do:** Customer Management → Signups → Team accounts: add your Gmail, then remove it.
- **You should see:** it appears and goes; a bad entry (no @) is refused with a clear message.
- [ ] Checked
