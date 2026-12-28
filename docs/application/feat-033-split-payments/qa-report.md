# QA report · feat-033 · Split payments, one kind of rental, and v2 links

**Checked by:** (nobody yet) · **Status:** 0 of 25 checked · **Evals:** 15/15 proved (`evals/RESULTS.md`, the sums of spec 01); specs 02 to 05 were walked by hand on staging and have no eval script yet

| Part | Where | Checked |
|---|---|---|
| 1. Full check | a ray site, on the staging database | 0 of 23 |
| 2. Staging look | https://northwind.portal.staging.drive-247.com | 0 of 1 |
| 3. Production check | northwind, live | 0 of 1 |

Most of part 1 was walked on 18 Dec 2026 on local sites against staging while it was built. The rental numbers from that walk are given with each item. Nothing is ticked: each item is ticked only by the person who checks it, in their own words.

Staging has Split payments ON for Northwind, every 7 days, from that walk. Card for every test: 4242 4242 4242 4242.

## Part 1 · Full check

### 1. Switch it on
- **Why by hand:** PRD story 1; spec 04.1.
- **Do:** Portal → Settings → Split payments. Flip the switch off and on. Change the days to 30, Save. Type 0, then 400.
- **You should see:** "Split payments is on/off" each time; an example in dollars that changes with the number; 0 and 400 refused with "Type a whole number of days from 1 to 365". Put it back to 7.
- [ ] Checked

### 2. A renter books in parts (money row 10)
- **Why by hand:** PRD story 2; spec 01 row 10, spec 04.2, 04.3.
- **Do:** Booking site → a Nissan Versa (45.00 a day, 270.00 a week) for 17 days → pay screen. Work the parts out on a calculator: 655.71 rental, 65.57 tax, 20.00 service fee.
- **You should see:** "3 payments, one every 7 days": Today $317.00, then $297.00 and $127.28 with their days, total $741.28. The button says "Pay $317.00 today". After paying, the rental shows $317.00 paid and nothing owed. (18 Dec: R-4a142b)
- [ ] Checked

### 3. Pay all now, and back
- **Why by hand:** PRD story 3; spec 04.4, 04.5.
- **Do:** On the same pay screen press "Pay all now instead", then "Pay in parts instead".
- **You should see:** The plan goes; the button says "Pay $741.28"; the Klarna line and tab appear. Back in parts, Klarna is gone again.
- [ ] Checked

### 4. A rental too short to split
- **Why by hand:** PRD story 4; spec 01.2.
- **Do:** Book the same car for 5 days.
- **You should see:** No plan, no "instead" link, one payment for the whole total.
- [ ] Checked

### 5. Staff make a split rental, paid in person
- **Why by hand:** PRD story 5; spec 04.6 to 04.8.
- **Do:** Portal → New Rental → 17 days → a customer → Split payments on, press 7, then 14, then 30 → back to 7 → Paid in person → Cash → Record.
- **You should see:** The amounts change with each press; at 30 it says the rental is one payment; "Record $X paid" is the first part; the rental's Payments page shows the plan with payment 1 Paid and the others "Taken <day>". (18 Dec: R-fca0e2, 300.00 / 300.00 / 128.57)
- [ ] Checked

### 6. The second payment is taken by itself
- **Why by hand:** PRD story 6; spec 03.2, 03.3, 03.5. Needs the hourly job and a real test card.
- **Do:** Take a paid split booking with a card on file. Ask a developer to run the hourly job with its test clock set to 10:00 on the second payment's day.
- **You should see:** The second payment shows Paid; an "Auto-charge" payment of that amount; the renter's email says what was taken and when the next one is. Running it again takes nothing. (18 Dec: R-4a142b, 297.00 then 127.28; billed 741.28 = paid 741.28)
- [ ] Checked

### 7. No card on file
- **Why by hand:** PRD story 7; spec 03.6. A real email.
- **Do:** Use the rental from item 5 (paid in person). Run the job on the second payment's day.
- **You should see:** The renter is emailed a link to pay; the payment shows "Due · link sent"; the company gets "Payment due". Paying the link by card turns it Paid.
- [ ] Checked

### 8. A refused card
- **Why by hand:** PRD story 8; spec 03.7 to 03.10. Two emails on two days.
- **Do:** On a split booking with a card, ask a developer to run the job with `refuse_cards` on a payment's day, the same afternoon, the next morning and the morning after.
- **You should see:** Day 1: the payment is Failed in red on both pages, with the bank's words; the renter gets a pay link; the company gets "Payment failed". Same afternoon: nothing. Day 2: "Failed twice · stopped", a new link, "Payment failed twice". Day 3: nothing. The rental is never cancelled. (18 Dec: R-e892b2, 127.28)
- [ ] Checked

### 9. The renter pays early
- **Why by hand:** PRD story 9; spec 04.14.
- **Do:** Signed in as the renter, open the rental → "Pay now" beside the next payment → pay.
- **You should see:** The card form opens for that payment's amount; after paying it shows Paid and the next one moves up.
- [ ] Checked

### 10. Staff take a payment now
- **Why by hand:** PRD story 10; spec 04.11.
- **Do:** Rental → Payments → "Take now" on the next payment → confirm. Do it once with a card on file and once without.
- **You should see:** With a card: "$X was taken from the card on file." Without: "$X is on the bill. There is no card on file…" and the payment shows Due.
- [ ] Checked

### 11. A link nobody pays
- **Why by hand:** PRD story 11; spec 03.12.
- **Do:** New Rental → Email a payment link. Do not pay. Ask a developer to run the job with the clock 23 hours on, then 25 hours on.
- **You should see:** The Payments page says the link holds the car until a time. At 23 hours nothing. At 25 hours the rental is Cancelled ("The payment link was not paid in time"), the link no longer opens, the car is free, the company and the renter are told. (18 Dec: R-24c74e)
- [ ] Checked

### 12. Keep it longer, or return it
- **Why by hand:** PRD stories 12, 13, 18; spec 03.13 to 03.15.
- **Do:** With an Active rental longer than a week, run the job 7 days before its return day; then again the day before without answering. Then press "I'll return it" on the renter's page.
- **You should see:** One email with two buttons a week before; one more the day before, and the company told there was no answer; after the answer, the page shows when and where to return and no more emails come.
- [ ] Checked

### 13. The renter asks to stay, staff say yes (money by hand)
- **Why by hand:** PRD stories 14, 15; spec 01.11, 02.13.
- **Do:** As the renter press "Keep it longer", pick a day 7 days later, send. As staff open Payments → Say yes. Redo the price on a calculator: 7 × the daily price, plus tax.
- **You should see:** The company is told at once. The dialog shows the price at the daily price and the payment with its day. After yes: the return day has moved, an "Extra days" payment is on the plan, the renter is emailed. (18 Dec: R-ed2997, to 15 Jul, 270.00 + 27.00)
- [ ] Checked

### 14. Staff say no
- **Why by hand:** PRD story 16.
- **Do:** Another request → Say no.
- **You should see:** The return day does not move; the renter is emailed; their page offers the choice again.
- [ ] Checked

### 15. The car is taken for the new days
- **Why by hand:** PRD story 17; spec 02.13.
- **Do:** Book the same car right after the rental ends, then try to keep the first rental longer.
- **You should see:** "The car is already booked for some of those days." Nothing changes.
- [ ] Checked

### 16. Back early
- **Why by hand:** PRD story 20; spec 02.10.
- **Do:** End a split rental that still has payments to come.
- **You should see:** Those payments read Cancelled; nothing is refunded; nothing more is taken.
- [ ] Checked

### 17. Late (money by hand)
- **Why by hand:** PRD story 21; spec 01.13, 02.14.
- **Do:** With an Active rental past its return time, open Payments. Press "Add N late days" and confirm. Press it again.
- **You should see:** "N days late · due back <day>" in red; N × the daily price (plus tax) goes on the bill once; the second press adds nothing. (18 Dec: R-fca0e2, 2 days at 42.86 = 85.72)
- [ ] Checked

### 18. Someone who may only look
- **Why by hand:** PRD story 22; spec 02.16. Needs a view-only login.
- **Do:** As a viewer, and as a manager with view-only Rentals, open a split rental.
- **You should see:** The plan, and no button that takes money or changes the rental.
- [ ] Checked

### 19. A company on Square
- **Why by hand:** PRD story 7; needs a Square company login.
- **Do:** Book a split rental on a Square company's site.
- **You should see:** The plan says later payments are asked for by a link; the first part is charged; on the next payment's day the renter gets a link.
- [ ] Checked

### 20. A v1 company's v2 address
- **Why by hand:** PRD stories 23, 24; spec 05.1 to 05.3, 05.11.
- **Do:** Super admin → a v1 company → v2 links. Copy both. Open the v2 portal address and sign in with that company's login; open the v2 booking address. Then open the company's own two addresses.
- **You should see:** The v2 addresses show the v2 portal and v2 site with the company's own cars and rentals; its own addresses show v1 exactly as before. (18 Dec: `qa-meta-two-rentals`)
- [ ] Checked

### 21. A v2 rental seen in v1
- **Why by hand:** PRD story 25; spec 05.10.
- **Do:** On the v2 address make a rental in New Rental. Open the same rental on the company's v1 address. Try to click anything on it. Press "Open in v2". Then open a rental made in v1.
- **You should see:** The notice and "Open in v2"; nothing under it can be pressed; the button opens it on the v2 address. The v1 rental has no notice and works as always. (18 Dec: R-fca0e2)
- [ ] Checked

### 22. v1 is untouched
- **Why by hand:** the promise of this feature. Needs the v1 test company.
- **Do:** On a v1 company's own address: make a rental, take a payment, extend a rental, and let an auto-extension rental renew.
- **You should see:** All four work as they did before this feature. `npm run v1:check` reports nothing new that breaks.
- [ ] Checked

### 23. A link, then paid another way
- **Why by hand:** PRD story 28; spec 03.20, 03.21. A real link in a real inbox.
- **Do:** Get a payment link emailed for a later payment (item 7). Before paying it, record the payment as Cash on the rental. Then open the emailed link. Look at Payments, and at the bell.
- **You should see:** The link no longer opens a page to pay on. On Payments the link reads "Voided". There is no "Refund processed" notice. (18 Dec: R-e892b2, 127.28)
- [ ] Checked

## Part 2 · Staging look

### 24. One split booking on staging
- **Do:** After the relay to staging, book 17 days on Northwind's staging site with a test card.
- **You should see:** The plan on the pay screen, the first part charged, the plan on the rental's Payments page.
- [ ] Checked

## Part 3 · Production check

### 25. One real split booking on Northwind
- **Do:** After the relay, switch Split payments on for Northwind, book a short split rental with a real card, then cancel and refund it the same day and switch the setting back.
- **You should see:** The first part charged, the plan shown, the refund back the same day, and no other company's setting changed.
- [ ] Checked

## Fixes of 19 December 2026 (before Kristen gets her v2 link)

All are v2 only. v1 screens, jobs and prices are not touched.

1. **A car on a weekly renewing rental is not offered.** On a v2 booking site, pick dates after the current week of a rental with auto extension on: the car is not in the list. Pause the renewals: it is back after the end date.
- [ ] Checked
2. **No new-company question on a v2 link.** Open `v2-<slug>.portal...` of a company on v1: no "How many vehicles are you starting with?" and no "first booking" pop-up. The tour is still in the menu.
- [ ] Checked
3. **Customers checked in v1 read Verified in v2.** Open a rental of a customer verified in v1, on the v2 link.
- [ ] Checked
4. **Airport price.** A place listed twice, $65 to hand over and $10 to collect, adds $75, not $130.
- [ ] Checked
5. **No late-days button on a rental made in v1.** Open an old v1 rental past its return date on the v2 link.
- [ ] Checked
6. **Home's overdue figure counts renewals, tax and fines.** Add up the late charges of the open rentals by hand and compare.
- [ ] Checked
7. **Deliver to my address.** With "Area around" on and one flat price: type an address inside the area, pick it, and the price goes up by the fee twice. An address outside the area is refused.
- [ ] Checked


## Eleven v2 improvements of 19 December 2026

On any company's v2 address. v1 must look exactly as before.

33. Booking page, a pickup place that does not take cars back: its fee is in the bill once, and the page says the car returns to the company's own address.
- [ ] Checked
34. Booking page, a company that prices delivery by distance: "Deliver to my address" shows "from $X". Pick a near address and a far one: the price follows the distance bands, both ways. An address beyond their limit is refused.
- [ ] Checked
35. Car list: the price is the rental only, with "+ $X refundable deposit" under it. The payment screen's total is the two together (redo one on a calculator).
- [ ] Checked
36. Portal, Vehicles: a car whose inspection or registration date has passed is named in a box above the list, with the date. Put in a new date: it leaves the box and shows on the website.
- [ ] Checked
37. Portal, Dashboard and Pending Bookings: no request for a rental that is closed, cancelled or long over.
- [ ] Checked
38. Portal, Rentals, "Close finished rentals": only rentals that owe nothing and have no deposit waiting are ticked. Close them: the rest stay, and nobody is charged.
- [ ] Checked
39. Portal, a rental with a credit on it: Payments and Finances show the same amount owed, and "Take a payment" opens on that amount.
- [ ] Checked
40. Portal, a rental that renews by itself, Management: pause it and turn it on again; "Send reminder" emails a link for what is owed; "Charge now" bills one more period within 15 minutes, once.
- [ ] Checked
41. Website, a company that has written nothing: no founding year, years in business or rating that we made up, on Home, About and Reviews.
- [ ] Checked
42. Website and portal: license, color, ZIP code, Gas, "Tue, Jan 12", and calendars that start on Sunday on the booking page.
- [ ] Checked
43. Website, a company with a white or faint logo: it sits on a dark ground. Other logos are unchanged.
- [ ] Checked
44. Website, Home, "How renting works": dates and place, car, pay, license, cover and sign, keys, as a real booking goes.
- [ ] Checked

## Found while checking every v1 company, 19 December 2026

45. Website, a company with old rentals nobody closed (Moore Luxe, Paramount): their cars can be booked. A car whose rental is only a few days late, or renews by itself, still cannot.
- [ ] Checked
46. Website, a company that rents by the week only (Flow Auto): all its cars show with "a week" on Home, Fleet, the booking list and the car's window, and 7 days can be booked at the weekly price.
- [ ] Checked
47. Website, any company with its own color: the page opens in that color, with no flash of ours first.
- [ ] Checked
48. Super admin, suspend a test company: every page of its v2 website says "Currently unavailable". Make it active again: the site is back.
- [ ] Checked
49. Portal, a rental that is out, type a return mileage with one digit too many: it asks before saving and bills nothing. "It is right, save it" saves it.
- [ ] Checked
50. Portal, Dashboard, "We've brought in $X so far this month": redo it on a calculator from this month's payments, refunds taken off.
- [ ] Checked
51. Portal, a rental from last year: its dates on Payments and Management say the year.
- [ ] Checked
52. Portal, v1 and v2: staff can still open, sign, remind and void an agreement. A link to the same agreement without signing in is refused.
- [ ] Checked
53. Super admin, Rental Companies: the list, its filters, add, suspend and delete work as before.
- [ ] Checked
54. A live company misses a payment, or its subscription ends: the team's billing address gets one email. A test-mode payment sends none.
- [ ] Checked

## A v1 company's v2 link looks like its v1, 19 December 2026

55. Website on the v2 link: buttons and highlights are the color the company's v1 website uses, and its logo is at the top. Try a black brand (Clutch Motors is red on its site), a white one (Condello) and RevTek.
- [ ] Checked
56. Portal on the v2 link: the sign-in page shows the company's own logo, not ours, and the portal is in its v1 color. A black brand stays black. The top of the menu shows its icon or logo.
- [ ] Checked
57. Sign in on the v2 link with the email and password used on v1: it opens. Northwind, and any company already on v2, looks as it did.
- [ ] Checked
58. Website on the v2 link, the documents page after a booking: the licence step opens the Didit check, not the old photo step.
- [ ] Checked

## Feedback, 19 December 2026

59. Portal v2, any page: a Feedback button sits beside Help (the icon alone on a phone). Send a message with it: it is in super admin under Feedbacks, with the company and the page.
- [ ] Checked
60. The same message reaches the inbox of every super admin and manager on our team within a minute.
- [ ] Checked

## "Drive247 V2 is here" in the v1 portal, 19 December 2026

Every company on v1 sees it (Ghulam, 19 Dec). `V2_INVITE_FOR` in `apps/portal/src/lib/v2-invite.ts` narrows it or turns it off.

61. Sign in to the test company's v1 portal: the strip is at the top of every page, stays when you scroll and has no close button. Nothing of the page hides under it, on a laptop and a phone.
- [ ] Checked
62. The dialog opens by itself after signing in. Close it and reload: it stays away. Sign out and in, or come back after 24 hours: it opens again. "View details" opens it at any time.
- [ ] Checked
63. The dialog is four slides in Drive's indigo, each with its picture: Next, Back, the dots and the arrow keys move, "Skip to my links" goes to the last one, and nothing scrolls on a laptop or a phone. Both links on the last slide open that company's own v2 portal and website, and Copy copies them. The v2 portal shows neither the strip nor the dialog, and a company locked out for payment sees the payment screen, not the dialog.
- [ ] Checked

## An older rental made longer, 19 December 2026

64. Take a rental made before 18 December 2026 (paid, one day, $45.00 a day, 10% tax) and press "Keep the car longer" by one day. The staff Payments page shows "Extra days", $49.50 ($45.00 + $4.50) and the day it is taken.
- [ ] Checked
65. The same rental on the renter's page: the same "Extra days" payment, $49.50 and its day.
- [ ] Checked
66. With `split-payments-run` deployed and the migration `20261219160000` applied, run the job on the day that payment is due (staging takes a test clock, `now`): the $49.50 goes on the bill and is taken from the card on file, and the renter gets a "Payment received" email. The day before, nothing is taken. Run twice on the same day, it is taken once. Before the fix the payment was cancelled and the extra days were free.
- [ ] Checked
