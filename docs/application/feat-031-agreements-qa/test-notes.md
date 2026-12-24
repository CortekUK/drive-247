# Agreements QA · test notes

Tested by Hamza (with Claude) on 17 Dec 2026, on https://northwind.portal.staging.drive-247.com
(the staging site, because ray1 and ray2 don't have the latest rental code). Guide: Haris,
"How agreements work (for Hamza)", 17 Dec 2026.

## Results

| ID | Test | Result | Notes |
|---|---|---|---|
| T1 | First open | Pass | One row "Rental agreement", Active, Default |
| T2 | New template | Pass | "Hamza test 1" saved as Draft, no "Make default" |
| T3 | Close without saving | Pass | No row left behind |
| T4 | Make default | Pass | "Marked active", then "Default template changed" |
| T5 | Default protected | Pass | Delete greyed; Draft/Archived greyed, "Your default stays active". The hover tooltip did not show |
| T6 | Archive and delete | Pass | "Marked archived", "Show archived (1)", "Template deleted" |
| T7 | Draft never sent | Pass | Rental > Change lists only the Active templates |
| ED2 | Empty save | Pass | "The agreement is empty. Add some wording to save it." |
| ED3 | Signature twice | Pass | "Signature is in the agreement 2 times. Keep one…"; Save & Leave also refuses |
| ED4 | Unsaved changes | Pass | Cancel stays, Don't Save drops the change, Save & Leave saves |
| TX1–TX7 | Trax | **Blocked** | Every question gets "I could not reach my writing model just now. Try again in a moment." Retried 17 Dec evening, same |
| R1 | Send | Pass | R-1d8541: "Agreement sent", card "Awaiting signature", button now "Send an updated agreement"; email "Rental Agreement Ready to Sign - R-1d8541 | Northwind Rentals" arrived |
| R2 | PDF is right | Pass, with layout issues | Honda Civic NWD-2087, QA Demo Customer, Jan 6–7 2027, $58.00 (Daily), T&Cs and collection table once each. See issues 5–7 |
| R3 | Opened | **Fail** | Retested: new copy to R-d7e4bd (send 8, doc 6041a7a6), opened from the email and accepted the disclosure (no signing). 40 s later + Check: still "Awaiting signature", the Opened step never lights. Same result as the first try |
| R4 | Handover blocked | Pass | "The car can't go out yet. The agreement has been sent but not signed yet." Confirm collection greyed |
| R5 | Sign | Pass, but slow | Hamza signed from the email. 90 s later the rental still said "sent" in the database; it only became "Signed" when Check was pressed. Then: Signed copy has the signature, bell "Agreement signed", Confirm collection unlocked |
| R6 | Send an updated agreement | Pass | R-f8cf50: second send went straight out (no confirm step). Card kept "Awaiting signature" and gained an "Earlier version" link. Second email arrived in the same Gmail thread |
| R7 | Old link | Pass (forwards) | The first email's link now opens the NEW document (8f9521df); the first one (4b6917bd) is voided in BoldSign. So an old email can never be signed by mistake |
| R8 | Change template, then send | Pass | Picked "Hamza test 1" with Change: label "Chosen for this rental's next send, instead of your default" and a "Use the default" link. The sent PDF heading is "RENTAL AGREEMENT - HAMZA TEST" |
| R9 | No email | Pass | "Test Gone" (R-ffdbe5): Send greyed; hover says the customer needs an email address, add it on the profile |
| R10 | Roles (viewer) | Pass, with issues | Signed in as Hamza QA Viewer (+viewer23). Template Studio: "View only, ask an admin to change these", only Preview, no New/Edit/Delete/Make default. Rental agreement stage: "View only" banner, no Edit; "Send an updated agreement", "Change" and "Check" still look clickable; Send did nothing (no new document, no message). Agreements list first showed 8 masked placeholder rows (xxxx, 2025 dates) for ~10 s before the real list loaded. Manager (+mgr23, permissions: Rentals editor, Customers viewer, no Agreements tab): no Agreements link in the sidebar and /agreements redirects to the dashboard; on a rental the template Edit button is hidden, but Send an updated agreement and Change work: the manager sent a new copy to R-d7e4bd ("Updated agreement sent", send 9). So rental-agreement sending follows the Rentals permission, template editing follows Agreements |
| ED1 | Variables print | Pass, one issue | Example paragraph in "Hamza test 1". R-f8cf50: "QA Demo Customer (licence 1111, IL) ... 2022 Honda Civic, plate NWD-2087, from January 4, 2027 to January 5, 2027 (1 days)". R-d7e4bd (no licence on file): "(licence , )". See issue 13 |
| ED5 | Gig-driver block | Pass | Gig Driver Acknowledgement shows on R-d7e4bd (rental flagged gig for the test, put back after) and not on R-f8cf50 |
| ED6 | Staff own signature | Pass, with issue | As Hamza QA Admin: Add a signature opened Manage signatures (Draw / Upload, name, legal note); Hamza drew one, saved as Primary. Use here: "Signature added to the agreement"; Save template: "Template saved". Issue: it was dropped at the end of the Signatures section, under the customer Date signed box, not on the FOR THE COMPANY block (which has no Signature line to place it on) |
| ED7 | Preview / Edit | Pass | Preview fills sample data; Edit returns with the new paragraph intact |
| L1 | Filters | Pass, one note | Status Signed 2 / Pending 2 / Failed 0, Customer "Renter Two" 1 row, From Dec 18 alone 0 rows. From Dec 18 + To Dec 16 shows all four Dec 17 rows (dates quietly swapped, no message). No Failed row exists yet to check against |
| L2 | Resend = reminder | **Fail (against the doc)** | Resend on R-d7e4bd opens "Resend this agreement? A new copy goes to ... any earlier copy still waiting for a signature is cancelled ... built from your current default template". Not a reminder. Cancelled, nothing sent |
| L3 | Individual send | **Blocked** | Form says "You can prepare and preview this agreement, but it can't be sent yet. E-signing isn't set up on this server yet." |
| L4 | Individual validation | Pass | Recipient in CC: "...is already the recipient." (doc wording differs). 11th CC: "You can copy in at most 10 people." Bad email: "not-an-email is not a valid email address." |
| L5 | Individual sign | **Blocked** | Same as L3 |
| B1 | Locked step | Pass | Booked R-e37a5d (Honda Civic, Dec 18–21, $300.54, +r30, 4242 card typed by Hamza). Rental page: 1 ID verification with "Verify your ID", 2 Protection and 3 Agreement greyed with no button |
| B2 | Customer signs from the rental page | Pass, with issues | ID waived on R-e37a5d (staff waiver, at Hamza's request); own insurance sent with a placeholder PDF. "Read and sign" opened BoldSign in the same tab (~25 s). Signed as QA Demo Customer; landed on Agreements. Return URL is malformed: ?signed=true?documentId=... (two ?). Signing page has TWO customer signature boxes (Signature and Customer Signature) and an empty company signature block |
| B3 | Shows Signed within a minute | **Fail** | Booking site and portal both stayed Pending/Awaiting signature for 2+ minutes; only changed after staff pressed Check in the portal. Same cause as issue 9 (BoldSign signed message not arriving on staging) |
| B4 | Signed copy has the signature | Pass, with an important issue | Signed copy shows QA Demo Customer's signature; Download signed PDF works (Phone (375x812, built-in browser, signed in by Hamza): list shows cards with Signed status; the signed copy opens with both signatures visible; the big "Download signed PDF" button is missing on phone, only a small download icon at the top of the preview (it does download). Same raw {{...}} tags show on the phone |
| B5 | Staff sends, then customer signs; only one agreement | Pass | R-f8cf50 (staff-sent Hamza test 1) signed by QA Demo Customer from the booking site Agreements page. Portal list shows R-f8cf50 once, Signed (after Check; same delay as issue 9) |
| B6 | Sign from the email only | **Fail** (status) | Test Renter Two signed R-d7e4bd from the Gmail "Review and Sign" link. Signing itself worked; the page stays on BoldSign's free-account advert (no way back to Northwind). Status stayed "sent" 2+ min until Check |
| B7 | Decline | Pass, with issues | Sent an updated agreement to R-d7e4bd (it replaced an ALREADY SIGNED agreement with no confirm). Declined from the email link with a reason. Portal kept "Awaiting signature" until Check; then "Voided", side panel "Declined", button "Send the agreement" for a new copy. No new copy sent, to save sends |
| B8 | Other customer's rental refused | Pass | Signed in as QA Demo Customer, opening Test Renter Two's rental gave "Rental not found ... It may have been made with a different email address." Unauthenticated /api/esign not tested, per the doc |

## Issues found

0. **(blocker) Trax does not work on staging.** The trax-agreement-editor function's call to OpenAI fails every time (tried twice, 17 Dec). Staging has OPENAI_API_KEY set, so the key is likely wrong, expired or out of credit. The function never tries OPENAI_API_KEY_FALLBACK, which staging also has.

1. (minor) The editor's error messages show as small red text at the very top edge of the page, easy to miss.
2. (minor) Making another template the default changes the old default's "Last updated" date, though its wording did not change.
3. (minor) The rental's Agreement stage jumps down after it loads: a step bar (ID verification, Protection, Agreement) appears on top and moves the buttons, so a click lands on the wrong place.
4. (minor) T5: the tooltip "Your default template can't be deleted…" did not show on hover over the greyed Delete.

5. (layout) In the PDF, section headings are left at the bottom of a page with their content on the next page: "Vehicle Collection & Return" (page 1 to 2) and "3. Deposit" (page 3 to 4).
6. (question) The PDF shows "Rental Price $58.00 (Daily)" only. The customer paid $153.80 (with tax, service, delivery and collection fees); the total is not in the agreement.
7. (question) The Bonzah insurance addendum is in the PDF although this rental has no Bonzah cover, and the T&Cs promise a held deposit although this rental has none.
8. (question) BoldSign shows the sender as "Drive-247 Team (neema@cortek.uk)", a staff member's address, to every renter.
9. **(important) The signature did not arrive by itself.** After signing, the portal stayed "Awaiting signature" for over 90 seconds and only changed when Check was pressed. BoldSign's webhook to staging seems slow or not arriving. A rental could stay blocked at handover until someone presses Check.
10. (question) After signing from the email, BoldSign shows its own "create a free BoldSign account" advert to the renter.
11. (question) The agreement has two T&C sections: a generic "Terms & Conditions" and the company's "Operator Terms & Conditions". Northwind's still says "Sample text for testing. Replace it with your own terms before going live."
12. (minor) "Send an updated agreement" has no confirm step; one click voids the renter's current copy and emails a new one.
13. (ED1) A variable with no data prints as nothing, leaving "(licence , )". The doc says none should print as blanks.
14. **(important) The template picked with Change applies only to the next send.** After sending with "Hamza test 1", the rental went back to "Rental agreement". A later "Send an updated agreement" would quietly use a different template unless staff pick it again.
15. (minor) "(1 days)": no singular for {{rental_days}}. Editor sample data says Jan 15 to Feb 15 2025 is 30 days (it is 31). The rental page preview says "200 km total" while the PDF says "200 miles total".
16. (doc) The Bonzah addendum and deposit clause are added to every agreement by design (doc page 5), so issue 7 is expected behaviour.
17. **(blocker for L3/L5) Individual agreements cannot be sent on staging.** Northwind is in BoldSign live mode; staging edge-function secrets have BOLDSIGN_TEST_API_KEY and BOLDSIGN_BASE_URL only, no BOLDSIGN_LIVE_API_KEY, so agreements-v2 reports not ready. Rental agreements still send because the portal's own server has the live key.
18. **(L2) Resend is not a reminder.** It voids the current copy and sends a new one from the DEFAULT template, so a rental sent with another template quietly switches back. Either the doc or the code is wrong; ask Haris.
19. (L1) A From date after To is silently swapped instead of being flagged.

## Agreements sent (live BoldSign)
1. R-1d8541, Rental agreement, signed by Hamza (as QA Demo Customer)
2. R-f8cf50, Hamza test 1, voided by the update
3. R-f8cf50, Hamza test 1, voided by the next update
4. R-d7e4bd (Test Renter Two, +r2), Hamza test 1, signed from the email (B6)
5. R-f8cf50, Hamza test 1 (with ED1 paragraph), signed by QA Demo Customer from the booking site (B5)
6. R-e37a5d (+r30), Rental agreement, sent by the booking site Read and sign, signed (B2)
7. R-d7e4bd (+r2), Rental agreement, updated send, declined (B7)
8. R-d7e4bd (+r2), Rental agreement, new send for R3, opened, voided by send 9
9. R-d7e4bd (+r2), Rental agreement, sent by Hamza QA Manager for R10, awaiting signature (replaced by send 10)
10. R-d7e4bd (+r2), Rental agreement, ray2, signed
11. Not linked to a rental (+r2), ray2, signed; stayed Pending until a reload, ended on BoldSign's advert
12. R-f1adec (+r30), Rental agreement, sent by the booking site on ray2, signed
13. Not linked to a rental (+r2, CC +cc31), ray2, after the fix, signed

## Not in Haris's guide (new or undocumented)

1. A "Platform Disclaimer" (Drive247 / Cortek Systems Ltd is not a party to the agreement) is added to every agreement. The guide's list of automatic clauses does not mention it.
2. The editor opens in Preview with sample data (John Smith, Mercedes-Benz) and needs "Edit the agreement" before you can type.
3. The template status menu explains each status ("Can be sent and picked for rentals", "Still being written; never sent", "Put away; never sent").

## Fixed on this branch (18 Dec)

| Issue | Fix |
|---|---|
| B4: raw `{{#if is_gig_driver}}`, `{{@sig1}}`, `{{@date1}}` in the copy sent from the booking site; gig clause for everyone | Booking send resolves `{{#if}}` blocks like the portal, and draws signature tags in white |
| B2: two customer signature boxes | Booking send no longer adds a second `{{@sig1}}` when the template has one |
| B2: return link `?signed=true?documentId=` | Return link has no query of its own (nothing read `signed`) |
| ED6: staff signature lands under the customer's lines | With no cursor placed, it goes just before "FOR THE CUSTOMER", in the company block |
| R10: Send an updated agreement looks clickable for a viewer | Greyed when the stage is view-only |
| 12 / B7: one click replaces the renter's copy, even a signed one | Confirm step first ("Replace the signed agreement?") |
| 15: "(1 days)", sample says 30 days for Jan 15 to Feb 15 | "1 day"; sample is 31 |
| 13: "(licence , )" when no licence | Empty brackets are removed |
| 19: From after To swapped silently | Note under the dates says so |
| 0: Trax never tries the backup OpenAI key | Tries OPENAI_API_KEY_FALLBACK when the main key is refused (needs a deploy of trax-agreement-editor to staging) |

Not changed: the phone's small Download icon is a deliberate design (owner, 23 Oct 2026). The "xxxx" rows (R10) are the loading skeleton (agreements-page-v2 SKELETON_AGREEMENTS): shapes only on screen, hidden from screen readers (inert, aria-hidden); the text tool read them while loading. Checked on ray2 18 Dec: real list shows once loaded. Not a bug.

## Fixed on this branch, round 2 (18 Dec)

| Issue | Fix |
|---|---|
| 9, B3, B6: Signed / Declined only shows after Check | Cause found: Northwind signs on BoldSign's live account, whose webhook points at production, so staging never hears (1 BoldSign delivery ever in staging's webhook log). The portal's Agreement stage now asks BoldSign quietly every 30 s while it waits on the renter; the renter's Agreements list asks the existing backup (/api/esign/settle) and re-checks every 30 s |
| R3: Opened never lights, even after Check | BoldSign keeps the document "InProgress" after it is opened; the check now reads its history and records "viewed" |
| L2: Resend dialog says a new copy goes out | For a waiting rental agreement it already sends a reminder (same link, no credit); the dialog now says so |
| 14: chosen template forgotten after leaving the rental | The pick is remembered per rental in this browser (there is no template column on rental_agreements) |
| ED6 / B2: empty company block | By design the empty company Signature line is dropped until filled; the staff signature now goes under that line |
| 1: editor errors easy to miss | Save errors also pop up as a message |
| 2: making a default moves the other template's date | Migration `20261218125000_agreement_templates_updated_at_on_wording.sql`: only a change of wording or name moves "Last updated". NOT applied to staging yet |
| 3: Agreement stage jumps down | The steps bar keeps its space while it loads |
| 4: no tooltip on the greyed Delete | Reason is on a wrapper, so it shows on hover |
| 5: headings alone at the foot of a page | Headings keep room for the start of their section |
| 15: preview km, PDF miles | Both sends now read the company's distance unit (Northwind is km) |

Still not code (settings or decisions):
- 0 Trax: staging's main OpenAI key is refused; the fallback fix needs trax-agreement-editor deployed to staging.
- 17 L3/L5: staging has no live BoldSign key.
- 6 total not in the PDF, 8 sender address, 10 BoldSign advert, 11 sample T&C text: decisions or settings for Ghulam/Haris (BoldSign brand, tenant T&Cs).
- 7/16 Bonzah addendum on every agreement: by design.

## Fixed on this branch, round 3 (18 Dec)

This replaces the "Still not code" list above for issues 6, 10 and 17, and the template line for issue 14.

| Issue | Fix or change |
|---|---|
| 17, L3, L5: agreements not linked to a rental could not be sent on staging | BoldSign's live key is now on staging's functions. Sending and signing work on ray2 |
| 9, B3: BoldSign's messages did not reach staging | Haris added BoldSign's webhook for staging. Our webhook ignores documents from another environment |
| 6: total not in the agreement | A Total row under Rental Price |
| 14: the chosen template was only remembered in the browser | Saved on the rental (migration 20261218130000, applied to staging; 20261218125000 is applied too) |
| 10, B6: BoldSign's advert after a rental agreement | The signing link returns to the company's Agreements page |
| The rental's left menu stayed "Awaiting signature" | It follows the agreement live |
| Booking site agreements failed on ray2 (our mistake, never on staging or production) | The Total line used an undefined name; fixed in a7c99c1a6 |
| Agreements not linked to a rental stayed Pending until a reload | The webhook updates them, after asking BoldSign for the real status; the open list looks again every 20 s while something is pending |
| Their signer ended on BoldSign's advert | We send the signing email, so the link returns to the company's site. We also email the signed copy to the signer and CC |
| Portal build failed twice on ray2 | The payment preview page no longer asks Google for its font during the build |

Still open:
- Signed agreements open for anyone with the link (the storage bucket is public). For Ghulam.
- 8: BoldSign's sender name. For Ghulam; not built.
- Our signed-copy email has no audit trail PDF.
- 0: Trax still cannot answer (staging's OpenAI key).
- 6 of 7 rental agreements signed before the key was added have no saved copy of ours.
- "Each additional driver listed above" prints when there are none.
- An agreement not linked to a rental, on the default template, shows the rental price as "()" and empty headings.
- "New template" saves an empty "Untitled agreement" at once.
- Not tried: where the renter's own Read and sign link lands after signing.
