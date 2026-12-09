import type { Post } from "./posts";
import type { Cover } from "./types";

/**
 * Long-form guides, drafted 2026-12-08 (SEO list items 24 and 27). Drafts: posts.ts serves them
 * by address only, noindex, until they are moved into POSTS.
 *
 * Every Turo figure in the first guide comes from a Turo page read on 2026-12-08 and listed in
 * its Sources block. The quality standards page was last updated by Turo on Nov 10, 2026; check
 * it again before publishing, because Turo says it will announce the Apr 26, 2027 maintenance
 * threshold in January 2027.
 *
 * Same rules as posts.ts: no Turo Sync, Inshur, CheckMyDriver or website analytics claims.
 */

const cover = (name: string, alt: string): Cover => ({
  src: `/v2/hero/${name}.webp`,
  dark: `/v2/hero/${name}-dark.webp`,
  alt,
});

export const GUIDE_DRAFTS: readonly Post[] = [
  {
    slug: "turo-quality-standards-2027",
    title: "Turo quality standards 2027, explained",
    display: "Turo quality standards 2027, *explained.*",
    excerpt:
      "Turo raises its 5-star and maintenance thresholds again on Jan 4, 2027, with a 70% 5-star rate due by Apr 26, 2027. The dates, the numbers, who is affected and what to do now.",
    category: "Growth",
    date: "2026-12-08",
    cover: cover("close-fleet", "The fleet list in the Drive247 portal"),
    body: [
      {
        type: "p",
        text: "Turo is partway through a three-step rise in the standards every host has to meet. The second step lands on **Jan 4, 2027** and the third on Apr 26, 2027. This guide sets out what Turo's own Help Center says, in the version Turo last updated on Nov 10, 2026, and what you can do in the weeks before each date.",
      },
      {
        type: "p",
        text: "Two numbers matter: your **5-star rate**, which Turo measures for you as a host, and your **maintenance rate**, which Turo measures for each car. Both are rising, and both now count trips where the guest left no rating at all.",
      },
      { type: "h2", text: "The short version" },
      {
        type: "list",
        items: [
          "**5-star rate:** the share of your trips rated five stars over the 90 days before Turo's evaluation date. The bar rises in three phases: 65% by Sep 14, 2026, 67.5% by Jan 4, 2027 and 70% by Apr 26, 2027.",
          "**Maintenance rate:** the share of a car's last 10 completed trips that got a five-star maintenance rating. From Jan 4, 2027 a car needs more than 60%, up from more than 50%.",
          "**Unrated trips count.** Turo calculates both rates from all completed trips, whether or not the guest left a rating.",
          "**One date is still open.** The third maintenance step takes effect Apr 26, 2027, and Turo says it will announce that threshold in January 2027.",
        ],
      },
      {
        type: "stats",
        items: [
          { value: "67.5%", label: "5-star rate due by Jan 4, 2027 for hosts notified in September" },
          { value: "70%", label: "5-star rate due by Apr 26, 2027" },
          { value: "Over 60%", label: "maintenance rate each car needs from Jan 4, 2027" },
        ],
      },
      { type: "h2", text: "The 5-star rate, *phase by phase*" },
      {
        type: "p",
        text: "Turo rolls the 5-star increase out in three phases. Each one has an **evaluation date**, an **improvement period** and a **deadline**. On the evaluation date Turo looks at your 5-star rate over the previous 90 days. If you are below the next threshold, Turo notifies you with your current rate, your deadline and what happens if you don't improve. On the deadline, Turo checks your rate across the improvement period.",
      },
      {
        type: "steps",
        items: [
          {
            title: "Phase 1: 65% by Sep 14, 2026",
            text: "Evaluated Apr 28, 2026. Hosts below the threshold had from Apr 28 to Sep 14, 2026 to reach a 65% 5-star rate.",
          },
          {
            title: "Phase 2: 67.5% by Jan 4, 2027",
            text: "Evaluated Sep 14, 2026. Hosts notified then have until Jan 4, 2027 to reach 67.5%. Every trip completed in the improvement period counts, rated or not.",
          },
          {
            title: "Phase 3: 70% by Apr 26, 2027",
            text: "Evaluated Jan 4, 2027 on your 90-day 5-star rate. Hosts below 70% are notified and have from Jan 4 to Apr 26, 2027 to get there.",
          },
        ],
      },
      {
        type: "p",
        text: "Turo's page describes the consequence in two places. Its phase table calls the deadline the date to avoid a hosting restriction, and its definition of the deadline says hosts who fail to reach the threshold will have their accounts removed. Either way, treat each deadline as a hard stop, not a warning.",
      },
      {
        type: "p",
        text: "Jan 4, 2027 is the busy day: it is the phase 2 deadline and the phase 3 evaluation at the same time. So even if you passed in September, your last 90 days of trips before Jan 4 decide whether you start 2027 inside an improvement period.",
      },
      { type: "h2", text: "The maintenance rate, *car by car*" },
      {
        type: "p",
        text: "The maintenance rate is the percentage of five-star maintenance ratings across a car's last 10 completed trips. If a guest rates the trip five stars overall but skips the maintenance category, Turo counts it as a five-star maintenance rating. If the overall rating is below five stars, or the guest leaves no rating, **it counts against the car the same way a low maintenance rating would.**",
      },
      {
        type: "p",
        text: "Unlike the 5-star rate, the maintenance rate is checked continuously. On each phase's effective date, any car at or below the new threshold on its last 10 trips is automatically restricted from new bookings until Turo approves an inspection.",
      },
      {
        type: "bars",
        title: "The maintenance rate a car has to beat, in percent",
        note: "A car at or below the line on its last 10 trips is restricted from new bookings. The step on Apr 26, 2027 has not been announced yet.",
        bars: [
          { label: "Feb 26, 2025", value: 30 },
          { label: "Sep 14, 2026", value: 50 },
          { label: "Jan 4, 2027", value: 60, strong: true },
        ],
      },
      {
        type: "p",
        text: "Put in trips: **more than 60% of 10 means at least 7 of the last 10.** Six out of ten is exactly 60%, and Turo restricts cars at or below the line. With unrated trips counting against you, a car can slip under the threshold without a single guest complaining about it.",
      },
      { type: "h2", text: "Who is affected" },
      {
        type: "list",
        items: [
          "**Every host** is measured on the 5-star rate. It is a host-level number, so one weak car pulls down the whole account.",
          "**Every listed car** is measured on its own maintenance rate. A restriction applies to that car, not to your other listings.",
          "**Hosts notified on Sep 14, 2026** face the 67.5% deadline on Jan 4, 2027.",
          "**All hosts** are evaluated against 70% on Jan 4, 2027, which starts the final improvement period.",
        ],
      },
      {
        type: "p",
        text: "Turo's quality standards page doesn't name the countries it covers. Turo's earlier maintenance rule, announced for Feb 26, 2025, applied to cars in the US and Canada, and the mechanic's inspection form described below is offered for the US and Canada only. If you host elsewhere, check the page for your own region.",
      },
      {
        type: "p",
        text: "These minimums are separate from All-Star Host status, which asks for much more: a 5-star rate of 85% or higher, maintenance and cleanliness rates of 80% or higher, a cancellation rate of 3% or lower, and at least 20 completed trips (or 80 trip days across five trips), assessed every quarter over the previous 365 days.",
      },
      { type: "h2", text: "What to do *before Jan 4*" },
      {
        type: "steps",
        items: [
          {
            title: "Check your numbers this week",
            text: "Your Performance page shows how you are doing as a host. Turo says the Vehicles tab shows each car's maintenance rate and the Reviews tab shows the specific issues guests flagged.",
          },
          {
            title: "Fix the car before the rating",
            text: "Work through Turo's listed requirements on every car near the line: tires, brakes, battery, warning lights, air conditioning and heat, windshield, lights and wipers. Turo notes that ratings often recover within a few trips once the problem is fixed.",
          },
          {
            title: "Close the unrated gap",
            text: "Unrated trips now cost you. Turo's own guide says rating and reviewing a trip promptly after it ends makes it more likely the guest leaves a rating too, so do it the same day.",
          },
          {
            title: "Make the listing match the car",
            text: "Guests rate what they expected against what they got. Refresh your photos, list features accurately and use a scheduled message to explain any quirks before pickup.",
          },
          {
            title: "Look after the trip itself",
            text: "Turo's guide recommends a clean, odor-free car, a full tank or charge, clear pickup and return instructions, and a check-in with the guest during the trip.",
          },
        ],
      },
      { type: "h2", text: "Turo's maintenance requirements, in brief" },
      {
        type: "p",
        text: "Turo says its requirements include, but are not limited to, these essentials, and that it decides in its sole discretion whether a car falls short.",
      },
      {
        type: "list",
        items: [
          "**Tires:** tread depth of at least 4/32 of an inch, no dry rot, no bubbles or gashes, and less than six years old.",
          "**Brakes:** shoes and pads at least 3 mm thick.",
          "**Battery:** five years old or newer, or able to pass a 12.1 volt test with a multimeter.",
          "**Dashboard:** no warning lights that need immediate attention, such as low tire pressure, check engine or low oil.",
          "**Body:** dents, scratches and dings under 3 inches across.",
          "**Windshield:** cracks or chips smaller than 1 inch, and working wipers.",
          "**Everything else that moves:** air conditioning and heat, horn, mirrors, seatbelts, lights and interior controls in working order.",
        ],
      },
      { type: "h2", text: "If a car is restricted" },
      {
        type: "p",
        text: "You can relist a car that Turo restricted for a low maintenance rate by sending proof of an **in-person** inspection. Turo does not accept virtual inspections. It takes either a signed inspection from a dealership or shop on business letterhead, listing the condition, age and tread depth of all four tires and showing passing results for the brakes and the car overall, or, in the US and Canada, Turo's own inspection form completed in full and signed by an ASE-certified mechanic. Once Turo approves it, the car is relisted.",
      },
      { type: "h2", text: "If an account is closed" },
      {
        type: "p",
        text: "Turo's account closures page lists failing its quality standards among the reasons it closes host accounts. Turo says hosts get an email at least 30 days before the closure, or a closure date 90 days after their last trip ends if trips are booked. From the moment Turo decides to close an account, the host's cars come out of search, trips already under way or starting within 72 hours go ahead, and **trips starting more than 72 hours out are canceled with no earnings paid.**",
      },
      {
        type: "p",
        text: "In a 2026 letter to hosts on Turo's Host Hub, Turo's CEO wrote that immediate removals are kept for egregious violations such as fraud, and that most issues follow three strikes: a warning, an agreement to abide and then a ban. The quality standards page sets out its own process of notice, improvement period and deadline.",
      },
      {
        type: "band",
        text: "One marketplace, *one set of rules.*",
        sub: "None of this is unreasonable in itself. Guests want clean, well-kept cars, and the hosts who already deliver them will barely notice the change. But when one platform supplies every booking, its thresholds and its timetable set the limits of your business.",
      },
      { type: "h2", text: "Spreading the risk, *fairly*" },
      {
        type: "p",
        text: "Turo is very good at one thing: putting your car in front of travelers who have never heard of you. Meeting its standards is worth doing whatever else you build, because the same habits make any rental business better. The risk is having nowhere else for bookings to come from if a car is restricted for a few weeks or an account review goes the wrong way.",
      },
      {
        type: "p",
        text: "A second channel spreads that risk. Your own booking site, on your own web address, can take bookings from renters who find you directly: through Google, local businesses, word of mouth and people who have rented from you outside Turo. Keep it clean on both sides. Turo's terms forbid using Turo to find a guest and then completing the booking outside Turo, and forbid using Turo's name in your web address, social handles or ad keywords.",
      },
      {
        type: "p",
        text: "Drive247 gives you that site. Renters book and pay on your own web address, card payments go to your own Stripe account, and every booking can carry an ID check, a signed agreement and a deposit held on the card before pickup. Drive247 takes no cut of your bookings: you pay your plan and the card processor's standard fees.",
      },
      {
        type: "callout",
        title: "Three dates for the calendar",
        text: "**Jan 4, 2027:** the 67.5% deadline, the 70% evaluation and the move to a maintenance rate over 60%. **January 2027:** Turo's announcement of the next maintenance threshold. **Apr 26, 2027:** the 70% deadline and the third maintenance step.",
      },
      { type: "h2", text: "Sources" },
      {
        type: "list",
        items: [
          "Turo Help Center, Quality standards (last updated Nov 10, 2026): https://help.turo.com/en_us/quality-standards-SJ10p9JEJl",
          "Turo Help Center, Guide to a five-star vehicle: https://help.turo.com/en_us/hosting-standards-and-tips-rJyaHVlEq",
          "Turo Help Center, All-Star Host program: https://help.turo.com/en_us/all-star-host-program-r18TBExV5",
          "Turo Help Center, Turo-initiated account closures for hosts: https://help.turo.com/en_us/turo-initiated-account-closures-hosts-H1VFT5tQp",
          "Turo Host Hub, New maintenance standards and tools to help you succeed: https://turo.com/us/en/car-rental/united-states/host-hub/updates/new-maintenance-standards-and-tools-to-help-you-succeed",
          "Turo Host Hub, A new era of Turo: winning together in 2026 and beyond: https://turo.com/us/en/car-rental/united-states/host-hub/updates/a-new-era-of-turo-winning-together-in-2026-and-beyond",
          "Turo Terms of Service (US): https://turo.com/us/en/policies/terms",
        ],
      },
      { type: "p", text: "*Drive247 is not affiliated with Turo.*" },
    ],
  },
  {
    slug: "direct-bookings-for-turo-hosts",
    title: "How to get direct bookings as a Turo host",
    display: "How to get *direct bookings* as a Turo host",
    excerpt:
      "Direct bookings keep the whole trip price, but only if you win them the right way. What Turo's rules allow, what you need in place, and where direct renters actually come from.",
    category: "Growth",
    date: "2026-12-08",
    cover: cover("close-requests", "Booking, extension and cancellation requests in the Drive247 portal"),
    body: [
      {
        type: "p",
        text: "A direct booking is a rental where the renter finds you, books with you and pays you, with no marketplace in between. For a Turo host it is the obvious next step: you already have the cars, the cleaning routine and the handover down. What you don't have yet is **a way for renters to find you without Turo.**",
      },
      {
        type: "p",
        text: "This guide covers the rules first, because getting them wrong can cost you your Turo account, then the setup you need, then the channels that bring in renters who never touched Turo.",
      },
      { type: "big", text: "Direct bookings are built *next to* Turo, not taken from it." },
      { type: "h2", text: "What Turo's rules say" },
      {
        type: "p",
        text: "Turo's terms forbid using Turo to find a host or guest and then completing a transaction partly or wholly outside Turo. Its gray market policy says hosts and guests may not request, accept or make payments outside Turo, and lists the consequences: the protection tied to your earnings plan is void for that trip, Turo may charge a $150 violation fee, remove you from the platform and seek $5,500 in liquidated damages under its terms.",
      },
      {
        type: "list",
        items: [
          "**Don't** ask a Turo guest to rebook with you off the platform, or slip a card with your website into the car.",
          "**Don't** use Turo's name in your web address or social media handles, or bid on it as an ad keyword. Turo's terms list all three as breaches.",
          "**Do** build demand that starts outside Turo: your own site, your Google listing, local partners and people you meet in your own community.",
        ],
      },
      { type: "h2", text: "Why direct is *worth the effort*" },
      {
        type: "p",
        text: "Turo keeps up to 30% of each trip. Its three US earnings plans let a host keep 70%, 80% or 90% of the trip price, and the more you keep, the higher your damage responsibility, from $250 per incident on the 70% plan to $2,750 on the 90% plan. Since October 2026, delivery fees and Extras use the same take rate as your earnings plan.",
      },
      {
        type: "bars",
        title: "Illustrative: what you keep from a $1,000 week of trips",
        note: "Illustrative figures only. Direct bookings still carry card processing fees and your own software and insurance costs, which are not shown here.",
        prefix: "$",
        bars: [
          { label: "Turo, 70% plan", value: 700 },
          { label: "Turo, 80% plan", value: 800 },
          { label: "Turo, 90% plan", value: 900 },
          { label: "Direct, before costs", value: 1000, strong: true },
        ],
      },
      {
        type: "p",
        text: "The money is only half of it. A renter who books you directly is your customer: you keep their details, you can welcome them back, and their next booking pays no marketplace at all. On Turo, the relationship stays with Turo.",
      },
      { type: "h2", text: "Get these in place *first*" },
      {
        type: "steps",
        items: [
          {
            title: "Your own insurance for direct rentals",
            text: "Turo's earnings plans protect trips booked through Turo. A direct rental is outside them, so talk to a commercial auto insurer about cover for renting your cars yourself before you take the first booking.",
          },
          {
            title: "A booking site on your own web address",
            text: "Real photos, a clear daily rate and the full price for the renter's dates before they pay. A business name in the address builds more trust than a social media page.",
          },
          {
            title: "Card payments to your own account",
            text: "Take payment online at booking, so you are not chasing money at handover. Avoid cash for rentals and deposits.",
          },
          {
            title: "Your own rental agreement",
            text: "Turo's terms don't travel with a direct rental. Write your own, covering mileage, fuel, tolls, tickets, cleaning, late returns and damage, and have a local attorney read it.",
          },
          {
            title: "An ID check and a deposit on every booking",
            text: "Without a marketplace screening renters, the check is yours to run. Verify the license against a selfie and hold a deposit on the card before the keys leave.",
          },
        ],
      },
      {
        type: "p",
        text: "Drive247 covers the middle three in one place. Your booking site goes live with your business name when you sign up, renters pay on your own web address, card payments go straight to your own Stripe account, agreements are signed on the renter's phone, and the license and selfie check and card deposit run before pickup. Drive247 takes no cut of your bookings.",
      },
      { type: "h2", text: "Where direct renters *come from*" },
      {
        type: "list",
        items: [
          "**Your Google Business Profile.** People search for car rental near me. A complete profile with your real address or service area, hours, photos of your actual cars and a link to your booking site is the cheapest listing you will ever have.",
          "**Reviews from direct renters.** After each direct rental, ask the renter to review you on Google. A handful of honest reviews does more than any ad.",
          "**Body shops and dealerships.** Drivers whose car is in for repair need something for a week or two. Leave cards with service writers and offer a simple weekly rate.",
          "**Hotels and short-term rental hosts.** Guests without a car ask the front desk or the host. A concierge who knows your link is a steady source.",
          "**Weddings, events and film shoots.** Planners and production coordinators book several cars at once and come back every season.",
          "**Longer stays.** Traveling nurses, contractors on assignment and people relocating often need a car for a month or more. Monthly rates fill the quiet weeks.",
          "**Your own social media.** Short videos of each car, handovers and your area, posted under your own business name.",
        ],
      },
      {
        type: "compare",
        left: {
          title: "A guest who found you on Turo",
          items: [
            "Belongs to Turo's booking, at Turo's take rate.",
            "Has to rebook through Turo next time.",
            "Is covered by Turo's protection, under Turo's terms.",
          ],
        },
        right: {
          title: "A renter who found you directly",
          items: [
            "Pays you the full price, less card processing fees.",
            "Can book again on your own site whenever they like.",
            "Is covered by your own insurance and your own agreement.",
          ],
        },
      },
      { type: "h2", text: "Pricing your direct bookings" },
      {
        type: "p",
        text: "Don't race to the bottom. A direct renter is paying for convenience and trust as much as price. Set a daily rate that covers your costs at the occupancy you actually get, add a weekly and monthly rate for longer stays, and charge more on the weekends and holidays when your cars run out first. Show the full price, taxes and fees for the renter's exact dates before they book, so nothing changes at pickup.",
      },
      {
        type: "p",
        text: "One car should never be booked on two channels for the same dates. Whatever you use to run your calendars, block a car on the other channel as soon as a booking comes in on one, before you accept the next request.",
      },
      { type: "h2", text: "Make the first direct rentals *count*" },
      {
        type: "p",
        text: "Your first direct renters decide whether the channel grows. Answer messages quickly, send pickup instructions the day before, hand over a car cleaner than a marketplace guest would expect, and check in once during the rental. When the car comes back as it left, release the deposit straight away: a deposit that sits for days is the thing direct renters remember. Then ask for the review while the trip is fresh.",
      },
      {
        type: "p",
        text: "Then make coming back easy. A renter who booked you directly can book again on your site whenever they need a car, so end every direct rental with your link and a reason to use it, such as a better weekly rate for returning renters. Every repeat booking from that list costs you nothing to win.",
      },
      { type: "h2", text: "Your first 30 days" },
      {
        type: "steps",
        items: [
          {
            title: "Week 1: the foundations",
            text: "Speak to an insurer, set up your booking site and payments, and write your agreement. Pick the one or two cars you will offer direct first.",
          },
          {
            title: "Week 2: be findable",
            text: "Create or finish your Google Business Profile, add your booking link everywhere you appear under your own name, and photograph each car properly.",
          },
          {
            title: "Week 3: knock on doors",
            text: "Visit three body shops, two hotels and one dealership near you. Leave a card with your link and a weekly rate.",
          },
          {
            title: "Week 4: follow up",
            text: "Ask every direct renter for a Google review and keep a note of where each booking came from, so next month you spend time on what worked.",
          },
        ],
      },
      {
        type: "callout",
        title: "Keep both, honestly",
        text: "The hosts who do best with direct bookings don't leave Turo overnight. They keep meeting its standards, keep listing for reach, and *grow a second channel beside it* from renters Turo never introduced.",
      },
      { type: "h2", text: "Sources" },
      {
        type: "list",
        items: [
          "Turo Terms of Service (US): https://turo.com/us/en/policies/terms",
          "Turo Help Center, Gray market transaction policy for hosts: https://help.turo.com/en_us/gray-market-transaction-policy-or-hosts-SJOUUNlN5",
          "Turo Help Center, Earnings plans in brief for US hosts: https://help.turo.com/en_us/earnings-plans-in-brief-us-hosts-ryy_U4gE9",
          "Turo Host Hub, What's new for hosts: https://turo.com/us/en/car-rental/united-states/host-hub/updates/whats-new-for-hosts",
        ],
      },
      { type: "p", text: "*Drive247 is not affiliated with Turo.*" },
    ],
  },
  {
    slug: "how-to-start-a-car-rental-business",
    title: "How to start a car rental business",
    display: "How to start a *car rental business*",
    excerpt:
      "A practical guide for a small US fleet: the business setup, insurance, cars, pricing, payments, agreements, ID checks and finding your first renters, with the questions to ask in your own state.",
    category: "Getting started",
    date: "2026-12-08",
    cover: cover("close-agreements", "Agreements sent to renters, with their status"),
    body: [
      {
        type: "p",
        text: "You don't need a counter at the airport to run a car rental business. Plenty of rental companies start with two or three cars, a phone and a parking space. What they do need is the boring parts done properly: **the right paperwork, the right insurance and the same checks on every booking.**",
      },
      {
        type: "p",
        text: "This guide walks through each part for a small US fleet. Rules for licensing, insurance and taxes differ by state, county and city, so treat every legal point here as a question to take to your state, your insurer and an accountant or attorney, not as the answer.",
      },
      { type: "h2", text: "1. Decide how you will rent" },
      {
        type: "list",
        items: [
          "**On a marketplace.** You list cars on a peer-to-peer platform such as Turo, which brings renters and provides protection plans, and keeps up to 30% of each trip.",
          "**On your own.** You run your own booking site, payments, agreements and insurance. You keep the full price and the customer, and you carry every responsibility.",
          "**Both.** Many operators start on a marketplace for reach and build their own direct bookings beside it.",
        ],
      },
      {
        type: "p",
        text: "The rest of this guide assumes you will take at least some bookings yourself, because that is where the setup matters most.",
      },
      { type: "h2", text: "2. Set up the business" },
      {
        type: "steps",
        items: [
          {
            title: "Choose a structure",
            text: "Many owners form an LLC to keep business debts and claims apart from personal assets. An accountant or attorney in your state can tell you what fits your situation and taxes.",
          },
          {
            title: "Get an EIN",
            text: "An Employer Identification Number lets you open a business bank account and file taxes as a business. The IRS issues one online, for free, in minutes. Be wary of websites that charge for it.",
          },
          {
            title: "Open a business bank account",
            text: "Every rental payment, deposit, repair and insurance bill should run through it. It makes your taxes and your numbers far easier to read.",
          },
          {
            title: "Check licenses and permits",
            text: "Most small businesses need a mix of state and local licenses. Your Secretary of State's website covers the state side; your county and city set their own rules on top.",
          },
          {
            title: "Ask about rental taxes",
            text: "Many states and cities charge sales tax or extra fees on car rentals. Ask your state's revenue department what you need to collect and how often to file.",
          },
        ],
      },
      {
        type: "callout",
        title: "Check your state",
        text: "Airports, cities and some states have their own permits for rental businesses, especially for picking up or dropping off renters at an airport. *Ask before you advertise airport delivery.*",
      },
      { type: "h2", text: "3. Get the right insurance" },
      {
        type: "p",
        text: "This is the step new operators most often get wrong. A personal auto policy is generally written for your own driving, not for renting your car to strangers for money, so don't assume it covers a rental. Tell your insurer exactly what you plan to do and get the answer in writing.",
      },
      {
        type: "list",
        items: [
          "**Liability** for injury and damage your renters cause to other people, at no less than your state's minimum and ideally well above it.",
          "**Physical damage** to your own cars, so one accident doesn't take a car off the road for months.",
          "**Who pays first.** Ask how your policy works alongside the renter's own insurance, because the answer varies by state.",
          "**Business cover** for your premises and general liability, if you run a lot or an office.",
        ],
      },
      { type: "h2", text: "4. Choose the right cars" },
      {
        type: "p",
        text: "Your first cars should be boring in the best sense: common models with cheap parts, good fuel economy and a reputation for reliability. A car that spends a week at the shop earns nothing, so a dependable compact or midsize sedan often beats something exciting.",
      },
      {
        type: "list",
        items: [
          "**Buy with the numbers, not the photos.** Work out what the car costs you each month before you buy it.",
          "**Check open recalls by VIN** before the car's first rental and regularly after. Federal law bars rental companies with a fleet of 35 or more from renting a car under an open safety recall until it is fixed. Below that size, fix them anyway.",
          "**Keep a maintenance log** for every car: oil, tires, brakes and battery. Worn tires and warning lights are what renters notice first.",
          "**Clean every car between rentals,** inside and out. Renters judge the whole business by the first smell when they open the door.",
        ],
      },
      { type: "h2", text: "5. Price it so it *pays*" },
      {
        type: "p",
        text: "Start from the cost of keeping each car on the road for a month, then work out how many days it must be rented to cover that. Everything above that number is profit.",
      },
      {
        type: "bars",
        title: "Illustrative: one car's monthly costs",
        note: "Illustrative figures only, for a mid-priced sedan. Your loan, insurance and costs will differ. At $55 a day, this car covers $800 a month in about 15 rental days.",
        prefix: "$",
        bars: [
          { label: "Loan payment", value: 400 },
          { label: "Insurance", value: 250 },
          { label: "Maintenance and cleaning", value: 150 },
          { label: "Total", value: 800, strong: true },
        ],
      },
      {
        type: "list",
        items: [
          "**Set a daily, weekly and monthly rate.** Longer rentals mean fewer handovers and less cleaning, so they can carry a lower daily price.",
          "**Charge more when demand is high.** Weekends and holidays are when cars run out first.",
          "**Price the extras honestly.** Delivery, additional drivers, mileage over the limit and cleaning fees should be listed before the renter books.",
          "**Show the full price up front,** with taxes and fees for the renter's exact dates.",
        ],
      },
      { type: "h2", text: "6. Take payments and deposits properly" },
      {
        type: "p",
        text: "Take card payments online when the renter books, not cash at the curb. A card payment leaves a record, can carry a deposit, and gives you something to point to if a renter later disputes a charge. Hold a refundable deposit on the card before pickup, release it when the car comes back as it left, and charge part of it only for things your agreement names.",
      },
      { type: "h2", text: "7. Write a rental agreement" },
      {
        type: "p",
        text: "Your agreement is what you rely on when something goes wrong. Start from a template, then have a local attorney check it against your state's rules. At a minimum it should cover:",
      },
      {
        type: "list",
        items: [
          "Who may drive, minimum age and license requirements.",
          "Rental dates, pickup and return times and what happens if the car is late.",
          "Mileage limits, fuel or charge level, smoking, pets and cleaning.",
          "Tolls, parking tickets and traffic violations during the rental.",
          "Damage, the deposit, and how and when you charge for repairs.",
          "Where the car may and may not be taken.",
        ],
      },
      { type: "h2", text: "8. Check every driver" },
      {
        type: "p",
        text: "Without a marketplace screening renters, the check is yours. Confirm that the license is valid and unexpired, and that the person picking up the car is the person on it. A license photo matched against a live selfie does that before pickup, without an interview at the curb. Do it for every booking, not just the ones that feel risky.",
      },
      { type: "h2", text: "9. Find your first renters" },
      {
        type: "list",
        items: [
          "**A marketplace** brings travelers who have never heard of you, at a cost per trip.",
          "**Your own booking site** turns everyone else who finds you into a direct booking you keep in full.",
          "**A Google Business Profile** with real photos and a link to your site puts you in local searches.",
          "**Local partners** such as body shops, dealerships and hotels send renters who need a car for a week or more.",
          "**Repeat renters** who booked you directly are the cheapest bookings you will ever get, so make it easy to come back.",
        ],
      },
      { type: "h2", text: "Your launch checklist" },
      {
        type: "steps",
        items: [
          { title: "Paperwork", text: "Business registered, EIN issued, bank account open, state and local licenses checked." },
          { title: "Insurance", text: "Rental use confirmed in writing by your insurer, for every car." },
          { title: "Cars", text: "Recalls cleared, maintenance logged, cleaned and photographed." },
          { title: "Booking and payments", text: "A booking site on your own web address, with card payments and deposits." },
          { title: "Every booking, the same way", text: "ID check, signed agreement and deposit held, all before the keys leave." },
        ],
      },
      {
        type: "p",
        text: "Drive247 is built for that last part. Your booking site goes live with your business name when you sign up. Renters book and pay on your own web address, card payments go straight to your own Stripe account, agreements are signed on the renter's phone, and the license and selfie check and card deposit run before pickup. Drive247 takes no cut of your bookings: you pay your plan and the card processor's standard fees, and every new operator gets a free 30-minute onboarding call.",
      },
      {
        type: "callout",
        title: "Start small, start the same way",
        text: "Two well-kept cars run with the same checks on every booking beat ten cars run on instinct. *Grow the fleet once the routine works.*",
      },
      { type: "h2", text: "Sources" },
      {
        type: "list",
        items: [
          "IRS, Get an employer identification number: https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number",
          "US Small Business Administration, Apply for licenses and permits: https://www.sba.gov/business-guide/launch-your-business/apply-licenses-permits",
          "49 U.S.C. 30102, definitions of rental company and covered rental vehicle: https://www.law.cornell.edu/uscode/text/49/30102",
          "49 U.S.C. 30120(i), renting vehicles under an open recall: https://www.law.cornell.edu/uscode/text/49/30120",
          "Turo Help Center, Earnings plans in brief for US hosts: https://help.turo.com/en_us/earnings-plans-in-brief-us-hosts-ryy_U4gE9",
        ],
      },
      { type: "p", text: "*Drive247 is not affiliated with Turo.*" },
    ],
  },
];
