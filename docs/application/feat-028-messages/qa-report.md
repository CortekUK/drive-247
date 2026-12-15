# QA report · feat-028 · Messages: in-app, SMS, email and calls

**Checked by:** Hamza · **Status:** 0 of 20 ticked · **Evals:** 32/32 proved (`evals/RESULTS.md`)

Every problem with its before and after pictures: open `report/index.html`.
"Seen" is what happened when Claude ran the item. **A box is ticked only when Hamza confirms it in his own words.**

| Part | Where | Ticked |
|---|---|---|
| 1. Full check | https://northwind.portal.ray2.drive-247.com/messages | 0 of 17 |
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

### 16. A customer answers an email (once replies are set up)

- **Why by hand:** spec 05.1, a real inbox. Needs Ghulam's Resend receiving domain and secrets first.
- **Do:** 1. On ray2 Messages, send an email to a test customer with address hamza.shafique12123+<n>@gmail.com. 2. In Gmail, press Reply, write "Yes, 10am works" and send.
- **You should see:** the email's footer says "You can reply to this email." Within a minute the chat shows an Email card "From <customer>", subject "Re: …", text "Yes, 10am works", without the old email under it.
- **How to be sure:** reply a second time from a different address: the card says "From <that address>".
- [ ] Checked

### 17. Reading an unknown number

- **Why by hand:** spec 05.6, a screen.
- **Do:** 1. Text the Northwind number from a phone not saved as a customer. 2. On ray2 Messages, click that number's row under Unknown numbers (not the Link button).
- **You should see:** a window with the texts, newest last, any voicemail with a player, and "Link to a customer".
- **How to be sure:** log in as a viewer: the window opens but there is no Link button.
- [ ] Checked

### 18. A recorded call and a voicemail

- **Why by hand:** spec 05.7 and 05.8, real audio.
- **Do:** 1. Turn on call recording for northwind on staging. 2. Call the Northwind number from your phone, talk for 20 seconds. 3. Call again and leave a voicemail.
- **You should see:** the call has a player, a summary and "Show transcript" with what was said. The voicemail says "Voicemail" (not "Outgoing call") and plays.
- **How to be sure:** play both; the words match the transcript.
- [ ] Checked

### 19. The renter's unread badge

- **Why by hand:** spec 05.11, the booking site.
- **Do:** 1. Log in as a renter on northwind.ray2.drive-247.com. 2. From the portal, send that customer an SMS, then an in-app message.
- **You should see:** the renter's chat badge goes up by 1 (the in-app one), and the SMS never appears in the chat.
- **How to be sure:** open the chat: the badge clears.
- [ ] Checked

### 20. A bulk send where some fail

- **Why by hand:** spec 05.12, a notice on screen.
- **Do:** write a message, choose SMS, press Bulk, tick a customer with a phone and one without, Send.
- **You should see:** "Partly sent · 1 sent, 1 could not be sent. Not sent to: <name> (Customer has no phone number on file)."
- **How to be sure:** try ticking another row while it sends: nothing changes.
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

## Checked by Claude on ray2, 15 Dec 2026 (not ticks: items are ticked from Hamza's own words)

- **Bulk SMS** to two test customers: "Not sent · 0 sent, 2 could not be sent. Not sent to: QA Bulk NoPhone (… no phone number on file); QA Message Check (… Invalid destination number)". A tick tried during the send did nothing (item 20).
- **Bulk in-app** to the same two: "Message sent · Sent to 2 customers", both chats show it.
- **Real recorded call** (Hamza, 46 s): recording saved privately, plays in the chat through a signed link (item 18). Transcript failed: staging's OpenAI key is rejected (401 "Incorrect API key provided"). Fixed the chat to say "No transcript: it could not be made for this call." instead of the raw "[Transcription failed]". Recording switched back off afterwards.
- **Renter badge** (Northwind booking site, test renter Quinn): 2 unread staff texts gave no chat badge; one unread in-app message gave 1, but only after a page reload (item 19). The legacy booking site, where the fix applies, was not checked on screen.
- **Reply suggestions:** the AI call fails on staging (bad OpenAI key); the box shows the built-in backup replies, with no sign that they are not AI.
- **Unknown numbers, call card, voicemail label, email reply card:** shown correctly with seeded data (items 16–18).
- **Email replies** stay off: no Resend receiving domain, webhook or reply secrets on staging or production (checked). Ghulam is sending the Resend setup.
- All test customers, messages, notifications, the temporary renter login and test recordings were removed.

## What the evals are weak on
- Telnyx is imitated. No eval sends a real text, email or call (items 1–6, 9, 10).
- 04.3–04.6 read the code, not the screen (items 1, 2, 8, 10).
- Email replies were proved by replaying them into the function on a laptop against staging (12/12), not through Resend (item 16).
- `npm run eval -- feat-023` gives 34/35. 04.6 fails because it compares with a branch point from before the Telnyx merge; it failed the same way before this work.

## For the relay
- **Migration:** `20261212170000_chat_send_rights.sql` (on staging since 14 Dec).
- **Functions, one at a time:** `telnyx-messaging-webhook`, `send-sms-message`, `send-conversation-message-v2`, `send-email-message`, `manage-telnyx-voice`, `telnyx-voice`, `messages-inbound-email` (new), `trax-reply-suggest`, `ai-suggest-next-action` (all on staging).
- **Settings for email replies (Ghulam):** a Resend receiving domain pointing at `messages-inbound-email`, and secrets `MESSAGES_REPLY_DOMAIN` and `RESEND_INBOUND_WEBHOOK_SECRET` on staging and production. Without them emails keep the "do not reply" footer.
- **Functions and screens must go out together:** the old screens cannot place calls with the new `telnyx-voice`.

## Not built, for Ghulam to decide
- Built after Ghulam's yes (15 Dec): email replies and reading unknown numbers (items 16, 17).
- A desktop alert when a new message arrives.
- Texts to customers who answered STOP are refused by Telnyx, not by us.
- A US mobile will need 10DLC registration before texts are reliable (Haris).
