# QA report · feat-035 · Growth: Leads (Parts 1–4)

**Checked by:** Haris · **Status:** 0 of 27 checked · **Evals:** 76/76 proved (`evals/RESULTS.md`)

| Part | Where | Checked |
|---|---|---|
| 1. Full check (board + Sources + messages + booking) | `https://northwind.portal.ray1.drive-247.com` → Growth | 0 of 24 |
| 2. Staging look | `https://northwind.portal.staging.drive-247.com` → Growth | 0 of 2 |
| 3. Production check | northwind, live | 0 of 1 |

> **Before you start.** Growth is on for the **northwind** tenant only, and only on the v2 portal.
> Sign in with the northwind staging head-admin. The password in `.staging-credentials.local` was
> stale at the time of writing (the portal login returns "Invalid login credentials") — refresh it,
> or use your own northwind head-admin, before Part 1. The super-admin login is fine.
>
> The evals stand a **visitor** in for a look-only user, because the eval kit has no viewer / ops /
> manager login. The real per-role gate (item 13) can only be seen by a person signing in as each
> role — do not skip it.

## Part 1 · Full check

### 1. One lead, start to finish (the whole feature)
- **Why by hand:** every PRD story, walked once as the owner would.
- **Do:**
  1. Open Growth → the board shows five columns: New, Contacted, Interested, Booked, Lost.
  2. **Add lead** → screen 1: name "Walkthrough Wendy", a phone, how they came (Phone call); screen 2: a note and tick "They agreed to get texts" → save.
  3. The card appears at the top of **New**. Open it: Details shows what you typed; Activity shows "Arrived" and your note.
  4. Drag the card to **Interested**; open it again — Activity shows the move.
  5. From the card, press **Mark lost** → pick "Went elsewhere" → the card lands in **Lost** and the numbers row's Lost rises by one.
  6. Add the same person again (same phone) → **no second card**; the first card gets an **Asked again** mark and returns to **New**.
- **You should see:** one card throughout, never two for Wendy; each step reflected in Activity and the numbers.
- **How to be sure:** the New-leads count equals the number of distinct people you added, not the number of times you added them.
- [ ] Checked

### 2. The Growth switch and its home (spec 01.2, 01.3)
- **Why by hand:** a switch and a keyboard shortcut — interaction, not data.
- **Do:** as the northwind head admin, find the Portal | Website | **Growth** switch in the sidebar; click Growth (and try `⌥3`).
- **You should see:** it lands on **/growth/leads**, the rail shows a single "Leads" item, and the Board | Sources tabs are at the top.
- **How to be sure:** `⌥1` / `⌥2` / `⌥3` move between Portal, Website and Growth.
- [ ] Checked

### 3. Who does not see Growth (spec 01.6, 01.7, 01.8, 01.12)
- **Why by hand:** route not-found is Next middleware, not reachable from an eval.
- **Do:** sign in to a **v1** tenant (e.g. Luxurious) and to a **different v2** tenant; look for the Growth switch; then type `…/growth/leads` into the address bar.
- **You should see:** no Growth switch for either, and the URL returns **not found** — never a blank Growth board or another tenant's leads.
- **How to be sure:** only northwind shows Growth; every other tenant 404s the route.
- [ ] Checked

### 4. Impersonation (spec 01.14)
- **Why by hand:** a super admin viewing a tenant — a cross-screen flow.
- **Do:** as super admin, open northwind as that tenant and go to Growth.
- **You should see:** the board loads as the tenant would see it; writes behave as that tenant.
- [ ] Checked

### 5. Dragging stages; the order sticks (spec 02.4, 02.7, 02.15)
- **Why by hand:** drag-and-drop and persistence across a reload.
- **Do:** drag **Interested** to sit before **Contacted** (both are between New and Booked). Try to drag **New**, **Booked**, **Lost** — they should not move. Reload the page.
- **You should see:** the two custom columns in their new order after reload; the three job columns fixed at first / second-from-last / last.
- **How to be sure:** the order survives a hard refresh.
- [ ] Checked

### 6. What a card shows (spec 03.4, 03.5)
- **Why by hand:** the look of the card.
- **Do:** look at cards in different states — a fresh one, a test lead, one that asked again, one untouched for over two days.
- **You should see:** the name (or phone, or email if no name); a small **Meta / Google / By hand** mark; a line with how long ago; and, when they apply, **Test**, **Asked again**, and an amber **Quiet for 2 days**.
- [ ] Checked

### 7. Dragging a card; drop on Lost; optimistic + revert (spec 03.7, 03.8, 03.11)
- **Why by hand:** drag, the lost dialog, and the revert-on-failure can only be seen.
- **Do:** drag a card to another stage (it should move the instant you drop). Drag a card onto **Lost** — the "Why was this lead lost?" dialog opens; **Cancel** and the card returns to where it was. To see the revert: drop a card, then (dev tools offline, or with a blocked network) confirm it snaps back with a toast.
- **You should see:** instant moves; the lost dialog on every drop to Lost; a cancelled drop saves nothing; a failed save returns the card and shows a toast.
- [ ] Checked

### 8. The Move-to menu and a hand-made Booked (spec 03.9, 03.12)
- **Why by hand:** the keyboard/phone path and a manual booking.
- **Do:** open a card → use the **Move to** menu in the header to move it; then move another card to **Booked** by hand.
- **You should see:** the menu moves the card the same as a drag; a card moved to Booked records the move and links no rental.
- [ ] Checked

### 9. Live updates, two windows (spec 03.13, 03.14, 06.17)
- **Why by hand:** realtime is not reachable from an eval.
- **Do:** open the board in two browser windows signed in to northwind. In one, add a lead and move a card.
- **You should see:** within a few seconds, the new card and the move appear in the **other** window with no refresh, and the numbers row updates in both.
- [ ] Checked

### 10. A long column scrolls inside itself (spec 03.17)
- **Why by hand:** layout and lazy loading.
- **Do:** pile up many cards in one column (dozens is enough to see it) and scroll.
- **You should see:** the column scrolls within its own area; the page itself does not scroll; it stays quick.
- [ ] Checked

### 11. The lead dialog (spec 04.1, 04.2, 04.3, 04.4, 04.5, 04.11)
- **Why by hand:** layout, the sliding pill, and `tel:` / `mailto:` opening the right apps.
- **Do:** open a card. Switch Details / Activity / Notes with the pill. Press **Call** and **Email**. Open a card that has no phone, and one with no email. Open a card with a long Activity list.
- **You should see:** three views on the pill; a header with name, source mark, a **Move to** menu, and **Call / Email / Create booking / Mark lost**; **Create booking** is the one coloured button, the rest quiet; Call opens the phone dialler, Email the mail app; Call is absent with no phone, Email absent with no email; the dialog itself does not scroll — a long Activity scrolls inside its own area.
- [ ] Checked

### 12. Add-lead dialog and the test lead (spec 05.1, 05.7, 05.8)
- **Why by hand:** the two-screen dialog, and that a test lead actually reaches you.
- **Do:** open **Add lead** and move through both screens. From the empty board (or a Sources card in Part 2) use **Send a test lead**.
- **You should see:** screen 1 (name, phone, email, how they came) then screen 2 (note + texts tick); the test lead carries **your own** name, email and phone and is marked **Test**.
- [ ] Checked

### 13. The role gate — viewer, ops, manager (spec 01.10, 01.11, 01.13; 02.16; 03.16; 04.12; 06.6 — eval gap)
- **Why by hand:** the evals used a visitor to stand in for look-only; the real per-role gate has no eval login.
- **Do:** sign in as a northwind **viewer**, then an **ops** user, then a **manager** without the Growth editor grant, then a manager **with** it. On each, try to add a lead, drag a card, edit a field, add a note, mark lost, add/rename/remove a stage.
- **You should see:** viewer and a manager without the grant can **open and read** everything but every write is blocked (buttons disabled / no effect); ops, head admin, admin and a manager with the grant can do all of it.
- **How to be sure:** a look-only user who forces a write (e.g. via the Move-to menu) changes nothing on reload.
- [ ] Checked

### 14. The numbers row and the lost dialog (spec 06.1, 06.3, 06.12, 06.14)
- **Why by hand:** the row's look and the hover splits.
- **Do:** read the row above the board; hover **New leads**, **Booked**, **Booked rate**, **Lost**. Mark a lead lost from the header action and by dragging to Lost; cancel once.
- **You should see:** New leads / Booked / Booked rate / Lost as plain words and numbers (no charts); hovering the first three splits by Meta / Google / By hand, hovering Lost splits by reason; **Booked rate shows "–", never 0%, when there are no new leads**; the lost dialog opens both ways; cancelling saves nothing.
- [ ] Checked

### 15. Money/worked rows, by hand (spec 05.12 and 06.13)
- **Why by hand:** redo the maths on a calculator and compare three numbers.
- **Do (booked rate, spec 06.13):** on a clean board add leads to make each row, read the **Booked rate** in the numbers row, and compare with your calculator:

  | New leads | Booked | Lost | Your rate | Row shows |
  |---|---|---|---|---|
  | 20 | 5 | 3 | 5 ÷ 20 = **25%** | ___ |
  | 3 | 1 | 0 | 1 ÷ 3 = **33%** | ___ |
  | 8 | 1 | 0 | 1 ÷ 8 = 0.125 → **13%** | ___ |
  | 6 | 5 | 0 | 5 ÷ 6 = **83%** | ___ |
  | 0 | 0 | 0 | no new leads → **–** | ___ |

- **Do (normalisation, spec 05.12):** add one lead with phone `(214) 555-0101`, then add another with `+1 214-555-0101`. Add one lead with `Jane@Example.com`, then another with `JANE@EXAMPLE.COM`.
- **You should see:** each pair becomes **one card** with an **Asked again** mark — the phone matches on digits + country code, the email on lower-case.
- [ ] Checked

### 16. On a phone and on a laptop
- **Why by hand:** each changed screen on both sizes.
- **Do:** open the board, a card dialog, the Add-lead dialog and the Sources tab on a phone and on a laptop.
- **You should see:** the columns scroll sideways on a phone; the dialog fits; nothing is cut off or overlapping.
- [ ] Checked

### 17. Read every new sentence
- **Why by hand:** the wording the product says.
- **Do:** read, out loud: the empty-board line ("No leads yet. Connect a source…"), the Sources tab copy, the lost reasons, the numbers labels, the "Ten stages is the most a board can have" line.
- **You should see:** plain, correct English; no developer words; nothing that reads as a half-finished sentence.
- [ ] Checked

## Part 1b · Parts 2–4 (Sources, Automatic messages, Finishing)

> The backend of Parts 2–4 is proved by `evals/07-automations-backend.mjs` (14/14): intake
> dedup, the follow-up engine (queue, order, stop-on-move, consent gate, reply/opt-out, the
> scheduler claim) and the booking link + demo report-back. These items are what an eval cannot
> reach: the connect flows, the composer, and anything that needs a live third party.

### 18. Connect Facebook/Instagram (spec 07.7)
- **Why by hand:** a live Facebook Login + Page subscription; no eval can drive it.
- **Do:** Sources → Continue with Facebook, sign in, choose a Page.
- **You should see:** the card turns Connected and names the Page. (Needs the Drive247 Leads app's webhook subscription pointed at `growth-webhook-meta` — **Ghulam**.)
- [ ] Checked

### 19. Connect Google Ads + a test enquiry (spec 07.8–07.9)
- **Do:** Sources → Connect Google Ads; copy the URL and key into a Google lead form's Webhook integration; press Google's "Send test data".
- **You should see:** the card says Waiting, then turns Connected; a test card appears on the board within seconds.
- [ ] Checked

### 20. A live lead arrives (spec 07.9, PRD "how we know")
- **Why by hand:** a real enquiry from a live Meta or Google ad form.
- **Do:** submit a real test enquiry from each connected source.
- **You should see:** the card appears in New within seconds, with the right name and answers; the new-lead alert email arrives (Call + Open-card buttons work).
- [ ] Checked

### 21. The composer (spec 10.12)
- **Do:** open a column's mail icon, turn follow-ups on, add a step, type a body with Insert field ({{first_name}}), set a wait and channel.
- **You should see:** the preview fills in as you type; an SMS step shows a character/segment count; Save works; the mail icon turns indigo when on.
- [ ] Checked

### 22. A follow-up email arrives and stops on reply (spec 10, PRD 12–15)
- **Why by hand:** real delivery; an eval never sends.
- **Do:** make a lead with your own email in a column that has an email step with a short wait; wait for it; then reply to it.
- **You should see:** the email arrives branded, with a working Unsubscribe link; the card's Activity shows "message sent"; replying stops any further steps and shows "replied" on the card. (The scheduler `growth-messages-run` must be deployed and on a one-minute schedule — see relay notes.)
- [ ] Checked

### 23. A follow-up text (spec 10.10) — needs Telnyx
- **Why by hand:** needs the company's own Telnyx connection (feat-023) and a real phone.
- **Do:** with Telnyx connected and a lead who agreed to texts, run an SMS step; reply STOP.
- **You should see:** the text arrives from the company number, only between 09:00–20:00 local; STOP opts the person out of texts (emails still allowed). Without Telnyx the step is skipped, not failed.
- [ ] Checked

### 24. Turn a lead into a booking (spec 13.1, 13.3)
- **Do:** open a lead card, press Create booking, finish a rental on the New Rental screen.
- **You should see:** on save, the card moves to Booked by itself and links to the rental; the Activity shows "booked". **Known gap:** the name/phone/email are passed as URL params but the New Rental screen does not yet prefill them — confirm whether that matters.
- [ ] Checked

### 25. Demo report-back (spec 13.2)
- **Do:** turn a source's Demo switch on, then book a lead from that source.
- **You should see:** nothing is sent to Meta/Google (demo only); the booked lead is recorded in `growth_report_back`. With Demo off, nothing is recorded.
- [ ] Checked

### 26. A reply into the company's own inbox/phone (PRD 14) — flagged, Hamza
- **Why by hand / flagged:** forwarding a reply into the company's existing inbox or phone is wired with **Hamza's** messaging functions; this feature records the reply and stops the sequence, but the forward is not built here.
- **Do:** confirm with Hamza how a growth reply should land in the shared inbox before this is called done.
- [ ] Checked

## Part 2 · Staging look (during the relay)

### S1. Growth loads on staging
- **Do:** on `https://northwind.portal.staging.drive-247.com`, open Growth.
- **You should see:** the board with the five seeded columns; the Board | Sources tabs.
- [ ] Checked

### S2. The main path works on staging
- **Do:** add one by-hand lead; drag it to Interested.
- **You should see:** the card appears and moves; the numbers row reacts.
- [ ] Checked

## Part 3 · Production check (straight after the relay)

### P1. Growth on live northwind
- **Why by hand:** Part 1 has no money, so this is one real path and a read of the record.
- **Do:** on the live **northwind** portal, open Growth, add a by-hand lead ("QA Check <today>"), move it to Interested, then mark it lost (Other → "qa test"). Read the card's Activity. Remove the test lead afterwards (or leave it marked so it is clearly a test).
- **You should see:** the lead flows through the board; Activity records arrived → moved → lost; the numbers row counts it (and excludes any Test lead). No real customer is emailed or texted (Part 1 sends nothing).
- [ ] Checked
