# QA report · feat-032 · Notifications and emails QA

**Checked by:** Hamza · **Status:** 3 of 24 checked · **Evals:** none (a QA pass on existing work, from Haris's guide of 18 December 2026)

| Part | Where | Checked |
|---|---|---|
| 1. Full check | https://northwind.portal.ray2.drive-247.com, https://northwind.ray2.drive-247.com and https://admin.ray2.drive-247.com | 3 of 21 |
| 2. Staging look | the staging sites | 0 of 2 |
| 3. Production check | northwind, live | 0 of 1 |

**Ticks are Hamza's only.** "Claude saw" is what Claude saw on ray2 on 18 December 2026. The box stays open until Hamza has looked and said so. The codes in brackets (A1, D7…) are the tests in Haris's guide.

## Part 1 · Full check

### The eight fixes

### 1. A renter's cancel request shows on the rental (D8)
- **Why by hand:** PRD stories 1 and 2; a screen.
- **Do:** As a renter, ask to cancel a paid rental. As staff, open that rental in the portal.
- **You should see:** "The customer asked to cancel" with the reason. "Go to Payments" opens Payments, where "Cancel rental" is.
- **How to be sure:** open a closed or cancelled rental; the message is not there.
- **Claude saw:** shown on a pending and an active rental; not on a closed or cancelled one; right with a very long reason, with no reason and at phone width. The request was set in the data for these checks, not sent by a renter.
- [ ] Checked

### 2. One notice for one signature (D3)
- **Why by hand:** PRD story 3; BoldSign's own page.
- **Do:** Send an agreement to a test renter, sign it, then open the renter's bell.
- **You should see:** one "Rental Agreement Signed".
- **Claude saw:** the "signed" message replayed three times at once gave one notice; "signed" and "completed" together gave one. Not repeated with a new real signature.
- [ ] Checked

### 3. A cancelled agreement never says signed
- **Why by hand:** PRD story 4; there is no eval.
- **Do:** Resend an agreement so that the first one is replaced, then open the renter's bell.
- **You should see:** no "Rental Agreement Signed" for the first one.
- **Claude saw:** a late "signed" message replayed for a cancelled agreement gave no notice, and the agreement did not change.
- [ ] Checked

### 4. The renter's bell number matches its list
- **Why by hand:** PRD story 5; a screen.
- **Do:** As staff, send the renter a chat message. As the renter, look at the bell, then open it.
- **You should see:** the bell's number equals the unread notices in the list; the message is counted on Messages only.
- **Claude saw:** bell 8, list 8, with one more unread chat message.
- [ ] Checked

### 5. Many chat messages do not hide other notices
- **Why by hand:** PRD story 6; there is no eval.
- **Do:** Open the bell of a renter with more than 50 chat messages.
- **You should see:** their booking and agreement notices are still there.
- **Claude saw:** before the fix "No notifications"; after it, bell 8 and list 8 with 55 messages in front. With 60 new notices the bell shows "9+" and the list 50, and "Mark all as read" cleared the older ones too.
- [ ] Checked

### 6. Settings and its parts stay in step for a manager
- **Why by hand:** PRD story 7; a screen.
- **Do:** Team → a test manager → Edit Permissions. Tick Settings and Notifications, set Notifications to Edit, save. Sign in as that manager and change a notification setting.
- **You should see:** Settings changes to Edit by itself, and the manager can save the change.
- **Claude saw:** both switches move together and the right permissions were saved. Not checked signed in as the manager.
- [ ] Checked

### 7. The logo in our emails can be read (F2)
- **Why by hand:** PRD story 8; an email as received.
- **Do:** Super admin → Notifications → Portal is ready → Email → send a test to yourself. Open it.
- **You should see:** "Drive247" in dark and purple letters on a white box, the same as the preview.
- **Claude saw:** readable in the email received at 20:29, and in the light and dark previews.
- [ ] Checked

### 24. A notice opens the right part of the rental (found while testing)
- **Why by hand:** PRD story 9; a tap on a real phone.
- **Do:** On the phone, tap "Fine recorded", then "Refund processed". Then click the same two in the portal's bell.
- **You should see:** rental R-89dcb2 open on Payments each time, not on Customer.
- [ ] **Failed** · Hamza · 18 Dec 2026 · iPhone, on ray2, before the fix
- **They said:** "I tapped on the notifications and I just redirect to on both notifications. I redirect to the customer screen."

### Pop-ups

### 8. A test pop-up arrives (A1, A2)
- **Why by hand:** a real device.
- **Do:** Portal → Settings → Notifications → Push notifications → turn on → Send a test.
- **You should see:** "Test notification" within a few seconds.
- [x] Checked · Hamza · 18 Dec 2026 · computer and iPhone
- **They said:** "Yes, both"

### 9. A pop-up arrives with the portal closed (A4)
- **Why by hand:** a real device.
- **Do:** Close every portal tab, leave Chrome running, and send a chat message as the renter.
- **You should see:** "New Message". Clicking it opens Messages.
- [x] Checked · Hamza · 18 Dec 2026 · computer
- **They said:** "Shown, opens Messages"

### 10. Super admin pop-up (F1)
- **Why by hand:** a real device.
- **Do:** Super admin → Notifications → Push notifications → turn on → Send a test.
- **You should see:** a "Drive247 Admin" test pop-up.
- [x] Checked · Hamza · 18 Dec 2026 · computer only
- **They said:** "Yes, it showed"

### 11. Blocked, then allowed again (A5)
- **Why by hand:** the browser's own setting.
- **Do:** Block notifications for the portal in Chrome and reload. Then allow them, reload and turn the switch on.
- **You should see:** "Notifications are blocked for this site" with steps; then a test pop-up works again.
- **Claude saw:** the blocked message only.
- [ ] Checked

### 12. The portal installed on a computer (B1)
- **Why by hand:** a real device.
- **Do:** Settings → Install app. Open it and send a test pop-up.
- **You should see:** its own window named Northwind Ops; the pop-up carries that name.
- [ ] Checked

### 13. The portal on an Android phone (B2)
- **Why by hand:** a real device.
- **Do:** Install it from Chrome, open it from the home screen, turn on push, send a test.
- **You should see:** it opens full screen and the test arrives.
- [ ] Checked

### 14. Safari on an iPhone asks to install first (B3)
- **Why by hand:** a real device.
- **Do:** Open the push page in Safari, not in the installed app.
- **You should see:** "Do step 1 first. Then open the app from your Home Screen and turn this on there."
- [ ] Checked

### 15. A locked phone, and two devices at once (B5, B6)
- **Why by hand:** a real device.
- **Do:** Lock the iPhone with the app closed, keep push on for the computer, and make a booking as a renter.
- **You should see:** each pop-up once on each device. Tapping it on the iPhone opens the rental.
- **Claude saw:** each pop-up was sent once to each device. Hamza said "I got two notifications of the booking", which fits the two sent (refund and cancelled), but not on which device.
- [ ] Checked

### The rental, start to finish

### 16. Book, sign, collect, return (A3, C1, D2, D3, D4, D6, D9)
- **Why by hand:** a flow through several screens.
- **Do:** Book and pay as a new renter. As staff send the agreement, hand over the keys and take them back. Watch the bell, the pop-ups and the inbox.
- **You should see:** staff get New Booking Pending, Payment received, Agreement signed, Rental started and Rental completed. The renter gets Booking Received, Ready to Sign, Your Rental Has Begun and Thank You.
- **Claude saw:** all of them on R-89dcb2 ($69.50).
- [ ] Checked

### 17. Cancel and refund (D7)
- **Why by hand:** a flow through several screens.
- **Do:** Cancel a paid test rental with a full refund.
- **You should see:** staff get Refund processed and Booking cancelled; the renter gets Booking Cancelled by email and bell.
- **Claude saw:** as described on R-5178fd, $69.50 refunded in test mode. The renter got no separate "Refund Processed" email, which the guide expects.
- [ ] Checked

### 18. A view-only person cannot change push (A7)
- **Why by hand:** a screen.
- **Do:** Sign in as a Viewer and open the push page.
- **You should see:** the switch and the test button cannot be used.
- **Claude saw:** both locked. The page also said push was on, because the person who signed out before still had it on that computer (question 1 below).
- [ ] Checked

### 19. The booking site installed as an app (D10)
- **Why by hand:** a real device.
- **Do:** As the renter, install the booking site and open it.
- **You should see:** its own window named Northwind.
- [ ] Checked

### 20. The emails on a phone, light and dark (E1)
- **Why by hand:** emails as received.
- **Do:** Open the test emails on a phone in light mode, then in dark mode.
- **You should see:** every word and the logo can be read.
- **Claude saw:** all six template tests arrived in Gmail on a computer. On the booking email the black "Drive" in the company logo is hard to read on the dark header.
- [ ] Checked

## Part 2 · Staging look

### 21. The renter's bell
- **Do:** Sign in as a renter on the staging booking site and open the bell.
- **You should see:** the number matches the list.
- [ ] Checked

### 22. The cancel request
- **Do:** Open a pending rental whose renter asked to cancel.
- **You should see:** "The customer asked to cancel" with the reason.
- [ ] Checked

## Part 3 · Production check

### 23. One signature, one notice
- **Do:** On northwind, send an agreement to a team address, sign it, and open the renter's bell.
- **You should see:** one "Rental Agreement Signed".
- [ ] Checked

## Did not work, as the guide said (not fixed here)

- Team alert emails do not arrive on staging (E4).
- Super admin gets no pop-up when a company does something (F3); staging is missing a setting.

## Not finished

- **Extending a rental (D5)** could not be tested: the new rental page cannot finish an extension yet.

## Questions for Ghulam

1. **Pop-ups after signing out (G1).** A staff member who signs out still gets pop-ups on that computer, with names and messages. Should signing out stop them?
2. **Deactivated staff (G2).** They still get pop-ups with names and amounts. Should deactivating stop them?
3. **Managers without Payments (G3).** They get payment amounts in pop-ups and in the bell. Should they?
