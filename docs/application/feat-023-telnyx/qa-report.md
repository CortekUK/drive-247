# QA report · feat-023 · Texts and calls through Telnyx

**Checked by:** Haris · **Status:** 3 of 15 checked; Ghulam approved the relay on 10 Dec before the rest · **Evals:** see `evals/RESULTS.md`

| Part | Where | Checked |
|---|---|---|
| 0. Telnyx test account | portal.telnyx.com | 1 of 1 |
| 1. Full check | https://northwind.portal.ray1.drive-247.com (staging database) | 2 of 13 |
| 3. Production check | northwind, live | 0 of 1 |

Before Part 1, on staging only, and after saying so in the group:

- Apply `supabase/migrations/20261210120000_telnyx_v2.sql`.
- Deploy `manage-telnyx-connection`, `manage-telnyx-voice`, `telnyx-messaging-webhook` and `telnyx-voice` one at a time.
- Deploy every SMS sender that should use Telnyx on v2. They pick up the changed `_shared/twilio-sms-client.ts` only when redeployed. `notify-lockbox-code` is pinned: diff it before touching it.
- Run `node docs/application/feat-023-telnyx/evals/05-staging.mjs`.

## Part 0 · The Telnyx test account (what each company does in Telnyx)

### 0. A Telnyx account ready for Drive247

- **Do:**
  1. Sign up at telnyx.com and finish verification (ID and a card or balance; a new account cannot send until it is verified).
  2. Keys & Credentials → API Keys → Create API Key. Copy it: this is the only thing Drive247 asks for.
  3. Optional, for signature checks: Keys & Credentials → Public Key. Copy it for the step that saves it.
  4. For US texting: Messaging → 10DLC. Register the brand and a campaign, then add the number to the campaign once Drive247 has bought or connected it. Until then US carriers block texts (error 40010). Toll-free numbers need toll-free verification instead (40329).
  5. Nothing else. Drive247 creates the messaging profile, the call app, the browser-phone connection and the outbound voice profile itself.
- **You should see:** The account active, with a balance, and an API key starting `KEY`.
- [x] Checked, 10 Dec: account Verified with a $15 balance; a new key made under API Keys (the list shows only the key's name, the key itself once).

## Part 1 · Full check (ray1, staging database)

### 1. Connect with a key, buy a number

- **Why by hand:** spec 02.2–02.4, Telnyx's real answers.
- **Do:** On northwind (v2), open Integrations → Telnyx Messages → Connect. Paste the key, press Check my account, choose Get a new number, search area code 415, pick one, confirm.
- **You should see:** The account label, the number connected, texts on. In Telnyx: a messaging profile "Drive247 – Northwind…" holding the number, its webhook URL ending `telnyx-messaging-webhook?tid=…&t=…`.
- [x] Checked, 10 Dec: "Telnyx account (USD)", Get a new number, 512 (415 had none), +1 512 543 9684 connected. Profile "Drive247 – Northwind Rentals" with the webhook URL.

### 2. A wrong key is refused

- **Do:** Disconnect, then paste a made-up key that starts with `KEY`.
- **You should see:** "Telnyx did not accept that API key." Nothing stored.
- [ ] Checked

### 3. Send a test text, see the tick

- **Why by hand:** spec 01.2, 01.5. A real handset.
- **Do:** Telnyx Messages → Send a test to your own mobile.
- **You should see:** The text arrives from the business number. On a customer thread in Messages, a sent text moves to delivered.
- **Note:** a UK mobile gets the text from the company's name ("Northwind"), not the number: Telnyx refuses UK texts from a US number (40306). A UK customer can't reply to a name. Other countries are refused with "Texts can go to US, Canada and UK mobile numbers only".
- [x] Checked, 10 Dec: "This is a test text from your Drive247 portal. Your Telnyx connection is working!" arrived on a UK iPhone from "Northwind" (Telnyx: delivered, EE). A UAE number got the country message.

### 4. A reply lands in the thread

- **Why by hand:** spec 01.4.
- **Do:** Reply from your mobile. Once from a number saved on a customer, once from a number that is not.
- **You should see:** The first in that customer's thread (channel SMS). The second in the unknown-numbers inbox.
- [ ] Checked

### 5. Booking texts use Telnyx

- **Why by hand:** spec 01.1: every sender, not just the test button.
- **Do:** Approve a booking for a test customer whose phone is your mobile.
- **You should see:** The "booking approved" text from the Telnyx number. In `sms_message_log`, rows with `provider = 'telnyx'`.
- [ ] Checked

### 6. Turn calling on, ring this browser

- **Why by hand:** spec 03.1, 03.2, 03.10: the Telnyx browser phone.
- **Do:** Telnyx Calling → Turn on calling. Allow the microphone. Account details → Test.
- **You should see:** Four checks pass, then this browser rings with the incoming-call card and the test words play when you answer. In Telnyx: a TeXML app, a credential connection and an outbound voice profile named "Drive247 – Northwind…", and the number's connection set to the TeXML app.
- [ ] Checked

### 7. A customer calls in

- **Why by hand:** spec 03.3.
- **Do:** Call the business number from your mobile with the portal open.
- **You should see:** The browser rings and shows your number (or the customer's name). Answer, talk, hang up. A "Inbound voice call - …" line in the thread and a `call_logs` row with `provider = 'telnyx'` and the duration.
- [ ] Checked

### 8. Forwarding with "show business line"

- **Why by hand:** spec 03.4, the whisper. Needs a second phone.
- **Do:** Turn forwarding on to a second phone, mode "business line". Call the business number from the first.
- **You should see:** The second phone shows the business number. On answering it hears "Business call from …" and then the caller. The browser card shows the real caller, not the business number.
- [ ] Checked

### 9. Voicemail

- **Why by hand:** spec 03.5–03.6.
- **Do:** Voicemail on. Call in, let it ring 30 seconds, leave a message.
- **You should see:** The greeting and beep. Then a voicemail in the thread (or the unknown inbox) that plays from Drive247's storage, not a Telnyx link.
- [ ] Checked

### 10. Call a customer from the browser

- **Why by hand:** spec 03.7. **This is the step most likely to need a change**: it proves the browser can dial the company's SIP address.
- **Do:** In a customer's thread press Start call. The customer phone is your mobile.
- **You should see:** Your mobile rings showing the business number. An outbound `call_logs` row.
- **If the call fails at once:** set the edge secret `TELNYX_OUTBOUND_ROUTE=direct` on staging and repeat. The call then goes straight out; note it here so the spec can be updated.
- [ ] Checked

### 11. Recording and summary

- **Why by hand:** spec 03.9.
- **Do:** Recording on. Make a 30-second call (in or out) and say a few rental details.
- **You should see:** "This call may be recorded…" at the start. A minute later the call shows a recording that plays from Drive247's storage, a transcript and a summary.
- [ ] Checked

### 12. A v1 account on Twilio keeps working, then moves

- **Why by hand:** spec 04.6, 02.10, 02.11.
- **Do:** On a v1 test account with Twilio connected, open Settings → Messaging. Send a test text. Then press Connect Telnyx on the "Move to Telnyx" card, paste the key and pick the Telnyx number.
- **You should see:** Before: the Twilio screens with the Move to Telnyx card on top, and the test text arrives from the Twilio number. After: the page shows Telnyx Messages and Telnyx Calling, a booking text arrives from the Telnyx number, and calling is off until turned on in Telnyx Calling. The Twilio account itself is unchanged.
- [ ] Checked

### 12b. A v1 account with nothing connected only gets Telnyx

- **Why by hand:** spec 02.11, 04.6.
- **Do:** On a v1 test account with no texting set up, open Settings → Messaging.
- **You should see:** The Telnyx Messages and Telnyx Calling screens. No way to connect Twilio.
- [ ] Checked

## Part 3 · Production check

### 13. One real text and one real call on northwind

- **Do:** After the relay: connect northwind's own Telnyx account, send a test text, and ring this browser.
- **You should see:** As in Part 1, steps 3 and 6.
- [ ] Checked
