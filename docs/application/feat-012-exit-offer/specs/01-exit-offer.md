# Spec 01 · The exit offer on more steps and on the website

**Feature:** feat-012 · Exit offer (Bryan's document, item 5) · **Status:** Draft

## Behaviour

- **01.1** The card step's offer is unchanged: WELCOME20 (or the leave code set in super admin), 20% off for 3 months, with "email me a link to finish later".
- **01.2** The same offer now shows on the steps before the card (plan, account, verify) when the person closes the signup, presses Escape, or presses Back on a phone.
- **01.3** It never shows after the card step.
- **01.4** Before the card it does not show when a code is already carried (a referral, an ad's ?promo=, or this offer), or while a campaign such as Black Friday is running (its code is on every signup).
- **01.5** Once per visitor, wherever it was seen: the same mark in the browser (and on the account) as the card step's offer.
- **01.6** Never with a code applied, or once paid.
- **01.7** Accepting before the card keeps the code in the referral cookie; the card step applies it like any carried code. "Email me a link" is only on the card step (it needs an account).
- **01.8** The website's pages show a softer version for cold visitors: "Start your free trial", with the leave terms (20% off your first 3 months) and "Start my free trial", which keeps the code and opens the signup. Same code and same seen mark. On a laptop it opens when the mouse leaves the top of the window after 8 seconds on the page; phones are not interrupted. Not shown to someone signed in, with a code, or with the signup open, or during a campaign.
- **01.9** Every shown / accepted / dismissed event carries `surface` (signup or site) and `page` (the signup step, or the website path), so PostHog can show where it works. The old second "Leave for now?" box stays gone.

## Proof

| Statement | Proved by |
|---|---|
| 01.1 to 01.9 (rules and wiring) | `evals/01-exit-offer.test.ts` (Vitest) |
| 01.2, 01.8 on screen, 01.9 in PostHog | QA report |
