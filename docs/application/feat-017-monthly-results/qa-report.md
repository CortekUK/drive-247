# QA report · feat-017 · Monthly results

**Checked by:** Haris · **Status:** 0 of 2 checked · **Evals:** 01-money.test.ts (8 of 8), 02-run.mjs (3 of 3)

### 1. The figure matches Insights (calculator)
- **Do:** run the dry run for Northwind for November (eval 02 prints it), then open Insights in Northwind's portal for November.
- **You should see:** "Money you kept" equal to the dry run's `kept`, to the cent; redo row 1 of the worked examples on a calculator.
- [ ] Checked

### 2. The emails
- **Do:** on staging, make a test company with your email as admin, `tenant_type` production for the test, call the job once with the service key, then set it back to test.
- **You should see:** with bookings, the results email with the four figures and one suggestion; with none, the version offering a call with Bryan. From support@drive-247.com.
- [ ] Checked
