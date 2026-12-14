# QA report · feat-028 · Messages: in-app, SMS, email and calls

**Checked by:** Hamza · **Status:** 0 of 15 ticked · **Evals:** 25/25 proved (`evals/RESULTS.md`)

Every problem with its before and after pictures: open `report/index.html`.
"Seen" is what happened when Claude ran the item. **A box is ticked only when Hamza confirms it in his own words.**

| Part | Where | Ticked |
|---|---|---|
| 1. Full check | https://northwind.portal.ray2.drive-247.com/messages | 0 of 12 |
| 2. Staging look | https://northwind.portal.staging.drive-247.com/messages | 0 of 2 |
| 3. Production check | northwind, live | 0 of 1 |

**Northwind's number:** +1 512 543 9684. **There is no money math in this feature.**

## Part 1 · Full check

### 1. A customer's text appears by itself
- **Why by hand:** PRD story 1, a real phone.
- **Do:** open Messages. From your phone app, text Northwind.
- **You should see:** the text under Hamza App Test within seconds, green, with no refresh.
- **Seen:** 15 Dec 12:33 AM, a real text "Hello" from the phone app was saved in the chat. ![Green SMS](report/img/after-sms-bubble.jpg)
- [ ] Checked

### 2. An unknown number is linked, then texts again
- **Why by hand:** PRD story 2. This was the worst problem: the next texts were lost.
- **Do:** text Northwind from a phone that is on no customer. Press Link, choose a customer. Text again from the same phone.
- **You should see:** the number at the top of the list by itself. After linking, both texts in that customer's chat.
- **Seen:** 15 Dec, yes. Before: ![Bottom of the list](report/img/before-unknown-at-bottom.jpg) After: ![Top of the list](report/img/after-unknown-2.jpg) ![Both texts](report/img/after-linked-and-pictures.jpg)
- [ ] Checked

### 3. A picture texted in
- **Why by hand:** PRD story 4; the eval imitates Telnyx.
- **Do:** text a photo to Northwind.
- **You should see:** the picture's name in the chat; pressing it opens the photo.
- **Seen:** 15 Dec, imitated: the file was kept, and a broken one said "Some files could not be loaded." Opening it by pressing was not tried.
- [ ] Checked

### 4. Staff send a text and it arrives
- **Why by hand:** PRD story 5. No eval sends a real text.
- **Do:** open Hamza App Test, choose SMS, send "test".
- **You should see:** it arrives on the phone app from +1 512 543 9684.
- **Seen:** 15 Dec 12:34 AM, a real text from the portal shows delivered by Telnyx, after the server update.
- [ ] Checked

### 5. A text that cannot be sent says why
- **Why by hand:** spec 04.2, a screen.
- **Do:** give a test customer the phone +1 555 555 0161 and send them an SMS.
- **You should see:** "The text could not be sent." and the reason. No mention of Twilio. Your words still in the box.
- **Seen:** before the fix: ![Blames Twilio](report/img/before-failure-notice.jpg) After, on ray2, 15 Dec: "The text could not be sent. Invalid destination number", words kept. ![Real reason](report/img/after-failure-notice.jpg)
- [ ] Checked

### 6. The email as received
- **Why by hand:** PRD story 6. An eval never sends a real email.
- **Do:** open the inbox of hamza.shafique12123@gmail.com and find "QA check: email from Messages", sent 15 Dec 12:18 AM.
- **You should see:** it is from Northwind's company name. The text reads `Price is < $50 & > $20 a day. <b>This should not be bold.</b>`, with nothing in bold.
- **Seen:** sent, and shown right in the chat. The inbox was not opened. ![Email in the chat](report/img/after-email.jpg)
- [ ] Checked

### 7. In-app, both ways
- **Why by hand:** PRD story 7, two screens at once.
- **Do:** send an In-App message to a customer who has a website login. Sign in as them, open Messages, answer.
- **You should see:** each message on the other side.
- **Seen:** staff to customer sent on ray2, 15 Dec. Customer to staff is proved by eval 03.5, not seen on the website.
- [ ] Checked

### 8. View-only staff
- **Why by hand:** spec 04.5, a screen.
- **Do:** sign in to ray2 as a viewer and open Messages.
- **You should see:** every chat readable, and "View only. Your role can read these messages but not send them." in place of the box.
- **Seen:** every role is proved by evals 03.1 and 03.2. The screen itself was not opened as a viewer.
- [ ] Checked

### 9. A customer calls
- **Why by hand:** PRD story 9, real sound.
- **Do:** with the portal open, call Northwind. Accept. Talk both ways.
- **You should see:** the customer's name, sound both ways, then "Incoming call" with the length.
- **Seen:** 14 Dec, 18 seconds, connected. Sound not confirmed.
- [ ] Checked

### 10. Staff call a customer
- **Why by hand:** PRD story 10.
- **Do:** open Hamza App Test → Call → Start call. Let it ring, then accept on the phone.
- **You should see:** "Ringing" until the phone answers, then connected. Then "Outgoing call" in the chat.
- **Seen:** 14 Dec, yes; Hamza: "Yes, it works". ![Ringing](report/img/after-ringing.jpg) Labels before: ![Wrong](report/img/before-call-labels.jpg) after: ![Right](report/img/after-call-labels.jpg)
- [ ] Checked

### 11. The reply box after a call
- **Why by hand:** spec 04.1, a screen.
- **Do:** right after item 9, reload Messages and open the same chat.
- **You should see:** SMS already selected under the message box.
- **Seen:** before the fix, nothing was selected: ![No channel](report/img/before-no-channel.jpg) After, on ray2, 15 Dec, with an imitated call: SMS selected. ![SMS selected](report/img/after-reply-box.jpg)
- [ ] Checked

### 12. Call forwarding
- **Why by hand:** PRD story 12, a second phone.
- **Do:** switch forwarding on to your phone app. Call Northwind from your SIM with the portal open.
- **You should see:** the portal and the app both ring; accepting on one stops the other.
- **Seen:** 14 Dec 7:59 PM: a Pakistani SIM called, the app rang and connected for 5 seconds. No portal was signed in, so both ringing together was not seen. Forwarding is off again.
- [ ] Checked

## Part 2 · Staging look

### 13. Messages loads, with a text in green
- **Do:** open Messages on staging.
- **You should see:** Unknown numbers on top, green SMS, calls labelled right.
- [ ] Checked

### 14. A call out rings the customer
- **Do:** Start call to your own phone.
- **You should see:** your phone rings. ("Not allowed to place calls" means the tab has the old screen: reload it.)
- [ ] Checked

## Part 3 · Production check

### 15. One text each way and one call, northwind, live
- **Do:** text the live number from your phone, answer it, then call.
- **You should see:** all three in one chat. Needs Telnyx connected on live northwind (feat-023).
- [ ] Checked

## What the evals are weak on
- Telnyx is imitated. No eval sends a real text, email or call (items 1–6, 9, 10).
- 04.3–04.6 read the code, not the screen (items 1, 2, 8, 10).
- `npm run eval -- feat-023` gives 34/35. 04.6 fails because it compares with a branch point from before the Telnyx merge; it failed the same way before this work.

## For the relay
- **Migration:** `20261212170000_chat_send_rights.sql` (on staging since 14 Dec).
- **Functions, one at a time:** `telnyx-messaging-webhook`, `send-sms-message`, `send-conversation-message-v2`, `send-email-message`, `manage-telnyx-voice`, `telnyx-voice` (all on staging).
- **Functions and screens must go out together:** the old screens cannot place calls with the new `telnyx-voice`.

## Not built, for Ghulam to decide
- A customer answering an email into Messages.
- Staff reading an unknown number's texts before linking it.
- A US mobile will need 10DLC registration before texts are reliable (Haris).
