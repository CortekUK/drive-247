// Builds index.html (one file, pictures inside) from the list below:  node docs/application/feat-028-messages/report/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(p, import.meta.url);
const pic = (f, alt) => `<img src="data:image/jpeg;base64,${readFileSync(at(`img/${f}`)).toString("base64")}" alt="${alt}">`;
const LIVE = "Fixed, on ray2", DB = "Fixed, on staging";
// [area, title, before text, before pic, after text, after pic, status]
const R = [
  ["SMS", "Texts disappeared after a number was linked", "The linked number's next text went into a hidden thread. Test result: “HIDDEN unknown thread”.", , "It lands in the customer's chat. Here “Hello…” came before linking and “Friday 10am…” after.", "after-linked-and-pictures.jpg", LIVE],
  ["SMS", "A reply from a one-off number went astray", "The reply went to Unknown numbers instead of the chat staff wrote from.", , "It lands in the chat it was texted from. Proved by eval 01.4.", , DB],
  ["SMS", "Delivery status could go backwards", "“Delivered”, then a late update changed it back to “sent”.", , "Final results stay. A failed text says so on screen without a refresh.", "after-failed-text.jpg", LIVE],
  ["SMS", "Pictures texted in were not kept", "The chat showed an empty message and the picture was lost.", , "The picture is kept privately. One that cannot be loaded says so (see the first picture).", , DB],
  ["SMS", "Unknown numbers were hard to find", "At the very bottom of the list, and only after a refresh.", "before-unknown-at-bottom.jpg", "At the top. +1 555 555 0163 appeared by itself on an open page.", "after-unknown-2.jpg", LIVE],
  ["SMS", "Texts showed a Twilio logo in red", "Red looks like an error, and the company uses Telnyx.", "before-sms-bubble.jpg", "Green, with a phone icon.", "after-sms-bubble.jpg", LIVE],
  ["Email", "The company's name was lost", "The code asked for a setting that does not exist, so the name could not load.", , "It reads only the company name. The name in a real inbox still needs a look (QA item 6).", , DB],
  ["Email", "Symbols broke the email", "A message with < or <b> was read as page code.", , "It is sent as typed.", "after-email.jpg", DB],
  ["Sending", "View-only staff could send", "A viewer, and a manager without edit access, could send in-app messages. SMS and email did not stop them either.", , "Refused on all three, for every role that should not send. They can still read.", , DB],
  ["Calls", "The website did not ring", "A customer's call never reached the portal.", , "It rings. Confirmed with real calls on 14 December.", , LIVE],
  ["Calls", "Calling out rang our own staff", "The call went to Northwind's browsers, not to the customer. Once the customer was dialled, the portal said “Connected” while their phone was still ringing.", , "The customer's phone rings, and the portal says “Ringing” until they answer.", "after-ringing.jpg", LIVE],
  ["Calls", "Calls had the wrong label", "These three were calls from the customer.", "before-call-labels.jpg", "Incoming and outgoing are right.", "after-call-labels.jpg", LIVE],
  ["Reply box", "After a call, the reply went to the wrong place", "No channel was selected, and the reply was quietly sent in-app. A customer on the phone never saw it.", "before-no-channel.jpg", "The box starts on SMS.", "after-reply-box.jpg", LIVE],
  ["Reply box", "A failed text blamed Twilio", "The wrong company, and no reason.", "before-failure-notice.jpg", "It gives the real reason, and keeps what was typed.", "after-failure-notice.jpg", LIVE],
  ["Old portal", "The chat's SMS button still had the Twilio logo", "Same red logo, on the old portal's message box.", , "Green phone icon, as everywhere else. Not seen on screen: Northwind uses the new portal.", , LIVE],
  ["Email", "Customers could not answer our emails (Ghulam: yes)", "Every email said “Please do not reply”, and an answer went nowhere.", , "Each email carries a reply address signed for its chat; the answer lands in the chat with its subject, quoted text cut off. Turned on once Ghulam sets up the Resend receiving domain and two secrets.", "after-voicemail-email.jpg", DB],
  ["Unknown numbers", "Staff could not read an unknown number (Ghulam: yes)", "The row showed only a count and a Link button.", "before-unknown-at-bottom.jpg", "Click the row: the texts and voicemails open, with “Link to a customer”.", "after-unknown-read.jpg", LIVE],
  ["Calls", "Recordings never played, and the transcript was a demo", "Every recording said “Recording unavailable”. The transcript card was made-up text, not the real one.", , "The real recording plays (a one-hour private link), with the summary, action items and transcript.", "after-call-transcript.jpg", LIVE],
  ["Calls", "A voicemail said “Outgoing call”", "Voicemails looked like calls we made.", , "It says “Voicemail” and plays.", "after-voicemail-email.jpg", LIVE],
  ["Safety", "Anyone could read a lead's AI suggestion", "With only the website's public key and no login, staging answered 200 with the lead's stage and draft.", , "No login: 401. Another company's staff: 404. Proved by eval 05.10.", , DB],
  ["Safety", "Viewers got AI reply suggestions", "Someone who cannot send still got suggestions and used up AI calls.", , "Refused (403) and not asked for. Eval 05.9.", , DB],
  ["Renter", "The renter's unread badge never cleared", "Texts and emails staff sent counted as unread in the renter's chat, where they never appear; they also flashed into the chat until a reload.", , "Only in-app messages count and appear. Checked on Northwind's booking site as test renter Quinn: 2 unread texts gave no badge, one in-app message gave 1 (shown after a reload, not live).", "after-renter-badge.jpg", LIVE],
  ["Bulk", "A partly failed bulk send did not say who", "Only “3 could not be sent”, and ticks made during the send were dropped.", , "Checked on ray2 15 Dec: it names who did not get it and why. A tick tried during the send did nothing.", "after-bulk-failed.jpg", LIVE],
  ["Bulk", "Bulk in-app send, checked", "Not tested on screen before.", , "Two test customers: “Message sent · Sent to 2 customers”, and both chats show it.", "after-bulk-sent.jpg", LIVE],
  ["Calls", "A real recorded call, checked", "No call on staging had ever been recorded.", , "Hamza's real 46-second call on 15 Dec: saved privately and plays (30 s after answering). The transcript failed because staging's OpenAI key is wrong; the chat now says “No transcript: it could not be made for this call.”", "after-real-call.jpg", LIVE],
  ["AI", "Staging's OpenAI key is wrong", "Reply suggestions, transcripts and summaries all fail with “Incorrect API key provided” (401). The ghost text in the box is the built-in backup, not AI.", , "Not ours to fix: the OPENAI_API_KEY secret on staging needs a working key (sent to Haris and Ghulam). Production not checked.", , "Waiting on others"],
];
const side = (k, text, img, title) => `<div class="side"><p class="k ${k}">${k}</p><p>${text}</p>${img ? pic(img, `${k}: ${title}`) : ""}</div>`;
const html = `<title>Messages QA Report</title>
<meta name="claude:viewport-fit-sides" content="cover"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap">
<style>
:root{--bg:#f8fafc;--card:#fff;--ink:#080812;--body:#404040;--mute:#64697a;--line:#e2e8f0;--acc:#4f46e5;--ok:#15803d;--bad:#b91c1c;--wait:#b45309}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0d0f1a;--card:#151829;--ink:#f1f3fb;--body:#c9cde0;--mute:#979db8;--line:#2a2f4a;--acc:#a5b4fc;--ok:#4ade80;--bad:#f87171;--wait:#fbbf24;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0d0f1a;--card:#151829;--ink:#f1f3fb;--body:#c9cde0;--mute:#979db8;--line:#2a2f4a;--acc:#a5b4fc;--ok:#4ade80;--bad:#f87171;--wait:#fbbf24;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--body);font:16px/1.55 "DM Sans",system-ui,sans-serif}
main{max-width:960px;margin:0 auto;padding-block:40px 64px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
h1{font-size:30px;font-weight:500;color:var(--ink);margin:0 0 8px;text-wrap:balance}h2{font-size:18px;font-weight:700;color:var(--ink);margin:0;text-wrap:balance}h3{font-size:24px;font-weight:500;color:var(--ink);margin:40px 0 8px}
p{margin:0 0 10px;max-width:65ch}.item{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-top:16px}
.top{display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:space-between;align-items:baseline;margin-bottom:12px}.st{font-size:14px;font-weight:500;color:var(--ok)}.st.next{color:var(--wait)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:24px}.side{min-width:0}.k{font-size:14px;font-weight:700;margin-bottom:4px}.before{color:var(--bad)}.after{color:var(--ok)}
img{display:block;max-width:100%;max-height:460px;border:1px solid var(--line);border-radius:8px}li{margin-bottom:6px}a{color:var(--acc)}
@media(max-width:640px){.two{grid-template-columns:1fr}}
</style>
<main><h1>Messages: what was wrong, and what is fixed</h1>
<p>In-app messages, SMS, email and calls on the Northwind test company. Tested 12 to 15 December 2026 by Hamza with Claude.</p>
<p>${R.length} problems found and fixed. The fixes are on ray2 and staging’s server. All 25 rules pass their automatic check on staging. “Before” pictures were taken when each problem was found; some have none, mostly because the problem was on the server and nothing showed on screen.</p>
${R.map(([area, t, b, bp, a, ap, st], i) => `<section class="item"><div class="top"><h2>${i + 1}. ${area}: ${t}</h2><span class="st">${st}</span></div><div class="two">${side("before", b, bp, t)}${side("after", a, ap, t)}</div></section>`).join("\n")}
<h3>Not fixed, for Ghulam to decide</h3>
<ul><li>A customer cannot answer an email into Messages. It was never built; the email says not to reply.</li>
<li>Staff cannot read an unknown number's texts until they link it to a customer.</li></ul>
<h3>Not tested yet</h3>
<ul><li>A real US mobile. The texts here were imitated on the server, and the real calls used Hamza's own test phone app and a Pakistani SIM.</li>
<li>Whether both sides could hear each other on the calls.</li><li>The email as it looks in an inbox.</li></ul></main>`;
writeFileSync(at("index.html"), html);
console.log("index.html written", R.length, "problems", Math.round(html.length / 1024), "KB");
