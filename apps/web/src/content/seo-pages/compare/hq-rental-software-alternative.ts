import type { SeoPage } from "../types";

/**
 * /hq-rental-software-alternative (SEO list item 26). Facts checked Dec 8, 2026.
 *
 * HQ Rental Software is the best-known general rental software that sells to small car fleets.
 * Every HQ fact links to HQ's own pages. Left out because HQ's own pages contradict each other:
 * the free-trial length (7 days on the home page, 14 in the pricing FAQ) and setup fees (a one-time
 * onboarding fee in the pricing table, "no setup fees" in the pricing FAQ).
 */

const HQ_HOME = "https://hqrentalsoftware.com/";
const HQ_PRICING = "https://hqrentalsoftware.com/pricing";
const HQ_ONLINE_RESERVATIONS = "https://hqrentalsoftware.com/online-reservations";
const HQ_SELF_SERVICE = "https://hqrentalsoftware.com/self-service-car-rental";

export const page: SeoPage = {
  slug: "hq-rental-software-alternative",
  kind: "compare",
  draft: true,
  updated: "2026-12-08",

  title: "HQ Rental Software Alternative for Small Fleets",
  description:
    "Comparing HQ Rental Software and Drive247? See pricing, booking sites, payments, Turo and renter checks side by side, for small car rental fleets.",
  keywords: [
    "hq rental software alternative",
    "hq rental software pricing",
    "hq rentals alternative",
    "hq rental software vs drive247",
    "car rental software for small business",
    "car rental software with booking website",
  ],

  eyebrow: "HQ Rental Software alternative",
  h1: "HQ Rental Software and Drive247, side by side",
  lead: "HQ Rental Software is a full rental system used by operators in many countries. Drive247 is built for independent car rental fleets and Turo hosts who want their own booking site running from day one. Here is how they compare.",

  themName: "HQ Rental Software",
  rows: [
    {
      topic: "Pricing",
      them: {
        title: "Plans by number of vehicles",
        body: "HQ lists Basic at $120 a month for 10 vehicles, Standard at $175 for 25 and Professional at $250 for 50, with one branch included.",
        source: HQ_PRICING,
      },
      us: {
        title: "A flat plan sized to your fleet",
        body: "One monthly subscription with 0% commission. Card processing is charged by Stripe at its standard rate.",
      },
    },
    {
      topic: "Booking site",
      them: {
        title: "A widget for your website",
        body: "HQ's reservation widget is added to your own website. HQ also offers WordPress rental sites.",
        source: HQ_ONLINE_RESERVATIONS,
      },
      us: {
        title: "A booking site included",
        body: "Your site goes live when you sign up, with your name on it, and runs on your own domain.",
      },
    },
    {
      topic: "Payments",
      them: {
        title: "15+ payment gateways",
        body: "HQ connects to payment gateways such as Stripe and PayPal.",
        source: HQ_ONLINE_RESERVATIONS,
      },
      us: { title: "Paid straight to your Stripe", body: "Payments and deposits go to your own account." },
    },
    {
      topic: "Turo",
      them: {
        title: "Channel management",
        body: "HQ syncs availability across your website, Expedia, Kayak and Turo.",
        source: HQ_HOME,
      },
      us: {
        title: "Turo Sync for Chrome",
        body: "Install the extension, sign in and press Sync. Your Turo trips appear in your Drive247 calendar.",
      },
    },
    {
      topic: "Renter checks",
      them: {
        title: "License and selfie validation",
        body: "In HQ's self-service rental, the renter uploads a license and a selfie, and HQ confirms they match.",
        source: HQ_SELF_SERVICE,
      },
      us: {
        title: "License and selfie check",
        body: "Each renter's license is compared with a selfie, and the agreement is e-signed before pickup.",
      },
    },
    {
      topic: "What it covers",
      them: {
        title: "Many kinds of rental",
        body: "HQ runs car and van rental, and can be set up for motorbikes, boats and equipment.",
        source: HQ_HOME,
      },
      us: {
        title: "Cars, for small fleets",
        body: "Built for independent car rental operators and Turo hosts.",
      },
    },
  ],

  sections: [
    {
      heading: "A full system, or a site that is ready",
      body: [
        "HQ Rental Software covers a lot of ground: several rental types, multi-branch control, and extras such as telematics and API access on higher plans. That breadth suits an operator who wants to configure every part of the system.",
        "Drive247 is narrower on purpose. **Your booking site, payments, agreements and renter checks are ready when you sign up,** so a small fleet can take its first direct booking without building a website first.",
      ],
    },
    {
      heading: "What you get with Drive247",
      points: [
        { title: "Your own booking site", body: "Your brand and your cars, on your own domain." },
        { title: "Paid to your own Stripe", body: "Payments and deposits go to your account. Drive247 takes 0% commission." },
        { title: "E-signed agreements", body: "Filled in with the renter, the car and the dates, and signed on their phone." },
        { title: "Insurance through Bonzah", body: "Renters can add on-trip cover at checkout." },
        { title: "Lockbox handover", body: "The lockbox code reaches the renter by text or email." },
        { title: "Trax, your AI assistant", body: "Ask about money, cars and bookings in plain words." },
      ],
    },
    {
      heading: "How to choose",
      points: [
        {
          title: "Do you already have a website?",
          body: "HQ's booking widget goes on a site you run. Drive247 gives you the booking site itself.",
        },
        {
          title: "Do you rent more than cars?",
          body: "HQ can be set up for boats, motorbikes and equipment. Drive247 is built for cars.",
        },
        {
          title: "Are you also on Turo?",
          body: "Both bring Turo into the picture. Drive247's Turo Sync puts your Turo trips in the same calendar as your direct bookings.",
        },
      ],
    },
  ],

  steps: [
    { title: "Start your free trial.", body: "Name your site and add your cars." },
    {
      title: "Connect Stripe.",
      body: "Renters' card payments and deposits go straight to your own account.",
    },
    {
      title: "Send your next renter your link.",
      body: "They book on your own site. Every new account also gets an onboarding call with our team.",
    },
  ],

  faq: [
    {
      q: "How is Drive247 priced compared with HQ Rental Software?",
      a: "As of Dec 8, 2026, HQ lists Basic at $120 a month for 10 vehicles, Standard at $175 for 25 and Professional at $250 for 50. Drive247 is a flat monthly plan sized to your fleet, with 0% commission. Card processing is charged by Stripe at its standard rate.",
    },
    {
      q: "Do I need my own website to use Drive247?",
      a: "No. Drive247 gives you a booking site with your business name on it as soon as you sign up. You can run it on your own domain.",
    },
    {
      q: "Does Drive247 work with Turo?",
      a: "Yes. Turo Sync is an extension for Google Chrome. Sign in with your Drive247 login and press Sync, and your Turo trips appear in your Drive247 calendar next to your direct bookings.",
    },
    {
      q: "Do renters pay me directly?",
      a: "Yes. Payments and deposits go to your own Stripe account. Drive247 takes 0% commission.",
    },
    { q: "Is there a free trial?", a: "Yes. You get a 14-day free trial, with no setup fee and no contract." },
    { q: "Will someone help me set up?", a: "Yes. Every new account gets an onboarding call with our team." },
    { q: "Is Drive247 part of HQ Rental Software?", a: "No. Drive247 is not affiliated with HQ Rental Software." },
  ],

  closing: {
    heading: "Your booking site, ready when you are.",
    body: "Sign up, add your cars and take your first direct booking, with payments to your own Stripe and 0% commission.",
  },
  disclaimer: "Drive247 is not affiliated with HQ Rental Software or Turo.",
  sources: [
    { label: "HQ Rental Software: pricing", url: HQ_PRICING },
    { label: "HQ Rental Software: online reservations", url: HQ_ONLINE_RESERVATIONS },
    { label: "HQ Rental Software: self-service car rental", url: HQ_SELF_SERVICE },
    { label: "HQ Rental Software: home page", url: HQ_HOME },
  ],
  src: "hq-alt",
};
