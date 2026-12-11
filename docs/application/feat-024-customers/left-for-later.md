# feat-024 · Customers · left for later

Issues from the Customers QA that are **not** fixed in this pull request, each with Ghulam's
decision (his answers to the nine questions, 11 Dec 2026) and what fixing it would take.

| # | What is wrong | Decision | What fixing it takes |
|---|---|---|---|
| S1 | Anyone with the public key can read every company's renters, rentals and payments without logging in. Evals 01.1–01.4, 01.6 and 02.9 fail because of it. | Leave for now, note it here. | The public checkout reads and writes customer records straight from the visitor's browser. Move checkout to the server first, then turn the open policies off and make the three customer buckets private. Its own task. |
| S6 | Password reset, password change and email change send no code on staging. | Leave. | A staging email setting, not code. |
| S7 | A signed agreement stays "Awaiting signature" on staging. | Leave BoldSign live (answer 4). | BoldSign's "signed" notice goes to production, not staging. Seen again on 12 Dec (R-7aca24). |
| Ledger | The staff ledger's balance column for Hector Vasquez ends at $676.22 while Outstanding is $50.85. | Leave, note it (answer 5). | Pay-as-you-go payments ($406.80) were never written to the ledger, and refunds are stored as negative amounts. Outstanding and Received are already correct. |
| R5 | Some northwind pages and messages still carry the Drive247 name. | Partly fixed; the rest can wait (answer 7). | The rest is in emails and the pay box. |
| R9 | "Collect from us" shows no cars on northwind, because every northwind car is tied to a pickup point. | Fine either way, do it if wanted (answer 9). | Choose (a) those cars can also be collected at the main office, or (b) hide "Collect from us" when no car can be collected there. Only on ray2. |
| R12 | After paying, the renter sees "No card on file yet". | Partly fixed; can wait (answer 7). | Read the saved card from the payment method Stripe stored. |
| R17 | A renter can't cancel or ask to cancel a rental in the new portal. | Can wait (answer 7). | A new edge function. It affects every tenant, so confirm with Ghulam first. |
| R18 | No notification after a payment. | Can wait (answer 7). | A database trigger. It affects every tenant, so confirm with Ghulam first. |
| C14 | Old test customers on staging northwind ("Test Gone", "eval003-…"). | Fine to delete if wanted (answer 6). | A cleanup on staging only. |
| Logo | Northwind's logo on staging is a Drive247 image. | Doesn't matter (answer 8). | A tenant setting, not code. |

Also not covered here:

- **R8**, the signed agreement won't open on localhost. It only happens on a developer's machine.
- **R15** is fixed in the code but untested. It needs a real licence photo and a different
  person's selfie.
- **04.8** fails on staging only because a hold closed by hand is marked "Reversed", which the
  eval does not count as closed. The rule itself is in force (a second open hold is refused).
