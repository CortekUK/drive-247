import type { SeoPage } from "../types";

/**
 * /fleetwire-alternative (SEO list item 26). Facts checked Dec 8, 2026.
 *
 * Fleetwire sells a branded booking storefront to independent operators of cars and other
 * vehicles, with an email-based Turo sync. Every Fleetwire fact links to Fleetwire's own pages.
 */

const FLEETWIRE_HOME = "https://fleetwire.io/";
const FLEETWIRE_PRICING = "https://fleetwire.io/pricing/";

export const page: SeoPage = {
  slug: "fleetwire-alternative",
  kind: "compare",
  draft: true,
  updated: "2026-12-08",

  title: "Fleetwire Alternative for Car Rental Fleets and Hosts",
  description:
    "Comparing Fleetwire and Drive247? See pricing, your own domain, agreements, Turo sync and renter checks side by side, for small car rental fleets.",
  keywords: [
    "fleetwire alternative",
    "fleetwire pricing",
    "fleetwire vs drive247",
    "car rental booking website software",
    "turo host direct booking software",
    "rental storefront for turo hosts",
  ],

  eyebrow: "Fleetwire alternative",
  h1: "Fleetwire and Drive247, side by side",
  lead: "Both give an independent operator a booking site of their own, with no commission on bookings and a way to bring Turo trips into view. Here is how they compare for a car rental fleet or Turo host.",

  themName: "Fleetwire",
  rows: [
    {
      topic: "Pricing",
      them: {
        title: "Plans by number of vehicles",
        body: "Fleetwire lists Basic at $24 a month billed yearly ($34 monthly) for up to 5 vehicles, Standard at $69 ($89) for up to 15 and Premium at $239 ($279) for up to 150.",
        source: FLEETWIRE_PRICING,
      },
      us: {
        title: "A flat plan sized to your fleet",
        body: "One monthly subscription with 0% commission. Card processing is charged by Stripe at its standard rate.",
      },
    },
    {
      topic: "Your domain",
      them: {
        title: "Custom domain on Premium",
        body: "Fleetwire includes a custom domain and email domain on its Premium plan.",
        source: FLEETWIRE_PRICING,
      },
      us: { title: "Your own booking site", body: "Your brand, on your own domain, with only your cars." },
    },
    {
      topic: "Agreements",
      them: {
        title: "E-sign from Standard up",
        body: "Fleetwire includes e-signed agreements on its Standard and Premium plans.",
        source: FLEETWIRE_PRICING,
      },
      us: {
        title: "E-signed agreements",
        body: "Filled in with the renter, the car and the dates, and signed on the renter's phone before pickup.",
      },
    },
    {
      topic: "Turo",
      them: {
        title: "Sync by forwarding emails",
        body: "Forward your Turo booking emails and Fleetwire blocks those dates on your storefront. Fleetwire says the sync is one-way.",
        source: FLEETWIRE_HOME,
      },
      us: {
        title: "Turo Sync for Chrome",
        body: "Install the extension, sign in and press Sync. Your Turo trips appear in your Drive247 calendar.",
      },
    },
    {
      topic: "Renter checks",
      them: {
        title: "ID and insurance checks",
        body: "Fleetwire verifies licenses through Stripe Identity and renter insurance through Axle, on every plan.",
        source: FLEETWIRE_PRICING,
      },
      us: {
        title: "License and selfie check",
        body: "Each renter's license is compared with a selfie, and you see the result on the rental.",
      },
    },
    {
      topic: "What it covers",
      them: {
        title: "Cars, boats, vans and more",
        body: "Fleetwire serves operators of cars, exotics, camper vans, boats, trailers and golf carts.",
        source: FLEETWIRE_HOME,
      },
      us: { title: "Cars, for small fleets", body: "Built for independent car rental operators and Turo hosts." },
    },
  ],

  sections: [
    {
      heading: "Two ways to go direct",
      body: [
        "Fleetwire and Drive247 both help an independent operator take bookings on their own site instead of paying a marketplace on every trip. Neither takes a commission on bookings.",
        "Fleetwire covers many kinds of rental, from cars to boats. Drive247 is built for cars, with **insurance at checkout, lockbox handover and an AI assistant** in the same portal as your bookings.",
      ],
    },
    {
      heading: "What you get with Drive247",
      points: [
        { title: "Your own booking site", body: "Your brand and your cars, on your own domain." },
        { title: "Paid to your own Stripe", body: "Payments and deposits go to your account. Drive247 takes 0% commission." },
        { title: "Deposits held on the card", body: "Released when the car comes back as it left." },
        { title: "Insurance through Bonzah", body: "Renters can add on-trip cover at checkout." },
        { title: "Lockbox handover", body: "The lockbox code reaches the renter by text or email." },
        { title: "Trax, your AI assistant", body: "Ask about money, cars and bookings in plain words." },
      ],
    },
    {
      heading: "How to choose",
      points: [
        {
          title: "Count your cars",
          body: "Fleetwire prices by the number of vehicles, starting with up to 5. Drive247 is a flat plan sized to your fleet. Compare both for the fleet you plan to run next year.",
        },
        {
          title: "Do you rent more than cars?",
          body: "Fleetwire is set up for boats, trailers and golf carts too. Drive247 is built for cars.",
        },
        {
          title: "How do Turo trips reach you?",
          body: "Fleetwire reads forwarded Turo emails. Drive247's Turo Sync, a Chrome extension, brings them into your calendar when you press Sync.",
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
      q: "How is Drive247 priced compared with Fleetwire?",
      a: "As of Dec 8, 2026, Fleetwire lists plans from $24 a month billed yearly ($34 monthly) for up to 5 vehicles, up to $239 billed yearly ($279 monthly) for up to 150. Drive247 is a flat monthly plan sized to your fleet, with 0% commission. Card processing is charged by Stripe at its standard rate.",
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
    { q: "What about insurance?", a: "You can offer renters on-trip insurance through Bonzah inside Drive247." },
    { q: "Is Drive247 part of Fleetwire?", a: "No. Drive247 is not affiliated with Fleetwire." },
  ],

  closing: {
    heading: "Your cars. Your site. Your renters.",
    body: "Open your own booking site, keep Turo trips in one calendar and take 0% commission on every direct booking.",
  },
  disclaimer: "Drive247 is not affiliated with Fleetwire or Turo.",
  sources: [
    { label: "Fleetwire: pricing", url: FLEETWIRE_PRICING },
    { label: "Fleetwire: home page", url: FLEETWIRE_HOME },
  ],
  src: "fleetwire-alt",
};
