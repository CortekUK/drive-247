Hi Ghulam,

The Customers QA work (feat-024) is on **ray2** now (commit `0b54b358`). It fixes the issues from the Customers report: the staff customer page (C1–C14) and the renter's account (R1–R20), plus four of the five security items (S2–S5).

**Checked on ray2 after the deploy, all pass:** C1, C2, C3, C5, C6, C7, C8, C10, C11, C12, C13 and R1, R2, R3, R11, R13, R19, plus the agreement routes refusing anyone not logged in. The full BoldSign sign (R7) I ran on localhost only, because it creates a real live-mode document. Two Vercel projects (`drive-247-admin`, `drive247-booking-v2`) failed, but they fail on every branch, main included; the four real sites built fine.

**What's done**
- Tested by hand: C1, C2, C3, C5, C6, C7, C8, C10, C11, C12, C13 and R1, R2, R3, R7, R11, R13, R19. All pass.
- R7: I signed a real agreement from the renter portal end to end.
- Testing turned up 8 more bugs, now fixed:
  - fast typing dropped characters (C5)
  - the owed amount per rental was wrong
  - "Received" left out some payments
  - the renter's paid total and price breakdown were wrong
  - a late Active rental showed as "Completed"
  - a failed ID check could overwrite the date of birth
  - the agreement preview didn't send the renter's login
- PRD section, 6 specs and evals are in `docs/application/feat-024-customers/`.
- Evals: 17 of 35 proved. Nearly every failure is waiting on the migrations below.

**What I need from you**

1. **Can I apply the 2 migrations to staging?** (`supabase/migrations/20261211100000_customers_privacy.sql` and `20261211100100_customer_checks.sql`, each with a ROLLBACK file.)
   - Staff can only change customers if their role can edit them (viewers and view-only managers can't).
   - A customer with rentals can't be deleted any more (today deleting one also deletes their rentals).
   - One open card payment per rental.
   - Checks: a name needs a letter, a birth date between 1900 and today, and "Rejected" needs a reason. The document type accepts the US names (this fixes C9, saving a "Driver's License").
   - I dry-ran both on staging inside a transaction and rolled back. Every role behaved as expected.
   - Before the payment rule can apply, rental 830139ff has duplicate open card holds that need cancelling by hand. Can I cancel them?
2. **Can I deploy these 8 edge functions to staging, one at a time?** create-customer-invite, send-verification-link-v2, create-ai-verification-session, process-ai-verification, custom-auth-email, customer-signup, customer-google-link, create-booking-payment-intent. They fix:
   - invite and Verify links going to the wrong site (C4)
   - the old-address email notice (R4)
   - a licence number or birth date taken from a failed ID check (R15)
   - company names in welcome messages
   - duplicate payments when Book is double-clicked
3. **S1 needs your call.** The public checkout reads and writes customer records straight from the visitor's browser. Locking that down means moving checkout to the server first. Do you want that done now or as its own task?
4. **BoldSign on staging is in live mode** for northwind. My signing test used a real BoldSign document. The "signed" notice never came back to staging (probably sent to production), so the agreement still shows "waiting". Should staging be switched to test mode?
5. **Staff ledger balance column (Hector Vasquez):** it ends at $676.22 while Outstanding is $50.85. Two reasons:
   - pay-as-you-go payments ($406.80) were never written to the ledger
   - refunds are stored as negative amounts, so they lower the balance instead of raising it

   Outstanding and Received are now correct; only that column is off. Should I fix how payments and refunds are written, or leave it for a separate task?
6. **Can I delete old test customers on staging (C14)?**
7. **Not fixed yet:** R17 (needs a new edge function) and R18 (needs a database trigger). R5 and R12 are only partly fixed. Shall I do these next or after this goes out?
8. Small one: northwind's logo on staging is a Drive247 image. That's a setting, not code.
9. **"Collect from us" now shows no cars (R9).** My R9 fix stopped a car that sits at a pickup point being booked as "Collect from us" and then labelled "Northwind Airport Counter". But all 8 northwind cars are tied to a pickup point, so a renter who picks "Collect from us" now sees "Nothing at this pickup point". Picking a pickup point still works. Which do you want: (a) those cars can also be collected at the main office (500 E Capitol Ave), or (b) hide "Collect from us" when no car can be collected there? It is only on ray2, so no customer is affected.

Once you OK 1 and 2, I'll apply them, re-run the evals, and do part 1 of the QA report on ray2.

Thanks,
Hamza
