# QA report · feat-001 · Account creation and the account

**Checked by:** Hamza · **Status:** 13 of 99 checked · **Evals:** 62/62 statements proved, PASS (`evals/RESULTS.md`, 29 Nov). Trials capped at 27 days after Ghulam's answer (spec 08.17).

🎥 **Walkthrough video (Hamza):** https://supercut.ai/share/hamza-8/cGdEjz2zn1Opgp6aLdzl0P

| Part | Where | Checked |
|---|---|---|
| 1. Full check | `ray2` only, never localhost | 13 of 99 |
| 2. Staging look | https://staging.drive-247.com, https://northwind.portal.staging.drive-247.com | 0 of 2 |
| 3. Production check | northwind, live, no new company | 0 of 2 |

## Where each item is checked

Every item is checked on the `ray2` sites (review 1, 3.1): https://ray2.drive-247.com, https://northwind.portal.ray2.drive-247.com, https://admin.ray2.drive-247.com. **phone** means a real iPhone and a real Android phone, on ray2.

Each tick says what you saw, in your own words. A money item has three numbers written down: yours (calculator), the landing page's and the card step's. Anything that does not match is not ticked: write what you saw, fix it, check again.

### Logins and test addresses

- Signups: `hamza.shafique12123+N@gmail.com`, with N counting up. Codes and links arrive in that Gmail inbox.
- Portal: the staging accounts in `.staging-credentials.local`. Super admin: your own staging super admin in `.staging-admin-hamza.local` (the shared one does not work, 28 Nov).
- Stripe test cards (any future date, any CVC, any postcode): `4242 4242 4242 4242` passes; `4000 0000 0000 0002` is declined; `4000 0025 0000 3155` asks for 3-D Secure.
- Helpers (need `SUPABASE_ACCESS_TOKEN`): `node scripts/dev-account-tools.mjs status|code|age|owe|delete <email>`.

---

## Where it stands (29 Nov)

| | Items | What it means |
|---|---|---|
| ✅ Checked by Hamza | 1, 2, 64, 65, 66 | Ticked below, in Hamza's words. |
| 🟡 Run by Claude on ray2, waiting for Hamza | 53, 56, 59, 60, 61, 62, 63 | Claude did it and it passed (notes under each item). Not a tick: Hamza does it once and says what he saw. |
| ⬜ Still to do | every other item in part 1, and all of parts 2 and 3 | Not run by anyone yet. |


## Part 1 · Full check

### A. Signup: ways in and fields

#### 1. "Start free trial" on the landing page opens signup

- **Where:** ray2
- **Why by hand:** PRD story 1, spec 01.1
- **Do:** 1. Open https://ray2.drive-247.com. 2. Tap "Start free trial" at the top.
- **You should see:** "Let's get you on the road" with Your name, Email, How did you hear about us?, Phone number and "Sign up". Three progress dashes at the bottom.
- **How to be sure:** The cheapest plan (Starter) is the one picked, since no plan was chosen.
- [x] Checked · Hamza · 29 Nov 2026 · on https://ray2.drive-247.com
- **They said:** "Round 1, 1 and 2 both passed"

#### 2. A plan card opens signup on that plan

- **Where:** ray2
- **Why by hand:** PRD story 1
- **Do:** 1. Scroll to the plans. 2. Tap "Start free trial" under **The Lot (Growth)**. 3. Fill About you and Business, continue to the card step.
- **You should see:** On the card step, Growth is ticked.
- **How to be sure:** Growth shows $229 crossed out and $160.30/month.
- [x] Checked · Hamza · 29 Nov 2026 · on https://ray2.drive-247.com
- **They said:** "Round 1, 1 and 2 both passed"

#### 3. The `?signup=start` link opens signup

- **Where:** ray2
- **Why by hand:** spec 01.1, a link from another page or an ad
- **Do:** Open https://ray2.drive-247.com/?signup=start
- **You should see:** The signup opens by itself, and `?signup=start` disappears from the address bar.
- **How to be sure:** Reload: it does not open again on its own.
- [ ] Checked

#### 4. The BF30 link carries the code to the card step

- **Where:** ray2
- **Why by hand:** PRD story 3
- **Do:** 1. Open https://ray2.drive-247.com/?signup=start&promo=BF30 2. Go through to the card step.
- **You should see:** "Black Friday: 30% off your first 3 months" and, for Starter, "$129 $90.30/mo for 3 months, then $129."
- **How to be sure:** The address keeps `?promo=BF30` until the card step.
- [ ] Checked

#### 5. About you: empty, wrong and too long

- **Where:** ray2
- **Why by hand:** Ghulam's section 4, "each field: empty, wrong, too long"
- **Do:** 1. Tap "Sign up" with nothing filled. 2. Name `A`, email `jo@@example.com`, phone `12`, tap "Sign up". 3. Paste a name of 80 letters.
- **You should see:** 1: "Please enter your full name.", "Please enter your work email address.", "Please enter your phone number." 2: "That doesn't look like a valid email address." and "Please enter a valid phone number." 3: the name stops at 60 letters.
- **How to be sure:** Nothing moves on to the business step until all three are right.
- [ ] Checked

#### 6. Required marks match what is required

- **Where:** ray2
- **Why by hand:** Ghulam's section 4, "required marks"
- **Do:** Look at the four field labels on "Let's get you on the road".
- **You should see:** A red `*` on every field that cannot be left empty.
- **How to be sure:** Known finding (27 Nov): Phone is required but has **no** `*`. If it is still missing, mark this failed for Ghulam (signup screens are not redesigned in this task).
- [ ] Checked

#### 7. Business: taken, reserved and free web addresses

- **Where:** ray2
- **Why by hand:** Ghulam's section 4, "web address taken"
- **Do:** On "What's your business called?": 1. Business name `Northwind`. 2. Web address `admin`. 3. Web address `Bad Slug!!`. 4. A new name of your own.
- **You should see:** 1: "That web address is already taken." with "Try: northwind-rentals northwind-cars northwind1". 2: "That web address is reserved. Please choose another one." 3: it becomes `bad-slug`. 4: "… .drive-247.com is available".
- **How to be sure:** Tapping a suggestion fills it in.
- [ ] Checked

#### 8. Business: city list and terms box

- **Where:** ray2
- **Why by hand:** Ghulam's section 4, "city and state list", "terms tick"
- **Do:** 1. Type `Hous` in City and state. 2. Fill everything except the terms box.
- **You should see:** 1: Houston, TX / Houston, MS / … to choose from. 2: "Continue" stays greyed out until the terms box is ticked.
- **How to be sure:** The Terms and Privacy Policy links open the right pages.
- [ ] Checked

#### 9. Back and forward keep what was typed

- **Where:** ray2
- **Why by hand:** Ghulam's section 4
- **Do:** Fill About you, go to Business, tap "Back", then "Sign up" again.
- **You should see:** Every field still filled, both ways.
- **How to be sure:** The colour and Light/Dark choice you made on Business is still chosen after going back and forward.
- [ ] Checked

### B. Signup: the new 3 steps, and leaving

#### 10. No code and no password during signup

- **Where:** ray2
- **Why by hand:** PRD story 1, spec 01.1 (the flow through screens)
- **Do:** Sign up with a new `+N` address: About you → Business → Continue.
- **You should see:** Straight to "Last step, <name>" (the card step). No "Check your inbox" and no "Pick a password" screen.
- **How to be sure:** `node scripts/dev-account-tools.mjs status <email>` shows `email_owed: 'true'` and `password_owed: 'true'`.
- [ ] Checked

#### 11. No code email at signup (changed 24 Dec)

- **Where:** ray2
- **Why by hand:** spec 01.5, an email as received
- **Do:** After item 10, look at your Gmail.
- **You should see:** The welcome email only. No "is your Drive247 verification code" email yet.
- **How to be sure:** The code arrives when you do item 104.
- [ ] Checked

#### 12. The leave offer shows once

- **Where:** ray2
- **Why by hand:** PRD story 4
- **Do:** 1. On the card step, tap the ✕. 2. Tap "Continue now", then ✕ again.
- **You should see:** 1: "Your Black Friday price is saved until Monday … Email me a link to finish later". 2: the signup just closes.
- **How to be sure:** In a new private window it shows once again (it is remembered per browser).
- [ ] Checked

#### 13. The "finish later" email link

- **Where:** ray2
- **Why by hand:** PRD story 4, not covered by an eval (email received)
- **Do:** 1. In the leave offer, tap "Email me a link to finish later". 2. Open the email. 3. Open its link in a different browser.
- **You should see:** "Finish setting up your Drive247 account", and the link returns you to the card step, signed in.
- **How to be sure:** Known finding (27 Nov): the link goes to **www.drive-247.com** (live), not ray2, because the address is written into `signup-finish-later` (existing code). Mark failed if so; it works only on the live site.
- [ ] Checked

#### 14. Coming back in the same browser

- **Where:** ray2
- **Why by hand:** PRD story 4
- **Do:** Reach the card step, close the tab, open https://ray2.drive-247.com/?signup=start again.
- **You should see:** "Checking your setup…", then "Last step, <name>" again.
- **How to be sure:** The plan you picked is still ticked.
- [ ] Checked

#### 15. Signing up again with the same email

- **Where:** ray2
- **Why by hand:** PRD story 5, found while testing (27 Nov)
- **Do:** Sign out (private window), sign up again with the same `+N` address, through Business.
- **You should see:** "Welcome back" and, under it, "No password yet? Tap "Forgot password?"".
- **How to be sure:** Item 16 gets you in without ever having chosen a password.
- [ ] Checked

#### 16. "Forgot password?" from signup gets a 3-step signup back in

- **Where:** ray2
- **Why by hand:** found while testing (27 Nov); spec 05.6
- **Do:** On "Welcome back": "Forgot password?" → "Send reset code" → enter the code (runner window or Gmail) and a new password twice → sign in with it.
- **You should see:** "Password updated. Sign in with your new password to carry on." Then the card step.
- **How to be sure:** `status <email>` shows both `email_owed` and `password_owed` as `'false'`. After the portal is built, no verify window appears.
- [ ] Checked

#### 17. "You already have a portal"

- **Where:** ray2
- **Why by hand:** PRD story 5
- **Do:** Sign up with the email of a portal staff member, e.g. the northwind login from `.staging-credentials.local`.
- **You should see:** "This email already has a Drive247 portal account. Sign in at your portal instead, or use a different email address."
- **How to be sure:** No new company appears in Super admin → Signups.
- [ ] Checked

### C. Card step and money

#### 18. Card prices match the landing page (math)

- **Where:** ray2
- **Why by hand:** money math, spec 08, rows 2, 3, 4
- **Do:** On a calculator: 129 × 0.7, 229 × 0.7, 349 × 0.7. Compare with the landing plan cards and with the card step.
- **You should see:** $90.30, $160.30, $244.30 on both. Write down three numbers per plan: yours, the landing page's, the card step's.
- **How to be sure:** The plan prices come from the live Signup Plans (Super admin), not this report: check them there first.
- [ ] Checked

#### 19. The discount follows a plan change (math)

- **Where:** ray2
- **Why by hand:** money math, spec 08, row 10
- **Do:** With BF30, on the card step switch Growth → Scale.
- **You should see:** "$349 $244.30/mo for 3 months, then $349."
- **How to be sure:** Switch back to Growth: "$229 $160.30/mo for 3 months, then $229."
- [ ] Checked

#### 20. Free trial: $0 today, first charge in 14 days (math)

- **Where:** ray2
- **Why by hand:** money math, spec 08, row 5
- **Do:** On the card step, read "Due today" and the first payment date. Count 14 days from today on a calendar.
- **You should see:** "Due today $0" and "Your first payment is on <today + 14 days>".
- **How to be sure:** After a test payment (item 23), Stripe's test dashboard shows the subscription trialing until that date.
- [ ] Checked

#### 21. Promo codes typed by hand

- **Where:** ray2
- **Why by hand:** PRD story 3, Ghulam's section 4
- **Do:** On the card step, without the BF30 link, type: `bf30`, ` BF30 ` (spaces), `NOPE123`. Then remove the code.
- **You should see:** The first two give the BF30 price. `NOPE123` is refused with a message and you can carry on at full price. Removing returns the full price.
- **How to be sure:** Try it on all three plans.
- [ ] Checked

#### 22. An expired promo code is refused

- **Where:** ray2
- **Why by hand:** PRD story 3, spec 08 row 12
- **Do:** In Super admin → Promo codes, make a test code that has already ended (or ask Ghulam for one). Type it on the card step.
- **You should see:** Refused with a message; the plan stays at full price.
- **How to be sure:** BF30 itself ends 1 Dec 2026 04:59:59 UTC; after that it must be refused too.
- [ ] Checked

#### 23. A test card that passes

- **Where:** ray2
- **Why by hand:** spec 01 (a third party's own page), PRD story 1
- **Do:** Card `4242 4242 4242 4242` → "Start my 14-day free trial".
- **You should see:** The logo screen (item 101), then the portal.
- **How to be sure:** In Stripe's test dashboard the customer has a subscription with the BF30 coupon. Known: the sign-in link into the portal needs Ghulam's redirect allow-list; until then you may land on the login page (use item 29).
- [ ] Checked

#### 24. A declined card

- **Where:** ray2
- **Why by hand:** PRD story 6
- **Do:** Card `4000 0000 0000 0002`.
- **You should see:** You stay on the card step with the bank's reason, and can try another card.
- **How to be sure:** No company appears for this signup in Super admin.
- [ ] Checked

#### 25. 3-D Secure

- **Where:** ray2
- **Why by hand:** PRD story 6
- **Do:** Card `4000 0025 0000 3155`, then "Complete" in the test bank window; then again with "Fail".
- **You should see:** Complete: signup goes on. Fail: you stay on the card step with a message.
- **How to be sure:** Only one company is built.
- [ ] Checked

#### 26. BF30 stops after 3 paid bills (math)

- **Where:** ray2
- **Why by hand:** spec 08.16, money math rows 3 and 5
- **Do:** After item 23 with Growth + BF30, open the subscription in Stripe's test dashboard.
- **You should see:** The coupon lasts for 3 paid bills after the trial: <trial end>, +1 month, +2 months at $160.30, then $229.
- **How to be sure:** Stripe's "upcoming invoices" or the coupon's "duration in months" shows when it stops. Write down your date, Stripe's date and the amounts.
- [ ] Checked

#### 27. Rounding never leaves a fraction of a cent

- **Where:** — (proved by Vitest)
- **Why by hand:** money math, spec 08 rows 6, 7
- **Do:** On a calculator: 99.99 × 0.7 = 69.993 and 0.05 × 0.7 = 0.035. No live plan has these prices.
- **You should see:** The rule gives $69.99 and $0.04 (half up). Compare with `evals/RESULTS.md` (08.6, 08.7 passed).
- **How to be sure:** Every price on screen in items 18–20 has exactly two decimals.
- [ ] Checked

### D. The portal: verify window

#### 28. Nothing asks for a code before the first save (changed 24 Dec)

- **Where:** ray2
- **Why by hand:** PRD story 7, spec 04.1
- **Do:** In a new company's portal, finish the tour, open a few pages, then reload.
- **You should see:** No code or password window at any point.
- **How to be sure:** Wait 10 seconds on the dashboard after the tour ends.
- [ ] Checked

#### 29. Right code, then choose a password

- **Where:** ray2
- **Why by hand:** PRD story 7
- **Do:** Type the code (runner window or Gmail). Then a password of 12+ characters with an uppercase letter, a lowercase letter and a number, twice.
- **You should see:** "Choose a password", then the window closes and you stay signed in.
- **How to be sure:** Sign out and sign in with the new password on another browser.
- [ ] Checked

#### 30. Wrong codes and the 5-try limit

- **Where:** ray2
- **Why by hand:** PRD story 8
- **Do:** Type `000000` five times.
- **You should see:** "That code is not right. 4 tries left." … "1 try left", then "Too many tries. Ask for a new code."
- **How to be sure:** The right code is now refused too, until "Send a new code".
- [ ] Checked

#### 31. Send a new code

- **Where:** ray2
- **Why by hand:** PRD story 9
- **Do:** Tap "Send a new code" twice in a row.
- **You should see:** A new code arrives; the second tap asks you to wait (60 seconds).
- **How to be sure:** The old code is refused; the new one works.
- [ ] Checked

#### 32. "Wrong email?" corrects the address

- **Where:** ray2
- **Why by hand:** PRD story 10, one of Ghulam's two "must solve" cases
- **Do:** Tap "Wrong email?", type a new `+N` address, send. Then try the northwind staff email.
- **You should see:** A code goes to the new address and the window now names it. The staff email is refused: "That email already has a Drive247 account."
- **How to be sure:** After finishing, you sign in with the corrected email; the old one no longer works.
- [ ] Checked

#### 33. The 3-day block (changed 24 Dec)

- **Where:** ray2
- **Why by hand:** PRD story 11, spec 04 (the clock is moved on a test account)
- **Do:** On an account that still owes the code: 1. `age <email> 70` → reload. 2. `age <email> 72` → reload.
- **You should see:** 1: no window. 2: "Verify and secure your account" opens by itself, with no ✕, and Escape does nothing.
- **How to be sure:** In 2, finishing both parts closes it and the portal works.
- [ ] Checked

#### 34. Locked out: "Email me a sign-in code"

- **Where:** ray2
- **Why by hand:** PRD story 12, Ghulam's other "must solve" case; spec 05.1
- **Do:** On https://northwind.portal.ray2.drive-247.com/login tap "Email me a sign-in code", enter your email, type the code from Gmail.
- **You should see:** Signed in to the portal.
- **How to be sure:** Ask for a second code at once: the button counts down ("Wait 58s").
- [ ] Checked

#### 35. Sign-in code: unknown email and wrong company

- **Where:** ray2
- **Why by hand:** spec 05.4, 05.5
- **Do:** 1. Ask for a code for an address that has no account. 2. Ask for one as a staff member of a different company.
- **You should see:** 1: the same "If … has an account here, a six-digit code is on its way" as a real account. 2: after the code, "This login belongs to a different company's portal."
- **How to be sure:** Neither creates an account.
- [ ] Checked

### E. The profile

#### 36. Photo: upload, crop, replace, remove

- **Where:** ray2
- **Why by hand:** PRD story 13, spec 06.1
- **Do:** Profile → tap the photo or "Change photo" → pick a picture → crop → save. Replace it, then remove it.
- **You should see:** The new photo in the menu and the sidebar at once.
- **How to be sure:** It is still there after a reload.
- [ ] Checked

#### 37. Photo: too large or not a picture

- **Where:** ray2
- **Why by hand:** PRD story 13
- **Do:** Pick a 20 MB photo, then a PDF.
- **You should see:** A message for each; nothing changes.
- **How to be sure:** The old photo stays.
- [ ] Checked

#### 38. Name shows everywhere

- **Where:** ray2
- **Why by hand:** PRD story 14
- **Do:** Profile → "Your details" → change your name → Save.
- **You should see:** The new name in the sidebar, the menu and the dashboard greeting.
- **How to be sure:** After a reload too.
- [ ] Checked

#### 39. Change email

- **Where:** ray2
- **Why by hand:** PRD story 15, spec 06.5
- **Do:** Profile → "Sign-in" → Change beside Email → a new `+N` address → "Send code" → wrong code once → right code. Then try an address another account uses.
- **You should see:** "Email updated. You now sign in with <new>." The taken address is refused.
- **How to be sure:** Sign out; sign in with the new email works, the old one does not.
- [ ] Checked

#### 40. Change password

- **Where:** ray2
- **Why by hand:** PRD story 16
- **Do:** Profile → "Sign-in" → Change beside Password → type the new password twice → Continue → type the code from the email.
- **You should see:** The profile closes and "Change password" opens as its own window, one field under the other. Then "Check your email". After the code: "Password updated". Cancel or X takes you back to the profile.
- **How to be sure:** The old password is refused at once; the new one works.
- [x] Checked · Hamza · 22 Dec 2026 · on https://no-questions-test.portal.ray2.drive-247.com
- **They said:** "Yes, it worked"

#### 41. Forgot password on the portal login

- **Where:** ray2
- **Why by hand:** PRD story 17, spec 05.6
- **Do:** Login → "Forgot password?" → code → new password.
- **You should see:** Signed in with the new password.
- **How to be sure:** The old password is refused.
- [ ] Checked

### F. Linking Google and email

#### 42. Sign-in methods shows how you sign in

- **Where:** ray2
- **Why by hand:** spec 07.1
- **Do:** Profile → "Sign-in".
- **You should see:** One line each: Email with your address, Password "Set" (or "No password yet"), Google "Not connected" (or "Connected (<email>)").
- [ ] Checked

#### 43. Disconnect Google needs a password first

- **Where:** ray2
- **Why by hand:** PRD stories 19 and 22, spec 07.6
- **Do:** As a Google-only account (no password), tap "Disconnect".
- **You should see:** "Set a password first.", and the "Set a password" window opens.
- **How to be sure:** `status <email>` still lists the Google sign-in.
- [ ] Checked

#### 44. A Google-only account sets a password

- **Where:** ray2
- **Why by hand:** PRD story 18, spec 07.2
- **Do:** Profile → "Sign-in" → Set beside Password → new password → code.
- **You should see:** Password: "Set".
- **How to be sure:** Sign in with that password; Google still works too.
- [ ] Checked

#### 45. Connect Google with the same email

- **Where:** ray2, and after Ghulam turns on Google and "manual linking" in Supabase Auth
- **Why by hand:** PRD story 20, spec 07.3 (Google's own page)
- **Do:** Sign-in methods → "Connect Google" → pick the Google account with the same email.
- **You should see:** Back in the portal: "Google connected".
- **How to be sure:** Sign out, "Continue with Google" signs you in to the same account.
- [ ] Checked

#### 46. A Google account with a different email is refused

- **Where:** as item 45
- **Why by hand:** PRD story 21
- **Do:** "Connect Google" → pick a Google account with another email.
- **You should see:** "You chose <the Google email>. Please choose <your email> instead, the email you use here." Nothing connected.
- **How to be sure:** Signing in with that Google account does not open this portal account.
- [x] Checked · Hamza · 22 Dec 2026 · on https://no-questions-test.portal.ray2.drive-247.com
- **They said:** "Yes, it showed"

#### 47. Changing email with Google connected

- **Where:** ray2
- **Why by hand:** PRD story 23, spec 07.9
- **Do:** With Google connected and a password set, change the email (item 39).
- **You should see:** "You now sign in with <new>. Google was disconnected because your email changed…"
- **How to be sure:** With Google and **no** password, the change is refused: "Set a password first".
- [ ] Checked

### G. Other people, Super admin

#### 48. An invited staff member

- **Where:** ray2
- **Why by hand:** PRD story 24, Ghulam's section 4 "other people"
- **Do:** Portal → Users → invite a `+N` address as staff. Sign in as them with the temporary password.
- **You should see:** They are asked to choose their own password (a code first). They never see the "Check your email" window from item 28.
- **How to be sure:** The temporary password is 16 characters with upper, lower, a number and a symbol.
- [ ] Checked

#### 49. Signups list in Super admin

- **Where:** ray2 (step names); and the "email confirmed / password set" line
- **Why by hand:** spec 09.5, Ghulam's section 4 "what gets recorded"
- **Do:** https://admin.ray2.drive-247.com → Retention → Signups. Find each `+N` you used today.
- **You should see:** "stopped at about you / at the business / at the card" and "At the card step, no card yet". "Email confirmed, password set" or "No password yet · N days left" (amber), "… · 3-day point passed" (red).
- **How to be sure:** Older rows read "at the email code (old signup)" / "at the password (old signup)".
- [ ] Checked

### I. From review 1 (28 Nov)

#### 53. A ray2 signup lands on the ray2 portal

- **Where:** ray2
- **Why by hand:** review 1 answer 2.2, spec 02.7
- **Do:** Sign up on https://ray2.drive-247.com with a new `+N` address and pay with `4242 4242 4242 4242`.
- **You should see:** You land on `https://<your-slug>.portal.ray2.drive-247.com`, not `portal.drive-247.com` and not localhost. The welcome email's "Open your portal" goes there too.
- **How to be sure:** Read the address bar and hover the email's button.
- **Claude ran it (not a tick):** 28 Nov with `+24` ("Hamza Ray Two"): landed on `hamza-ray-two.portal.ray2.drive-247.com`, signed in. The welcome email's button was not checked.
- [ ] Checked

#### 54. After paying you come back to ray2, not localhost

- **Where:** ray2
- **Why by hand:** review 1 answer 2.1 (redirect URLs on staging)
- **Do:** The same signup as item 53, through Stripe's card page.
- **You should see:** After paying you return to a ray2 address. Never `localhost:3000`.
- [ ] Checked

#### 55. "Finish later" from ray2 opens ray2

- **Where:** ray2 (phone)
- **Why by hand:** review 1 answer 2.7, spec 01.14
- **Do:** On a phone, reach the card step on ray2 and tap "Email me a link to finish later". Open the email.
- **You should see:** The link starts `https://ray2.drive-247.com/?signup=finish`, not www. It opens the card step, signed in.
- [ ] Checked

#### 56. The three Google buttons on ray2

- **Where:** ray2
- **Why by hand:** review 1 answer 2.3 (after the staging Google client and the two Vercel flags)
- **Do:** 1. Signup: "Continue with Google". 2. Portal login: "Sign in with Google". 3. Portal profile → "Sign-in" → Connect beside Google with the same Gmail.
- **You should see:** All three work. A Google account with a different email is refused with the PRD's message.
- **Claude ran it (not a tick):** 28 Nov with `hamza.shafique12123@gmail.com`: signup button → Google → back to ray2; portal login with Google → dashboard; Profile → Disconnect ("Google disconnected", row "Not connected") → Connect Google → "Connected". A different-email Google account was not tried.
- [ ] Checked

#### 57. The 3-day block screen is never a dead end (phone)

- **Where:** phone (ray2)
- **Why by hand:** review 1 answer 2.4, Ghulam's condition
- **Do:** `node scripts/dev-account-tools.mjs age <email> 73` on a test account that still owes its code; sign in to the portal on a phone.
- **You should see:** The window cannot be closed and always shows **"Send a new code"** and **"Wrong email?"**, on a 360-wide screen too, also right after a wrong code and while the 60-second wait counts down.
- [ ] Checked

#### 58. Super admin refuses a trial of 28 days or more

- **Where:** ray2 (https://admin.ray2.drive-247.com → Signup Plans)
- **Why by hand:** review 1 answer 2.5, spec 08.19 (capped at 27 after Ghulam's answer, 29 Nov)
- **Do:** On any plan, Free trial: type 28, then 45, then 27. Put it back to 14 afterwards.
- **You should see:** 28 and 45: "A signup trial must be 27 days or fewer (1 to 27)." and Save stays off. 27 is accepted.
- [ ] Checked

#### 59. A returning Google signup opens the ray2 portal

- **Where:** ray2
- **Why by hand:** spec 02.9 (found on ray2, 28 Nov)
- **Do:** With a Google account that already has a company (yours does: "Hamza Google Test"), open https://ray2.drive-247.com → Start free trial → "Continue with Google" → choose that account.
- **You should see:** No "Name your business" screen. The onboarding-call screen, then the arrow opens `https://hamza-google-test.portal.ray2.drive-247.com`, signed in. Never `portal.ray3`.
- **Claude ran it (not a tick):** 28 Nov after the fix: no business-name screen, landed on `hamza-google-test.portal.ray2.drive-247.com`, signed in. Before the fix it went to `portal.ray3`.
- [ ] Checked

#### 60. The trial banner shows the real first charge

- **Where:** ray2 (a new account's portal)
- **Why by hand:** spec 08.20, money
- **Do:** Sign up on ray2 with a new `+N` address (BF30 is on until 30 Nov), pay with `4242`, land in the portal and watch the purple banner at the top while the page loads.
- **You should see:** First "Your card will be charged on 12 Dec…" with no amount, then "**$90.30**". Never "$129". Write down three numbers: your calculator's ($129 × 0.7), the banner's, and the card step's first payment.
- **Claude ran it (not a tick):** 28 Nov on `hamza-final-check.portal.ray2`: 2 s after load, no amount; 8 s, "$90.30". $129 did not appear.
- [ ] Checked

#### 61. "Your free trial is on" says nothing was charged

- **Where:** ray2 (a new account, first visit to the portal)
- **Why by hand:** spec 08.20
- **You should see:** The window says "Your free trial is on", "Nothing has been charged", Plan and "First payment" with a date. No amount, and not "Your payment went through".
- **Claude ran it (not a tick):** 28 Nov on `hamza-google-test.portal.ray2`: exactly that wording, "First payment: December 12, 2026".
- [ ] Checked

#### 62. The card step never shows a guessed price

- **Where:** ray2, laptop and phone
- **Why by hand:** a screen while it loads
- **Do:** Sign up with a new `+N` address and watch the card step from the moment it opens.
- **You should see:** Grey placeholder lines until the real numbers come: $0 today, the 14-day trial, $90.30. Never "Today $129, your first month". No sideways scrollbar at the bottom.
- **Claude ran it (not a tick):** 28 Nov in Chrome: the real numbers within about 3 s, no $129 at any point; the page as wide as the window (no sideways scroll).
- [ ] Checked

#### 63. "Check your email" names your address

- **Where:** ray2 (a new account's portal)
- **Why by hand:** a screen; spec 03
- **Do:** Open the window as in item 104.
- **You should see:** "Enter the 6-digit code we sent to **your +N address**". The address is never missing.
- **Claude ran it (not a tick):** 28 Nov on `hamza-final-check.portal.ray2`: the address shown in full.
- [ ] Checked

#### 64. The signup step indicator is centred on a phone

- **Where:** a real iPhone, https://ray2.drive-247.com → Start free trial
- **Why by hand:** a phone layout (iPhone review, 29 Nov)
- **Do:** Go through the signup steps to the card step, looking at the three short bars at the bottom.
- **You should see:** The three bars centred at the bottom of the screen, as on a laptop, on every step. Not at the bottom left.
- [x] Checked · Hamza · 29 Nov 2026 · on a real iPhone, https://ray2.drive-247.com
- **They said:** "the centred step indicator … this is done"

#### 65. The card step timeline gives every discounted payment its own row (found while testing)

- **Where:** a real iPhone, https://ray2.drive-247.com, the card step
- **Why by hand:** found while testing (29 Nov): "12 Jan · Payments 2 to 3" read as if February was skipped
- **You should see:** Today $0; 12 Dec, 12 Jan and 12 Feb each on their own row at $90.30 (with $129 crossed out); 12 Mar $129, full price.
- [x] Checked · Hamza · 29 Nov 2026 · on a real iPhone, https://ray2.drive-247.com
- **They said:** "the timeline with 12 Feb on its own row … this is done"

#### 66. Back on the card step opens the finish-later offer, and nothing else does (found while testing)

- **Where:** a real iPhone, https://ray2.drive-247.com, the card step
- **Why by hand:** found while testing (29 Nov): the offer used to open on mouse movement; now only the X or Back opens it
- **You should see:** Pressing Back on the card step opens "Your Black Friday price is saved until Monday".
- [x] Checked · Hamza · 29 Nov 2026 · on a real iPhone, https://ray2.drive-247.com
- **They said:** "Back on the card step opening the popup … this is done"

#### 67. The cross, the logo loader and the Sign in screen (Ghulam's video, 22 Dec)

- **Where:** a real iPhone and a computer, https://ray2.drive-247.com
- **Why by hand:** three looks changed on 22 Dec after Ghulam's review of the iPhone recording
- **Do:** Open the signup, then "Sign in", then "Forgot password?". Sign up with a new `+N` address to the end.
- **You should see:** The cross in the top right corner of every one of those screens. On Sign in: "Welcome back", one short line, "Forgot password?" on the password's line, and "New here? Create an account" alone under the button. After the last question: the Drive247 mark with a ring turning round it on the light purple background, which goes straight into "Checking your details".
- **How to be sure:** Tap a field on the iPhone: the keyboard and Safari's bars behave as before, and the page behind never shows.
- [ ] Checked

#### 68. A new owner goes straight to the dashboard (Ghulam's video, 21 Dec)

- **Where:** ray2
- **Why by hand:** Ghulam's video, 21 Dec (3:55, 4:50), a screen
- **Do:** Sign up with a new `+N` address and open the portal.
- **You should see:** No "How many vehicles…" questions. On the dashboard, no "free setup call with Bryan" line; the Connect Stripe line and Bryan's card in the sidebar are there.
- **How to be sure:** Refresh the page: still no questions.
- [ ] Checked

#### 69. The emailed code window (Ghulam's video, 21 Dec)

- **Where:** ray2
- **Why by hand:** Ghulam's video, 21 Dec (5:33), a screen
- **Do:** Open the window as in item 104.
- **You should see:** A centred window with six white boxes that have a clear outline, the active one purple. No grey boxes.
- **How to be sure:** A wrong code is refused with a message.
- [ ] Checked

#### 70. Drive247 emails look like normal emails (Ghulam's video, 21 Dec)

- **Where:** ray2
- **Why by hand:** Ghulam's video, 21 Dec (6:01, 6:45), emails as received
- **Do:** Open the welcome, code and reset emails in Gmail.
- **You should see:** The logo, plain text, one button and a small footer. No boxed cards. The code is in large digits.
- **How to be sure:** Read one on a phone too.
- [ ] Checked

#### 71. The first password window (Ghulam's video, 21 Dec)

- **Where:** ray2
- **Why by hand:** Ghulam's video, 21 Dec (7:03), a screen
- **Do:** After the email is confirmed, look at "Choose a password".
- **You should see:** Password, then confirm password, then four rules: 12 characters or more, an uppercase letter, a lowercase letter, a number.
- **How to be sure:** An 11-character password is refused.
- [ ] Checked

#### 72. A message after saving the first password (Ghulam's video, 21 Dec)

- **Where:** ray2
- **Why by hand:** Ghulam's video, 21 Dec (8:15), a screen
- **Do:** Choose a password and save it.
- **You should see:** "Password saved".
- **How to be sure:** Signing in with that password works.
- [x] Checked · Hamza · 22 Dec 2026 · on ray2
- **They said:** "Yes, it showed Password saved"

#### 73. The trial strip is at the very top (Ghulam's video, 21 Dec)

- **Where:** ray2
- **Why by hand:** Ghulam's video, 21 Dec (8:50), a screen
- **Do:** Open the dashboard of a company on its trial.
- **You should see:** "Your free trial ends…" across the very top of the page, end to end, above the sidebar and the search bar.
- **How to be sure:** It stays there on Billing and on a phone.
- [ ] Checked

#### 74. The new features card (Ghulam's video, 21 Dec)

- **Where:** ray2
- **Why by hand:** Ghulam's video, 21 Dec (9:07), a screen
- **Do:** Open the dashboard of No Questions Test or Welcome Mail Test (a test feature is published for these two only).
- **You should see:** The "Expense Tracker" card on the dashboard; pressing it opens its window.
- **How to be sure:** No other window opens over it.
- [ ] Checked

#### 75. Bryan's face on phones (Ghulam's video, 22 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 22 Dec (0:00), a screen
- **Do:** Sign up on a phone and wait for the build screen.
- **You should see:** Bryan's photo beside the call offer.
- **How to be sure:** The photo is whole, not cut or squashed.
- **Replaced 24 Dec 2026:** the step screens and Bryan's offer are gone from signup (Neema and Ghulam). See item 101.

#### 76. No white strip at the bottom on an iPhone (Ghulam's video, 22 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 22 Dec (0:35), a screen
- **Do:** Sign up on an iPhone and watch the bottom of the purple build screen.
- **You should see:** Purple down to the bottom edge, and no landing page showing under it.
- **How to be sure:** The strip at the top, behind the clock, stays: it is Safari's own area.
- **Replaced 24 Dec 2026:** the step screens and Bryan's offer are gone from signup (Neema and Ghulam). See item 101.

#### 77. The build screen's steps on phones (Ghulam's video, 22 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 22 Dec (1:03), a screen
- **Do:** Look at the step lines while the workspace is built.
- **You should see:** The lines are centred, and there is no "Step 8 of 8".
- **How to be sure:** A computer looks the same as before.
- **Replaced 24 Dec 2026:** the step screens and Bryan's offer are gone from signup (Neema and Ghulam). See item 101.

#### 78. No cross on "You're live" on phones (Ghulam's video, 22 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 22 Dec (1:37), a screen
- **Do:** Finish a signup on a phone.
- **You should see:** "You're live" with no cross in the corner.
- **How to be sure:** On a computer the cross is still there.
- [ ] Checked

#### 79. The free trial strip is one line on phones (Ghulam's video, 22 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 22 Dec (2:15), a screen
- **Do:** Open the dashboard of a company on its trial, with no card, on a phone.
- **You should see:** One line, such as "Trial ends Jan 5 · 20% off saved · Add card".
- **How to be sure:** Add card opens the Add a card window.
- [ ] Checked

#### 80. The Connect Stripe box on phones (Ghulam's videos, 22 and 23 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's videos, 22 Dec (4:12) and 23 Dec (2:51), a screen. Changed on 23 Dec: one line was too small
- **Do:** Open the dashboard of a company that has not connected Stripe, on a phone.
- **You should see:** The full sentence, with "Connect Stripe" under it, on a light purple box with no cross.
- **How to be sure:** Tapping Connect Stripe opens Stripe in Integrations.
- [ ] Checked

#### 81. One logo loader from signup to the dashboard (Ghulam's video, 22 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 22 Dec (4:49), a flow through several screens
- **Do:** Sign up and go on to the portal.
- **You should see:** The same Drive247 logo loader on the same light purple each time something loads.
- **How to be sure:** No white "Loading" screen and no small spinning circle in between.
- [ ] Checked

#### 82. The tour highlight sits evenly (Ghulam's video, 22 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 22 Dec (5:39), a screen
- **Do:** Start the quick tour on a phone and look at "Start with a vehicle" and "Then a customer".
- **You should see:** The clear box stays inside the bottom bar, with the same space above and below.
- **How to be sure:** On the other steps the space is equal on opposite sides.
- [x] Checked · Hamza · 22 Dec 2026 · on a real iPhone, ray2
- **They said:** "Looks right"

#### 83. An email that already has an account (found while testing, 22 Dec)

- **Where:** ray2
- **Why by hand:** found while testing, a screen
- **Do:** Start a signup with an email that already has an account and press Continue on step 1.
- **You should see:** "This email is already associated with an account." under the email, with a Sign in link.
- **How to be sure:** The business page never opens.
- [ ] Checked

#### 84. The card window and the email code window (found while testing, 22 Dec)

- **Where:** ray2, on a phone
- **Why by hand:** spec 04.9, two windows on one screen
- **Do:** On an account whose email is not confirmed yet, press Add card and leave the window open for 15 seconds. Then close it.
- **You should see:** No code window while the card window is open. It opens a few seconds after you close the card window.
- **How to be sure:** You can type in the card form the whole time.
- [ ] Checked

#### 85. Bryan's call offer has no cross (Ghulam's video, 23 Dec)

- **Where:** ray2, on a phone
- **Why by hand:** spec 02.5, a screen
- **Do:** Sign up and wait for Bryan's offer on the purple build screen.
- **You should see:** "Book a call" and "Not now", and no cross on the card.
- **How to be sure:** After pressing "Not now", his reply shows with a cross to put it away.
- **Replaced 24 Dec 2026:** the step screens and Bryan's offer are gone from signup (Neema and Ghulam). See item 101.

#### 86. The trial strip stands out on phones (Ghulam's video, 23 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** Ghulam's video, 23 Dec (2:38), a screen
- **Do:** Open the dashboard of a company on its trial on a phone.
- **You should see:** The strip at the top is a stronger purple than the header under it.
- **How to be sure:** The words and the link in it are easy to read.
- [ ] Checked

#### 87. The email code window: countdown and two ends (Ghulam's video, 23 Dec)

- **Where:** ray2, on a phone
- **Why by hand:** spec 03.20, a screen
- **Do:** Open the window as in item 104.
- **You should see:** "Resend in 60s" counting down on the left and "Wrong email?" on the right.
- **How to be sure:** At 0 it changes to "Send a new code" and can be pressed.
- [ ] Checked

#### 88. The profile in two tabs, on a computer (Ghulam's video, 23 Dec)

- **Where:** ray2, on a computer
- **Why by hand:** spec 06.11, a screen
- **Do:** Open the profile. Look at both tabs, then press Change beside Email and go Back.
- **You should see:** "Your details" has only the photo and the name. "Sign-in" has Email, Password and Google, one line each. The box for a new email shows only after Change.
- **How to be sure:** A name you typed is still there after looking at the other tab.
- [x] Checked · Hamza · 23 Dec 2026 · on https://after-main-two.portal.ray2.drive-247.com
- **They said:** "Looks right"

#### 89. The profile in two tabs, on a phone (Ghulam's video, 23 Dec)

- **Where:** ray2, on a real iPhone
- **Why by hand:** spec 06.11, a screen
- **Do:** Open the menu, tap your name, then Profile. Look at both tabs, then tap Change beside Email.
- **You should see:** The same two tabs. Nothing is cut off; a long email goes onto a second line.
- **How to be sure:** With the keyboard open, "Send code" can still be reached.
- [ ] Checked

#### 90. Bryan's calendar is the same in signup and in the portal (Ghulam's video, 23 Dec)

- **Where:** ray2, on a computer and on a phone
- **Why by hand:** spec 02.10, 02.13, a screen
- **Do:** Sign up and press "Book a call". When the portal is ready, look at the calendar, then press the cross. In the portal, open "Free onboarding call" from the sidebar.
- **You should see:** The same window both times: Bryan and the purple panel, the month, the times, the same free days. The cross takes you into the portal.
- **How to be sure:** Pick the same day in both: the list of times is the same.
- **Replaced 24 Dec 2026:** the step screens and Bryan's offer are gone from signup (Neema and Ghulam). See item 101.

#### 91. A call booked in signup shows in the portal (Ghulam's video, 23 Dec)

- **Where:** ray2
- **Why by hand:** spec 02.11 and feat-004 spec 09.22, crosses two sites
- **Do:** Sign up, press "Book a call", pick a time, press "Book the call", wait five seconds, then "Done".
- **You should see:** "You are booked with Bryan" with your day and time, and it stays that way. In the portal the card says "Onboarding call booked" with the same time.
- **How to be sure:** Cancel the call from the portal afterwards, so the time is free again.
- **Replaced 24 Dec 2026:** the step screens and Bryan's offer are gone from signup (Neema and Ghulam). See item 101.

#### 92. Bryan's calendar fits a short laptop screen (found while testing, 23 Dec)

- **Where:** ray2, on a computer, in the signup and in the portal
- **Why by hand:** feat-004 spec 09.23, a screen
- **Do:** Open Bryan's calendar in both, on the laptop where the window touched the top and bottom.
- **You should see:** Space above and below the window. The logo, the cross and "Included free with your Drive247 trial" are whole. The list of times scrolls.
- **How to be sure:** Pick a time: "Book the call" shows without scrolling.
- [ ] **Failed** · Hamza · 23 Dec 2026
- **They said:** "on samller desktop screen, the signup bryan popup have not any space from top and bottom."

#### 93. Bryan's calendar on a phone: the day, Next, then the time (Ghulam's video, 23 Dec)

- **Where:** ray2, on a phone, in the signup and in the portal
- **Why by hand:** feat-004 spec 09.24, a screen
- **Do:** Open the calendar, pick a day, press "Next", then "Change the day", pick another day, press "Next" and pick a time.
- **You should see:** Bryan in one small row at the top. The window sits in the middle with clear space above and below. Nothing scrolls on the day or the time screen.
- **How to be sure:** The times change with the day, and "Your details" shows the time you picked beside Bryan's photo.
- [x] Checked · Hamza · 23 Dec 2026 · on ray2, on an iPhone
- **They said:** "Looks right"

#### 94. The top of the dashboard on a phone (Ghulam's video, 23 Dec)

- **Where:** ray2, on an iPhone, in a company on trial with no Stripe
- **Why by hand:** feat-021 spec 03.12, only a real iPhone shows it
- **Do:** Open the dashboard and look at the strip and the "Connect Stripe" box.
- **You should see:** About the same purple above and below "Trial ends …". The Stripe box is close under the icons.
- **How to be sure:** "Add card" in the strip still opens the card window.
- [x] Checked · Hamza · 23 Dec 2026 · on ray2, on an iPhone
- **They said:** "Looks right"

#### 95. The tour's clear box stays on its own item (found while testing, 23 Dec)

- **Where:** ray2, on a computer
- **Why by hand:** found while testing, a screen
- **Do:** Customers → Tour → "Your customers at a glance". Look at the filter button, a customer's row, the column titles and the download button.
- **You should see:** Only that one thing is clear. Nothing next to it, above it or below it is half clear.
- **How to be sure:** On a row, the names above and below are fully dimmed.
- [ ] Checked

#### 96. The last card's buttons fit (found while testing, 23 Dec)

- **Where:** ray2, on a computer and on a phone
- **Why by hand:** found while testing, a screen
- **Do:** Go to the last card of a topic, "Take the list with you" for example.
- **You should see:** "7 of 7" on one line with Back and Done, and the "Next: Adding a customer" button whole on its own row under them.
- **How to be sure:** Nothing is cut off at the card's right edge.
- [ ] Checked

#### 97. The page behind the tour takes no clicks (found while testing, 23 Dec)

- **Where:** ray2
- **Why by hand:** found while testing, a screen
- **Do:** With a tour card open, press the menu, a customer's row, Add Customer and the clear box itself.
- **You should see:** Nothing opens and the tour stays where it is. Next, Back, Done and the X still work.
- **How to be sure:** After closing the tour, the same places work again.
- [ ] Checked

#### 98. The License and face check tour points at a different thing each time

- **Why by hand:** a screen (found while testing: every card sat on the "Verification" heading)
- **Do:** on your ray site open **Customers**, press **Tour**, then **License and face check**. Press Next to the end.
- **You should see:** five cards, on: the Driver verification box, the word beside it (Not verified), the Verify button, the "Checked against" line, and the Verification column on the list.
- **How to be sure:** no two cards are in the same place. For a verified customer there is no Verify button, so that card is left out.
- [ ] Checked

#### 99. A customer with nothing yet gets one card, not six on a heading

- **Why by hand:** a screen
- **Do:** in a company whose newest customer has no rentals, run the tours **Their rentals and fines** and **What they owe and have paid**.
- **You should see:** one card on the "No rentals yet" box and one on the "No charges or payments" box, each saying what will show there. The fines card follows the rentals one.
- **How to be sure:** the counter on the card matches the number of cards you really get.
- [ ] Checked

#### 100. The tour never opens the phone's keyboard (found while testing, 24 Dec)

- **Where:** ray2, on a real phone
- **Why by hand:** only a real phone has the keyboard
- **Do:** on **Customers** press **Tour**, then **Adding a customer**, and press Next to the end. Do the same with **Vehicles**, **Adding a vehicle**.
- **You should see:** the keyboard stays closed on every step.
- **How to be sure:** after the tour, open **Add Customer** yourself and tap a field: the keyboard opens as usual.
- [x] Checked · Hamza · 24 Dec 2026 · on https://northwind.portal.ray2.drive-247.com, on a phone
- **They said:** "Yes, stays closed" (about Adding a customer; Adding a vehicle was only run at phone size in Chrome, where no field was selected)

### H. Phones and emails as received

#### 101. One loading screen after signup (Neema's and Ghulam's video, 24 Dec)

- **Where:** ray2, on a computer and on a phone
- **Why by hand:** spec 02.14, 02.15, a screen
- **Do:** Sign up with a new `+N` address and press "Create my workspace".
- **You should see:** Only the logo with one line under it: "Starting your free trial…", "Building your portal…", "Opening your portal…". Then your dashboard opens by itself.
- **How to be sure:** No step screens, no Bryan, no calendar, no cross. The logo never disappears or starts again, from the first line until the dashboard.
- [ ] Checked

#### 102. How long the loading screen takes (Neema's and Ghulam's video, 24 Dec)

- **Where:** ray2
- **Why by hand:** spec 02.16, timing on a real connection
- **Do:** Time it from pressing "Create my workspace" until you see your dashboard. Do it twice.
- **You should see:** About 9 to 12 seconds to the dashboard itself. Before 24 Dec it was about 30 to the portal page alone. (Timed on ray2 on a computer, 24 Dec: 10.9.)
- **How to be sure:** In the portal, your booking site has its starter pages, and the welcome email arrives within a minute.
- [ ] Checked

#### 103. Bryan's calendar inside the tour (Neema's and Ghulam's video, 24 Dec)

- **Where:** ray2, on a computer and on a phone
- **Why by hand:** feat-004 spec 09.25 to 09.27, a screen
- **Do:** In a new company, go through the tour to its last stop, "Book a free onboarding call". Press "Pick a time with Bryan". Close the calendar with its cross, then press Bryan's card itself. Close it again and press Next. Do not book a real time.
- **You should see:** Bryan's calendar opens in front of you both times, and the tour is not on top of it. When you close it, the tour is back on the same stop. Next goes to the last card.
- **How to be sure:** The tour never ends or starts again because of the calendar, and you can finish it without booking.
- [ ] Checked

#### 104. The code and password window on the first vehicle (Neema's and Ghulam's video, 24 Dec)

- **Where:** ray2, on a computer and on a phone
- **Why by hand:** spec 03.2, 03.21, 04.1, 04.2, a screen and an email as received
- **Do:** In a new company, open Vehicles → Add Vehicle, fill everything in and press the last button, "Add vehicle". Enter the code from your email, then choose a password (12+ characters, an uppercase letter, a lowercase letter and a number) and press "Save and add vehicle".
- **You should see:** One window, "Verify and secure your account", with two parts: 1 "Confirm your email" and 2 "Choose a password". After the right code, part 1 gets a green tick and part 2 opens in the same window. After the password, the window closes and the vehicle is saved by itself.
- **How to be sure:** The vehicle is in your list with its photo. Add a second vehicle: no window. Sign out and sign in with the new password.
- [ ] Checked

#### 105. The same window on the first customer, and closing it (24 Dec)

- **Where:** ray2, on a computer and on a phone
- **Why by hand:** spec 04.2, a screen
- **Do:** In another new company, open Customers → Add Customer, fill it in and press "Add customer". Close the window with its cross. Press "Add customer" again and finish both parts.
- **You should see:** After the cross: no customer is added and everything you typed is still there. After finishing: the customer is saved by itself.
- **How to be sure:** The customer is in the list once, not twice.
- [ ] Checked

#### 50. Every screen on a real iPhone and Android phone

- **Where:** phone (ray2): iPhone Safari and Chrome, Android Chrome
- **Why by hand:** Ghulam's section 5, not covered by an eval
- **Do:** Go through items 1–25, 28–44 and 53–58 on each phone, small (360 wide) and large (430 wide) if you have them.
- **You should see:** Nothing cut off, no sideways scroll, the main button reachable, the keyboard never covers the field or the button, numbers keyboard for codes and phone, email keyboard for email.
- **How to be sure:** Known small things on the signup screens (for Ghulam, 27 Nov): colour dots 24×24, terms box 16×16, "Sign in" link 20 px tall.
- [ ] Checked

#### 51. Inside Instagram and Facebook

- **Where:** phone (ray2)
- **Why by hand:** Ghulam's section 5, spec 07.10
- **Do:** Send yourself the ray2 link in Instagram and in Facebook Messenger; open it there. Sign up to the card step; open the portal profile.
- **You should see:** Google sign-in hidden; the card step offers "Open in Safari / Chrome"; Sign-in methods says "Open this page in your browser to change Google."
- **How to be sure:** Opening in Safari/Chrome continues where you were.
- [ ] Checked

#### 52. The emails as received

- **Where:** your Gmail (ray2)
- **Why by hand:** not covered by an eval (emails are never received there)
- **Do:** Read each email you got today: the signup code, the sign-in code, the reset code, "finish later", and the staff invite.
- **You should see:** The right name, a code that works, links that open the right site, Drive247 as the sender, no broken characters.
- **How to be sure:** Read every new sentence out loud: none should be confusing. Codes paste into the six boxes and the phone's "from Mail" suggestion fills them.
- [ ] Checked

---

## Part 2 · Staging look (during the relay)

#### S1. Signup is 3 steps on staging

- **Do:** https://staging.drive-247.com/?signup=start with a new `+N` address, to the card step.
- **You should see:** About you → Business → "Last step". No code or password screen.
- [ ] Checked

#### S2. The verify window on the staging portal

- **Do:** Sign in to the staging portal as that account (item 34's sign-in code).
- **You should see:** "Verify and secure your account" when you save a first vehicle or customer.
- [ ] Checked

## Part 3 · Production check (straight after the relay)

#### P1. Northwind login offers "Email me a sign-in code"

- **Do:** https://northwind.portal.drive-247.com/login → "Email me a sign-in code" with your own northwind staff email.
- **You should see:** The code arrives and signs you in.
- [ ] Checked

#### P2. The northwind profile shows Sign-in methods

- **Do:** Signed in as your northwind staff account on https://northwind.portal.drive-247.com, open the profile.
- **You should see:** "Sign-in methods" with Email and password ✓, and Google as Connect or Connected. No new company is created and nothing is paid (review 1: no real signup on production).
- [ ] Checked
