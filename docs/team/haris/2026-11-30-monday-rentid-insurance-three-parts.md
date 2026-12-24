# RentID insurance · Three parts · Task for Haris

For Haris. Written Monday 30 Nov 2026 by Ghulam, with Claude.

| | |
|---|---|
| Branch | `ray1` |
| Database | Staging. Never production. |
| Where first | Northwind only, on the new portal and the new booking site |
| Features | feat-006 (part 1), feat-007 (part 2), feat-008 (part 3) |
| Path for each part | PRD section, specs, evals, QA report, then a pull request from `ray1` |
| Order | Part 1, then part 2, then part 3. One part on `ray1` at a time. Each part is relayed on its own. |

## Read this first

RentID sells three different things with the word "insurance" in them. We are adding all three. They are three separate jobs for three different people, and they must not be mixed.

| Part | RentID's name | In one line | Who uses it | Who pays |
|---|---|---|---|---|
| 1 | Driver Insurance Validation | Checks that the renter's own car insurance is real and active | Staff, and the renter on their phone | The rental company, per check, on its Drive247 bill |
| 2 | RentShield | Insurance the renter buys for the trip | The renter | The renter, with the rental |
| 3 | Period X | Cover for the company's cars while they are not on rent | The rental company | The rental company, per car per month, on its Drive247 bill |

Only part 1 is a check. Parts 2 and 3 are insurance being sold.

Four things matter more than anything else in this brief:

1. **Bonzah is not disturbed.** Section 3 says exactly what that means and how you prove it. If a choice ever comes down to "easier for RentShield" against "safer for Bonzah", Bonzah wins.
2. **Confirm before you build.** RentID's public site says very little. Each part has a "Confirm" list. Those answers come from RentID's API documents (you have them, including the one called "Protection") or from RentID's team. Write the answers into `provider-answers.md` in the feature folder, the same way you did for driver verification. Do not guess a field, a price or a rule.
3. **Reuse what you built.** Part 1 is one more premium check inside driver verification (feat-003). It is not a new module.
4. **Money gets extra care.** Every number that ends on a bill, a refund or a renter's payment has a table of rows worked out by hand, Vitest runs every row, and the QA report has a person redo rows on a calculator.

Words marked **Confirm** are not known yet. Words marked **Decided** are settled; do not reopen them.

## 1. What is decided

| # | Decision |
|---|---|
| D1 | All three RentID insurance products are built, in three parts, in the order 1, 2, 3. |
| D2 | **One account for everyone**, the same as driver verification (its D21). Drive247 holds the one RentID account. A rental company never signs up with RentID, never connects an account and never enters a key. |
| D3 | Northwind only, new portal and new booking site, until Ghulam says otherwise. No other company sees anything new. |
| D4 | **Part 1 is a premium check inside the Verify dialog.** It follows every rule premium checks already follow: runs only after the standard check passes, needs the renter's agreement, costs the company our cost plus $0.50, is charged only when RentID returns a result, goes on the next subscription bill. |
| D5 | Part 1 lives at both levels. The check is made once on the customer. Each rental shows the result and checks the policy's dates against the rental's dates. |
| D6 | Part 1 ties into the renter's insurance choice. A renter who says "I have my own insurance" gets this check in place of uploading a document, when the company has switched that on (D7). |
| D7 | On the booking site the check runs by itself only when the company has switched on "Check renters' own insurance on bookings", because the company pays for each one. Off by default. When it is off, the renter uploads a document as today. |
| D8 | Today's ways of proving own insurance stay. The document upload that Trax reads stays everywhere as the fallback. CheckMyDriver (Modives) stays for every other company. Northwind gets RentID. |
| D9 | A bad insurance result does not undo Verified. The customer stays Verified with a red warning and the reason, the same as a suspended licence. |
| D10 | A company can later set the minimum cover it accepts. Not in part 1: part 1 only shows the limits RentID returns. |
| D11 | **RentShield sits beside Bonzah, never in place of it.** A company has one trip cover provider at a time: Bonzah or RentShield. The default is Bonzah. Nobody is moved. |
| D12 | A renter is never shown Bonzah and RentShield together. |
| D13 | A RentShield policy is bought only for a renter whose standard check has passed. |
| D14 | Drive247 keeps a margin on each RentShield policy. The company adds nothing on top in part 2. The margin amount is Ghulam's to set once RentID's rate is known. |
| D15 | A RentShield extension follows the same rule as Bonzah's (shipped 30 Nov, commit `123bfcf0`): cover can only be extended before the current policy runs out. After that it is a new policy. |
| D16 | Period X is paid on the Drive247 bill, per car per month, as an add-on. |
| D17 | A company chooses which cars are covered. "Select all" is on by default. |
| D18 | The Inshur work that already exists in the repo stays exactly as it is: hidden, untouched. Period X is built as its own thing. See section 2. |
| D19 | The same RentID account and the same two secrets (`RENTID_API_KEY`, `RENTID_WEBHOOK_SECRET`) are used for all three parts. **No new secret name on production.** Production has room for exactly the five driver verification keys and no more. If a part truly needs another, tell Ghulam before building. |
| D20 | RentID is sent the least it needs, as in spec 08.6 of driver verification. Parts 2 and 3 need more than part 1 (a car, a renter, a business). List every field sent, per call, in the spec, so Ghulam can see it before it is built. |

## 2. What the platform already has

Read this before writing a spec. Most of what you need exists. Do not build a second copy of any of it.

| Area | What exists today | Where | What it means for you |
|---|---|---|---|
| Driver verification | Verify dialog, sessions, the link, the renter's pages, premium checks through RentID, charges on the next bill | feat-003, `verification-v2*` functions, `verification_services` price list | Part 1 is one new row in the price list and one new check in this flow |
| Own insurance, by upload | The renter or staff uploads the policy, Trax reads it | `insurance_verifications`, `scan-insurance-document`, `verify-insurance-document`, the rental's Insurance stage, the customer portal's Insurances page | Stays as the fallback. Part 1's result must show in the same places. |
| Own insurance, by CheckMyDriver | Modives check started from the customer or the rental | `cmd-*` functions, `use-cmd-verification.ts` | Stays for other companies. Do not edit. Hidden for Northwind already. |
| Trip cover, Bonzah | Quote, payment, policy, extension, cancellation, balance, the company's own Bonzah account and wallet | `bonzah-*` functions, `_shared/bonzah-client.ts`, `bonzah_insurance_policies`, `lib/bonzah*.ts`, the booking site's quick book, the rental's Insurance stage, four extension dialogs | **Do not edit.** Section 3. |
| Fleet cover, Inshur | Seven `inshur-*` functions, `inshur_*` tables and columns, a v1 Settings panel. Each company uses its own Inshur login. Hidden for Northwind; the Integrations card says "Soon". | `inshur-*`, `_panels/inshur.tsx`, `LEAN_HIDDEN_AREAS` | **Do not edit and do not unhide.** Period X is separate (D18). |
| Integrations | One file per integration, with a registry and a shared kit | `apps/portal/src/app/(dashboard)/integrations/_panels/` | RentShield and Period X each get their own panel file here |
| Billing, next bill | Premium checks as lines on the next bill; the Billing tab list | feat-003 specs 09 and 10 | Part 1 reuses it as it is |
| Billing, add-ons | Monthly add-ons as items on the subscription | Hamza is working on this now (feat-005) | Part 3 depends on it. Talk to Hamza before writing part 3's billing spec. |
| Insurance lists | The portal's Insurances page and the customer portal's Insurances page | `insurance-policies-table-v2.tsx`, `portal-v2/insurances/` | A RentShield policy must appear in both |

The research on RentID as a company is in `docs/research/driver-verification-module.md`. It is a very small company and it sells a rental platform that competes with ours. That is why D20 exists.

## 3. Bonzah must not be disturbed

Bonzah is live for real companies with real policies, and Brandon at Bonzah is a partner. Part 2 puts a second trip cover into the same screens. This section is how we make sure that changes nothing for Bonzah.

### 3.1 The rules

| # | Rule |
|---|---|
| B1 | **No Bonzah file is edited.** Not `supabase/functions/bonzah-*`, not `_shared/bonzah-client.ts`, not `_shared/bonzah-rental-cancellation.ts`, not `apps/*/src/lib/bonzah*.ts`, not the `use-bonzah-*` hooks, not `bonzah-cover-card.tsx`. |
| B2 | **No Bonzah table or column is changed.** Nothing named `bonzah_*`. RentShield gets its own table and its own columns. |
| B3 | **RentShield gets its own names.** Functions `rentshield-*`, table `rentshield_policies`, shared file `_shared/rentshield-client.ts`, screen files of its own. |
| B4 | **The provider is one new setting**, for example `tenants.trip_cover_provider`, with the default `bonzah`. Every company that exists today reads as Bonzah without anyone touching it. |
| B5 | **Where a shared screen must show RentShield** (the booking site's protection step, the rental's Insurance stage, the extension dialogs), RentShield is added beside the Bonzah code in its own component. The Bonzah branch stays as it is, line for line. When the provider is `bonzah`, the screen runs exactly the code it runs today. |
| B6 | **A rental has one trip cover.** A RentShield function refuses a rental that has a live Bonzah policy. A rental that already has Bonzah stays Bonzah to its end, even if the company changes provider afterwards. |
| B7 | **Changing provider changes only new rentals.** Existing policies, their extensions and their cancellations carry on with the provider that issued them. |
| B8 | **Nothing nudges a company off Bonzah.** No banner, no prompt, no Trax line suggests switching. RentShield is a card in Integrations that a company opens by choice. |
| B9 | **Bonzah's rules stay Bonzah's.** The start-day rule, the 15-minute cutoff and the extension lock belong to Bonzah. RentShield has its own rules from RentID's own documents, in its own file. Do not import Bonzah's date helpers into RentShield. |
| B10 | **Part 1 never changes what Bonzah does.** An insurance check result only marks the own-policy route as checked. It does not switch Bonzah on, off, required or optional. |

### 3.2 The proof

These are statements in part 2's specs, each with an eval.

| # | Statement to prove |
|---|---|
| P1 | With the provider set to `bonzah`, a Bonzah quote for Northwind on staging returns the same premium before and after the change, for the same dates and car. |
| P2 | A second staging company that is not Northwind gets a Bonzah quote, and sees no RentShield anywhere. |
| P3 | A RentShield purchase is refused for a rental that has a live Bonzah policy. |
| P4 | A rental with a Bonzah policy still extends and still cancels through Bonzah after its company's provider is changed to RentShield. |
| P5 | The Bonzah extension lock still refuses an extension after the policy's expiry time. |
| P6 | At pull request time, `git diff main --stat` shows no change under any path in rule B1. Paste the empty result into the QA report. |
| P7 | The deployed `bonzah-*` functions on staging have the same source as `main` before and after your deploys. You deploy only your own functions. |

The QA report for part 2 has a Bonzah section a person does by hand: one Bonzah quote, one purchase in test mode, one extension, one cancellation, on Northwind with the provider set to Bonzah.

## Part 1 · The renter's own insurance check (feat-006)

### 1.1 In one line

Staff tick "Own car insurance" in the Verify dialog, the renter proves their policy on their phone, and the company sees whether it is active, what it covers and when it ends.

### 1.2 What RentID says it does

From RentID's site, in its own words. Nothing more is public.

| Claim |
|---|
| "Validate if the driver's personal auto insurance covers the vehicle" |
| "Instant verification of active auto insurance policies" |
| "Direct integration with major insurance providers" |
| "Real-time coverage limit validation" |
| "Credit card rental coverage validation" |

### 1.3 The journey

| # | What happens |
|---|---|
| 1 | Staff press **Verify** on a customer. The checks table has one new premium line, **Own car insurance**, with a one-line description and its price. It is ticked as the company had it last time. |
| 2 | Staff send the link, the same four ways as today. |
| 3 | The renter does the standard check first. |
| 4 | The renter sees one more agreement for the insurance check and can say no, as with any premium check. |
| 5 | The renter proves their policy. **Confirm** how: logging in to their insurer, typing the insurer and policy number, or a photo of the card. This decides the screen. |
| 6 | RentID answers. The customer's page shows one line, for example "Own insurance: active, until 14 Mar 2027", and under it what is covered and the limits. |
| 7 | A bad answer (no policy, expired, does not cover a rented car) leaves the customer Verified with a red warning and the reason. |
| 8 | A check that cannot run (insurer not supported, RentID down, the renter said no) says so in plain words, and the company is not charged. The line offers "Upload the policy instead". |
| 9 | Staff create a rental. The rental's Insurance stage shows the result as the renter's own policy, checked by RentID, in the place an uploaded policy shows today. |
| 10 | The policy ends before the rental's return date: the rental screen says so. The same is checked again when the rental is extended, with no new check and no new charge. |
| 11 | A renter books online and chooses their own insurance. If the company has switched on D7, the documents page shows "Check my insurance" and takes them to the same check. If not, they upload a document as today. |
| 12 | Staff run the check again later for a Verified customer, without a new standard check. **Confirm** whether this needs the renter again. |
| 13 | The charge goes on the company's next bill as its own line, "Own car insurance, 4 checks". |

### 1.4 The rules

| Rule | |
|---|---|
| Service key | One new row in `verification_services`, for example `own_insurance`. Starts switched off; our team switches it on. |
| Order | Runs only after the standard check passes. If the standard check fails, it never runs and nothing is charged. |
| Agreement | Needs its own agreement from the renter. A "no" is not charged. |
| Statuses | The same as every premium check: pass, fail, could not check, not run. |
| Pass | An active personal auto policy. Whether "covers a rented car" is part of pass depends on what RentID returns. **Confirm.** |
| Warning | Anything but pass sets the customer's warning, for example "Own insurance not active (checked 2 Dec)". |
| Who may tick it | Head admins, admins, and managers with edit access to Customers. Not ops, not viewers. |
| Subscription | Needs an active or trial subscription, like every premium check. |
| Fallback | The upload that Trax reads is always offered when the check cannot run or fails. |
| Not changed | CheckMyDriver, the upload flow, Bonzah (B10). |

### 1.5 The money

The rule is the one premium checks already have: what it costs Drive247, plus $0.50. Charged only when RentID returns a result, whatever the result says. The price is fixed when the check is sent.

RentID's cost for this check is not published. The rows below assume one credit, $2.99. **Confirm the real cost, then redo every row.**

| Case | Working | The company pays |
|---|---|---|
| One customer, insurance check finished | 2.99 + 0.50 | $3.49 |
| One customer, licence status and insurance, both finished, no state fee | 3.49 + 3.49 | $6.98 |
| Insurance ticked, the renter said no | not sent | $0.00 |
| Insurance ticked, the standard check failed | never ran | $0.00 |
| Insurance sent, insurer not supported | no result | $0.00 |
| Insurance came back "not active" | a result is a result | $3.49 |
| The same customer checked twice in a month | 3.49 + 3.49 | $6.98 |
| Twelve finished insurance checks in a month | 12 × 3.49 | $41.88 |

### 1.6 Confirm before building part 1

| # | Question | Why |
|---|---|---|
| 1 | Which endpoint, and what does it need from us? | The API answers at an "insurance verifications" address. Read its page in the API reference. |
| 2 | How does the renter prove the policy? Is there a hosted step, or do we build the screen? | Step 5 |
| 3 | What comes back: status only, or insurer, policy number, dates, cover types, limits, named drivers? | Steps 6, 9 and 10 depend on having an end date |
| 4 | Does it say whether the policy covers a rented car, and for liability, collision and comprehensive separately? | The thing a rental company most needs |
| 5 | What is "credit card rental coverage validation", and is it a separate call? | Decide whether it is in part 1 at all. Recommended: leave it out unless it comes free with the same call. |
| 6 | Which insurers and how many? Any states missing? | How often step 8 happens |
| 7 | The cost: credits or a rate, and are we charged when the insurer is not supported? | Section 1.5 |
| 8 | Is it instant or does it answer later by webhook? | Reuse the sweep either way |
| 9 | Does the sandbox return realistic answers? | The licence check's sandbox left checks pending |

## Part 2 · RentShield, cover the renter buys (feat-007)

### 2.1 In one line

A company chooses RentShield as its trip cover, the renter picks Liability or Comprehensive when booking, pays for it with the rental, and gets a policy.

### 2.2 What RentID says it is

From RentID's RentShield page.

| Item | What the page says |
|---|---|
| Two levels | Liability Protection (does not cover damage to the car), or Comprehensive Protection (liability plus damage to the rental car) |
| Damage limit | Up to $60,000 |
| Deductible | $2,500 on every damage claim, **carried by the rental company** |
| Price | By the rental day, billed only for rental days. The daily rate is not published. |
| Activation fee | $10 per vehicle, once |
| Rideshare fee | $4 per rental day, where it applies |
| Processing | $2.99 plus the Stripe fee (2.9% + $0.30) per transaction |
| Who can be covered | Age 21 and over, US drivers only |
| Claims | Must be reported within 24 hours, or cover may be void |
| The company must | Keep two valid forms of payment on file, or pay a $250 refundable deposit per vehicle |

These are RentID's terms for a company that signs up with RentID directly. What applies when Drive247 holds the one account is a **Confirm**.

### 2.3 The journey

| # | What happens |
|---|---|
| 1 | A company opens Integrations and sees a **RentShield** card: what it is, the two levels, the limit, and that the company carries the $2,500 deductible. |
| 2 | They switch it on. A dialog says plainly what changes: new rentals will offer RentShield, not Bonzah; rentals that already have Bonzah keep it. They confirm. Nothing to sign up for (D2). |
| 3 | They can switch back to Bonzah the same way. Same rule: only new rentals change. |
| 4 | A renter books a car. The protection step shows RentShield with Liability and Comprehensive, each with the price for their dates, and a third choice, "I have my own insurance". |
| 5 | A renter under 21, or not a US driver, is not offered RentShield. The step says why and offers their own insurance. |
| 6 | The renter picks one and pays for it with the rental, in one payment. |
| 7 | The rental is paid and the renter's standard check has passed (D13): the policy is bought from RentID. The renter gets the policy by email and sees it in their portal under Insurances. |
| 8 | The rental is paid but the renter is not verified yet: the cover waits. The renter is told to finish the check. When it passes, the policy is bought. If the check fails, or pickup time arrives first, no policy is bought, the renter is refunded the cover, and staff are told. |
| 9 | Staff see the policy on the rental's Insurance stage: level, dates, policy number, the document, and its state. It also shows on the portal's Insurances page. |
| 10 | Staff creating a rental in the portal can add RentShield the same way, for a Verified customer. |
| 11 | The rental is extended: the cover is extended and the renter pays the difference. Only before the current policy runs out (D15). After that the dialog says it is a new policy. |
| 12 | The rental is cancelled or rejected before pickup: the policy is cancelled and the renter is refunded. No policy is ever bought for a cancelled or rejected rental. |
| 13 | The purchase from RentID fails after the renter has paid: staff see it on the rental in red with what to do, the renter is not told they are covered, and the money for the cover is refunded if it cannot be bought before pickup. |
| 14 | Something happens to the car: the rental screen shows how to report it and that it must be within 24 hours. |

### 2.4 The rules

| Rule | |
|---|---|
| One provider | Bonzah or RentShield per company. Default Bonzah. Section 3. |
| One cover per rental | Rules B6 and B7. |
| Verified first | D13. No policy for a renter whose standard check has not passed. |
| Eligibility | Age 21 and over, US drivers. Use the age from the verified licence, never a typed one. |
| The company sees its duties before switching on | The $2,500 deductible, the 24-hour claim rule, and any fee that lands on the company. |
| Secondary drivers | Not covered in part 2 unless RentID's policy says they are. Say so on the rental. **Confirm.** |
| Rideshare | The $4 a day applies when the rental is marked as a gig driver rental. **Confirm** that this is what RentID means. |
| The policy document | Kept in private storage, shown to staff and to the renter who owns it, never to anyone else. |
| What it does not do | It does not replace Bonzah for anyone, sell both on one rental, cover a renter under 21, or handle a claim inside Drive247. |

### 2.5 The money

**Who pays whom.** This is different from Bonzah. With Bonzah each company has its own Bonzah account and wallet. With RentShield, Drive247 holds the one account, so the premium must reach Drive247, which pays RentID.

| Money | From | To | How |
|---|---|---|---|
| The premium and Drive247's margin | The renter | Drive247 | Taken out of the renter's payment as it is made, so it never rests with the company. **Recommended.** Write it up in the spec against how booking payments are charged today, and get Ghulam's yes before building. |
| The rental itself | The renter | The company | As today. Not changed. |
| RentID's charge | Drive247 | RentID | As RentID bills us |
| The $2,500 deductible on a claim | The company | RentID or its insurer | Outside Drive247. Shown to the company, not collected by us. |

The fallback, if the premium cannot be taken from the payment, is to add it to the company's next bill. That leaves Drive247 owed large sums by companies, so it is the second choice.

**The price the renter sees** is one number per level for their dates. What is inside it:

| Piece | Amount |
|---|---|
| RentID's daily rate × rental days | **Confirm** the rate and what sets it (car value, state, age) |
| Rideshare, where it applies | $4 × rental days |
| Activation | $10 per vehicle, once. **Confirm** who carries it. Recommended: Drive247 passes it to the company on its next bill, not to a renter. |
| Processing | $2.99 plus the Stripe fee. **Confirm** whether it applies when we take the payment. |
| Drive247's margin | Set by Ghulam (D14) |

**Worked rows.** They cannot be written until RentID's rate is known. When it is, the spec carries at least these rows, worked by hand:

| # | Case |
|---|---|
| 1 | Liability, 3 days |
| 2 | Comprehensive, 3 days |
| 3 | Comprehensive, 3 days, gig driver |
| 4 | Comprehensive, 3 days, extended by 2 days before expiry |
| 5 | Comprehensive, 3 days, cancelled before pickup: full refund of the cover |
| 6 | Comprehensive, paid, the standard check fails: full refund of the cover, rental untouched |
| 7 | A rental with a promo code or discount: the discount does not reduce the cover |
| 8 | Tax: whether the cover is taxed. **Confirm.** |
| 9 | Rounding: a rate that gives a fraction of a cent over 7 days |
| 10 | The first rental on a car (activation fee) against the second (none) |

### 2.6 Confirm before building part 2

| # | Question | Why |
|---|---|---|
| 1 | Can a platform sell RentShield through the API for many companies under one account? | The whole part depends on it |
| 2 | Who is the seller of the insurance: RentID, its insurer, the company, or Drive247? Does anyone need a licence, or training, per state? | Bonzah needs each company to do a form and a quiz for this reason. A legal question; bring the answer to Ghulam. |
| 3 | Which insurer is behind it, and which states is it sold in? | Step 1 |
| 4 | The daily rate and what sets it | Section 2.5 |
| 5 | Which of RentID's fees apply to us, and what RentID pays or charges a platform | The margin |
| 6 | Does RentShield need RentID's own ID check, or is our standard check enough? | D13 |
| 7 | The rules for when a policy can start, be extended, be cancelled, and what is refunded | Steps 7, 11, 12 |
| 8 | Is the deductible and the two-payment-methods rule still on the company when Drive247 holds the account? | Step 1 |
| 9 | How a claim is reported, and who the renter and the company talk to | Step 14 |
| 10 | Limits on the car: value, age, type | Like Bonzah's eligibility check |
| 11 | Are secondary drivers covered? | Rule above |
| 12 | Is there a sandbox that issues test policies? | Evals |

## Part 3 · Period X, cover for cars that are not on rent (feat-008)

### 3.1 In one line

A company picks which of its cars to cover while they sit unrented, and pays per car each month on its Drive247 bill.

**Part 3 has a gate.** Period X is sold by American Business Insurance and "Powered by INSHUR", and Ghulam has his own talks with Inshur. Write the PRD section and the specs for part 3, then stop. Do not build until Ghulam says whether it goes through RentID or straight to Inshur.

### 3.2 What is known

From the ABI page for Period X. It is not RentID's own page, so treat every line as a **Confirm**.

| Item | What the page says |
|---|---|
| Covers | The company's cars while idle, on or off the lot, and while the owner or staff drive them for fuel, washing or repairs |
| Liability | $50,000 per person, $100,000 per accident, $30,000 property damage |
| Damage | Collision and specified perils, cars worth up to $90,000 |
| Deductible | $2,500 for cars up to $50,000 in value; $5,000 for cars from $51,000 to $90,000 |
| Price | "As low as $40 a month per car" |
| Mileage | Up to 250 miles a month per car |
| Device | Every covered car needs a hard-wired or plug-in tracking device with GPS |
| Fleet size | No limit |
| Rental activity | The insurer watches rental activity through an API connection |

### 3.3 The journey

| # | What happens |
|---|---|
| 1 | A company opens Integrations and sees **Fleet cover (Period X)**: what it covers, what it does not, the price from, and the three conditions (a tracking device in each car, 250 miles a month, cars up to $90,000). |
| 2 | They press Get cover and answer a few questions about the business. **Confirm** which. |
| 3 | They pick the cars. "Select all" is on. Each car shows its monthly price. A car that cannot be covered (worth too much, no device) is greyed with the reason. The total is shown before they confirm. |
| 4 | They confirm the conditions with a tick, then confirm the purchase. |
| 5 | Cover starts. Each covered car shows "Fleet cover: active" on its page and in the cars list, with the policy document. |
| 6 | Drive247 tells the insurer when each car goes on rent and when it comes back, from the rentals we already hold. The company does nothing. |
| 7 | The company adds a new car: it is offered cover for it right there. |
| 8 | The company removes a car from cover, sells it or deletes it: its cover ends at the end of the month, and the car's page says until when. |
| 9 | The cost is on the company's Drive247 bill each month: "Fleet cover, 12 cars". The Billing tab lists the cars. |
| 10 | A payment fails: the usual billing reminders run. The company is warned before cover ends, on the dashboard and by email, with the date. |
| 11 | Cover ends for non-payment: every covered car shows "Fleet cover: ended" in red. |
| 12 | Something happens to a parked car: the car's page shows how to report it. |

### 3.4 The rules

| Rule | |
|---|---|
| Separate from Inshur | D18. The `inshur-*` functions, tables, columns and Settings panel are not edited and stay hidden. The Inshur card keeps saying "Soon". |
| Own names | Functions `periodx-*`, its own table for covered cars, its own Integrations panel. |
| Chosen cars | D17. |
| Trip cover is separate | Period X does not cover a car while a renter has it. That is Bonzah, RentShield or the renter's own policy. Say so on the card. **Confirm** whether the insurer requires every rental to carry trip cover. |
| Who may buy it | Head admins only. It is a monthly cost. |
| Subscription | Needs an active subscription. Not offered during a trial unless Ghulam says so. |
| What it does not do | It does not handle claims, fit tracking devices, or cover a car on rent. |

### 3.5 The money

| Rule | |
|---|---|
| Price | RentID's price per car plus Drive247's margin, set by Ghulam. Per car, per month. Not a flat price for the integration. |
| On the bill | An add-on on the company's subscription, with the number of cars as its quantity. This is the area Hamza is reworking in feat-005; agree the shape with him first. |
| A car added mid-month | **Confirm** with Ghulam after RentID's own rule is known. Recommended: charged from the day it is added, by the day. |
| A car removed mid-month | Covered and paid to the end of the month. No refund. |
| The price is fixed | For each car, when its cover is bought. A price change applies from the next month, with notice. |

Worked rows, once the price is known, at least: 1 car for a full month; 12 cars for a full month; a car added on the 10th; a car removed on the 10th; 12 cars with 2 added and 1 removed in the same month; a failed payment followed by a paid retry; and one row that checks the bill against the Stripe invoice to the cent.

### 3.6 Confirm before building part 3

| # | Question | Why |
|---|---|---|
| 1 | **Ghulam:** through RentID, or straight to Inshur? | The gate above |
| 2 | Is there an API for a platform to sell Period X and report rental activity? | Steps 2 to 6 |
| 3 | The real price per car and what sets it | Section 3.5 |
| 4 | Which states, and which cars are refused | Step 3 |
| 5 | How the tracking device is proved, and which devices are accepted | Step 3 |
| 6 | What happens over 250 miles in a month | The card in step 1 |
| 7 | Whether each company gets its own policy or sits under one Drive247 policy | Whose name is on the document |
| 8 | Who handles claims | Step 12 |
| 9 | How a car is added and removed mid-term on the insurer's side | Section 3.5 |

## 4. How the three fit on one rental

The rental's Insurance stage should answer one question at a glance: is this car covered, by what, and until when.

| Moment | What covers the car | Which part |
|---|---|---|
| The car is on the lot | Period X, if the company bought it for that car | Part 3 |
| A renter has the car, and bought cover | Bonzah or RentShield, whichever the company uses | Bonzah today, part 2 |
| A renter has the car, on their own policy | The renter's policy, checked by RentID or uploaded | Part 1 |
| The car comes back | Period X again | Part 3 |

A rental has exactly one of: Bonzah, RentShield, the renter's own policy, or nothing. The stage shows which, with its state. Do not redesign the stage: add to it, in the look it already has.

## 5. What "done" means for each part

| | |
|---|---|
| PRD | The part's section is in `docs/application/PRD.md`, in plain business language |
| Confirm list | Every question answered in `provider-answers.md`, or marked as an assumption Ghulam has agreed to |
| Specs | Numbered statements, with the money tables worked by hand |
| Evals | `npm run eval -- feat-NNN` ends with every statement proved, on staging, never on production |
| Bonzah proof | Part 2 only: P1 to P7 proved, and the hand-done Bonzah section of the QA report ticked |
| QA report | Part 1 done on your `ray1` sites, never on `localhost` |
| Pull request | From `ray1`, said in the group |

Usual rules: apply your migration to staging by running the whole file, and say so in the group first; deploy only your own functions, one per command; nothing goes to production outside a relay; after changing a shared file, redeploy every function that uses it.

## 6. Open for Ghulam

| # | Item |
|---|---|
| 1 | Part 3's route: RentID or straight to Inshur (the gate in 3.1). |
| 2 | Drive247's margin on RentShield and on Period X, once RentID's prices are in. |
| 3 | Hamza's brief prices an "Inshur" add-on at $20 a month. Fleet cover is priced per car here. The two need to agree before either is built. |
| 4 | Parts 2 and 3 give RentID, a competitor, more about our companies and their cars than part 1 does. D20 keeps it to the least needed. |

## Sources

- RentID: `https://rent-id.io/` (insurance validation, credit prices)
- RentShield: `https://rent-id.io/pricing`
- Period X: `https://abiweb.com/?p=10522`
- Our own research on RentID as a company: `docs/research/driver-verification-module.md`

Keys and tokens are never kept in this folder.
