# QA report · feat-010 · Trial-ending reminder

**Checked by:** Haris · **Status:** 0 of 2 checked · **Evals:** `evals/01-trial-reminder.test.ts` (5 of 5)

### 1. A trial gets the trial email

- **Why by hand:** spec 01.4, a real email received.
- **Do:** on staging, a test company on a trial with your own email as its admin; set its trial end to 3 days from now (or use one that ends in 3 days). Make sure staging's Customer Management scope includes it. Wait a minute.
- **You should see:** "Your Drive247 free trial ends in 3 days", from support@drive-247.com, with the end date, plan, price, and the Subscription link opening Manage plan and Cancel.
- [ ] Checked

### 2. The Automation tab

- **Why by hand:** spec 01.6.
- **Do:** super admin → Customer Management → Automation → the renewal emails.
- **You should see:** the three trial emails marked "Only sent while the company is on its free trial", the payment reminders marked "Only sent once the company is past its free trial", and `{{trial_end_date}}` and `{{billing_url}}` in the variables.
- [ ] Checked
