import type { SeoPage } from "../types";

/**
 * /1now-alternative (SEO list item 26). Facts checked Dec 8, 2026.
 *
 * 1Now is the closest like-for-like tool for a small fleet or Turo host: a direct booking site with
 * Turo calendar sync. Every 1Now fact links to 1Now's own pages. Left out because 1Now's pages
 * don't settle them: whether there is a free trial, and how its Turo sync works.
 */

const ONENOW_HOME = "https://1now.ai/";
const ONENOW_PRICING = "https://1now.ai/pricing";

export const page: SeoPage = {
  slug: "1now-alternative",
  kind: "compare",
  draft: true,
  updated: "2026-12-08",

  title: "1Now Alternative: Drive247 for Car Rental Operators",
  description:
    "Comparing 1Now and Drive247? Both give you a direct booking site with Turo calendar sync. See how pricing, payments and renter checks differ, side by side.",
  keywords: [
    "1now alternative",
    "1now vs drive247",
    "1now pricing",
    "1now car rental software",
    "turo host booking software",
    "direct booking site for turo hosts",
  ],

  eyebrow: "1Now alternative",
  h1: "1Now and Drive247, side by side",
  lead: "Both give a small fleet or Turo host a booking site of their own, payments to their own account and Turo trips in one calendar. Here is where they differ, so you can pick the one that fits how you work.",

  themName: "1Now",
  rows: [
    {
      topic: "Pricing",
      them: {
        title: "Plans by number of cars",
        body: "Essential is $150 a month for up to 10 cars and Plus is $260 a month for up to 25 cars, with no platform fee on direct bookings.",
        source: ONENOW_PRICING,
      },
      us: {
        title: "A flat plan sized to your fleet",
        body: "One monthly subscription with 0% commission. Card processing is charged by Stripe at its standard rate.",
      },
    },
    {
      topic: "Booking site",
      them: {
        title: "Booking site on your domain",
        body: "1Now offers a booking site under your own brand and domain.",
        source: ONENOW_HOME,
      },
      us: { title: "Your own booking site", body: "Your brand, on your own domain, live from the day you sign up." },
    },
    {
      topic: "Payments",
      them: {
        title: "Stripe or Square",
        body: "1Now lists payment processing through Stripe and Square on its plans.",
        source: ONENOW_PRICING,
      },
      us: {
        title: "Paid straight to your Stripe",
        body: "Payments and deposits go to your own account, with 0% commission.",
      },
    },
    {
      topic: "Turo",
      them: {
        title: "Turo calendar sync",
        body: "1Now lists Turo calendar sync on its Essential plan.",
        source: ONENOW_PRICING,
      },
      us: {
        title: "Turo Sync for Chrome",
        body: "Install the extension, sign in and press Sync. Your Turo trips appear in your Drive247 calendar.",
      },
    },
    {
      topic: "Renter checks",
      them: {
        title: "ID and insurance verification",
        body: "Included on 1Now's plans, with Vouched listed as a verification partner.",
        source: ONENOW_HOME,
      },
      us: {
        title: "License and selfie check",
        body: "Each renter's license is compared with a selfie, and the agreement is e-signed before pickup.",
      },
    },
    {
      topic: "AI assistant",
      them: {
        title: "Carisma",
        body: "1Now describes Carisma as an AI assistant for day-to-day operations.",
        source: ONENOW_HOME,
      },
      us: {
        title: "Trax, built in",
        body: "Ask about money, cars and bookings in plain words. Trax reads your records and never changes them on its own.",
      },
    },
  ],

  sections: [
    {
      heading: "Two tools for the same job",
      body: [
        "1Now and Drive247 both help an independent operator take bookings directly instead of paying a marketplace on every trip. Both offer a booking site on your own domain and keep Turo trips in the same calendar.",
        "The differences are in the details: **how you are priced, how Turo trips arrive, and what comes built in.** The table above lists them with links to 1Now's own pages.",
      ],
    },
    {
      heading: "What you get with Drive247",
      points: [
        { title: "Your own booking site", body: "Your brand and your cars, on your own domain." },
        { title: "E-signed agreements", body: "Filled in with the renter, the car and the dates, and signed on their phone." },
        { title: "Deposits held on the card", body: "Released when the car comes back as it left." },
        { title: "Insurance through Bonzah", body: "Renters can add on-trip cover at checkout." },
        { title: "Lockbox handover", body: "The lockbox code reaches the renter by text or email." },
        { title: "Insights", body: "See what you took in, what you gave back and what you kept, each month." },
      ],
    },
    {
      heading: "How to choose",
      points: [
        {
          title: "Count your cars",
          body: "1Now prices by the number of cars. Drive247 is a flat plan sized to your fleet. Check both against the fleet you plan to run next year.",
        },
        {
          title: "Try it with a real booking",
          body: "Open your Drive247 site during the 14-day free trial and walk a booking through from checkout to signed agreement.",
        },
      ],
    },
  ],

  steps: [
    { title: "Start your free trial.", body: "Name your site and add your cars." },
    {
      title: "Add Turo Sync to Chrome.",
      body: "Sign in with your Drive247 login and press Sync. Your Turo trips land in your calendar.",
    },
    {
      title: "Send your next renter your link.",
      body: "They book on your own site. Every new account also gets an onboarding call with our team.",
    },
  ],

  faq: [
    {
      q: "How is Drive247 priced compared with 1Now?",
      a: "As of Dec 8, 2026, 1Now lists Essential at $150 a month for up to 10 cars and Plus at $260 a month for up to 25 cars. Drive247 is a flat monthly plan sized to your fleet, with 0% commission. Card processing is charged by Stripe at its standard rate.",
    },
    {
      q: "Does Drive247 work with Turo?",
      a: "Yes. Turo Sync is an extension for Google Chrome. Sign in with your Drive247 login and press Sync, and your Turo trips appear in your Drive247 calendar next to your direct bookings.",
    },
    { q: "Can I use my own domain?", a: "Yes. Your booking site carries your brand and runs on your own domain." },
    {
      q: "Do renters pay me directly?",
      a: "Yes. Payments and deposits go to your own Stripe account. Drive247 takes 0% commission.",
    },
    { q: "Is there a free trial?", a: "Yes. You get a 14-day free trial, with no setup fee and no contract." },
    {
      q: "Can I move from 1Now to Drive247?",
      a: "Yes. Add your cars, connect Stripe and send renters your new link. Every new account gets an onboarding call with our team to help with the move.",
    },
    { q: "Is Drive247 part of 1Now?", a: "No. Drive247 is not affiliated with 1Now." },
  ],

  closing: {
    heading: "Your cars. Your site. Your renters.",
    body: "Open your own booking site, keep Turo trips in one calendar and take 0% commission on every direct booking.",
  },
  disclaimer: "Drive247 is not affiliated with 1Now or Turo.",
  sources: [
    { label: "1Now: pricing", url: ONENOW_PRICING },
    { label: "1Now: home page", url: ONENOW_HOME },
  ],
  src: "1now-alt",
};
