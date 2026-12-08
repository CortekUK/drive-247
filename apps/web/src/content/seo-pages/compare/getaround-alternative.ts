import type { SeoPage } from "../types";

/**
 * /getaround-alternative (SEO list item 26). Facts checked Dec 8, 2026.
 *
 * Getaround wound down its US business in February 2025 and runs in Europe only, so this page is
 * for US hosts who had cars on Getaround. Every Getaround fact links to Getaround's own pages; the
 * fee and payout rows describe Getaround where it still operates, and say so.
 */

const GETAROUND_US_WIND_DOWN =
  "https://www.sec.gov/Archives/edgar/data/1839608/000095017025018225/getr-ex99_1.htm";
const GETAROUND_PRICING_HELP = "https://getaround.com/help/articles/1453c295ca9b";
const GETAROUND_PAYOUTS_HELP = "https://getaround.com/help/articles/09ecb17aecd9";
const GETAROUND_PROFESSIONALS = "https://getaround.com/professionals";
const GETAROUND_LIST_YOUR_CAR = "https://www.getaround.com/rent-your-car";

export const page: SeoPage = {
  slug: "getaround-alternative",
  kind: "compare",
  draft: true,
  updated: "2026-12-08",

  title: "Getaround Alternative for US Hosts: Your Own Site",
  description:
    "Getaround left the US in 2025. Run your cars on your own booking site instead: payments to your own Stripe, 0% commission. Try Drive247 free for 14 days.",
  keywords: [
    "getaround alternative",
    "getaround alternative for hosts",
    "getaround shut down",
    "getaround closed us",
    "sites like getaround",
    "getaround host replacement",
  ],

  eyebrow: "Getaround alternative",
  h1: "A Getaround alternative for US hosts who want their own booking site",
  lead: "Getaround wound down its US business in February 2025. If your cars were listed there, Drive247 gives you your own booking site, payments straight to your Stripe and 0% commission, so your next renter books with you.",

  themName: "Getaround",
  rows: [
    {
      topic: "In the US",
      them: {
        title: "US business wound down",
        body: "On Feb 11, 2025 Getaround announced the wind-down of its US car-sharing and HyreCar businesses. Its European business continues.",
        source: GETAROUND_US_WIND_DOWN,
      },
      us: {
        title: "Built for US operators",
        body: "A booking site, payments and rental tools for independent US fleets and hosts.",
      },
    },
    {
      topic: "Fees",
      them: {
        title: "A service fee on every rental",
        body: "Where Getaround operates, the renter's base rate is the owner's earnings plus Getaround's service fee, a fixed percentage of that rate.",
        source: GETAROUND_PRICING_HELP,
      },
      us: { title: "0% commission", body: "One monthly subscription, however many trips you run." },
    },
    {
      topic: "Your renters",
      them: {
        title: "Renters come from the platform",
        body: "Getaround finds renters for owners from its own member community.",
        source: GETAROUND_PROFESSIONALS,
      },
      us: {
        title: "The renter is yours",
        body: "The booking, the contact details and the repeat business stay with you.",
      },
    },
    {
      topic: "Payouts",
      them: {
        title: "Paid out weekly or monthly",
        body: "Getaround pays owners by bank transfer on the first business day of the week or month, for rentals that ended at least two days before.",
        source: GETAROUND_PAYOUTS_HELP,
      },
      us: { title: "Paid straight to your Stripe", body: "Payments and deposits go to your own account." },
    },
    {
      topic: "Your brand",
      them: {
        title: "Your car in the Getaround app",
        body: "Renters find cars from private and professional owners in the same app.",
        source: GETAROUND_LIST_YOUR_CAR,
      },
      us: { title: "Your own booking site", body: "Your brand, on your own domain, with only your cars." },
    },
    {
      topic: "Pickup",
      them: {
        title: "Opened with the app",
        body: "With Getaround Connect, the renter does the walkaround and opens the car from the app.",
        source: GETAROUND_LIST_YOUR_CAR,
      },
      us: {
        title: "Lockbox or in person",
        body: "Send the lockbox code by text or email, or hand the keys over yourself.",
      },
    },
  ],

  sections: [
    {
      heading: "If your cars were on Getaround",
      body: [
        "When Getaround left the US, hosts lost the place their bookings came from. A booking site of your own can't be wound down by someone else: **your cars, your prices and your renters stay with you.**",
        "Drive247 sets that site up for you. Your business name is on it from the day you sign up, renters pay on your own web address, and the money goes to your own Stripe account.",
      ],
    },
    {
      heading: "What you get",
      points: [
        { title: "Your own booking site", body: "Your brand and your cars, on your own domain." },
        { title: "Paid to your own Stripe", body: "Payments and deposits go to your account. Drive247 takes 0% commission." },
        { title: "License and selfie check", body: "Each renter's license is compared with a selfie before pickup." },
        { title: "E-signed agreements", body: "Renters sign on their phone, and the signed copy stays on the rental." },
        { title: "Deposits held on the card", body: "Released when the car comes back as it left." },
        { title: "Insurance through Bonzah", body: "Renters can add on-trip cover at checkout." },
      ],
    },
    {
      heading: "Running Turo as well?",
      body: [
        "If some of your cars are on Turo, you can keep them there. Turo Sync, an extension for Google Chrome, brings your Turo trips into your Drive247 calendar, so you see every car's bookings in one place.",
        "Turo fees: up to 30% per trip. Bookings on your own site carry 0% commission.",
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
      title: "Send renters your link.",
      body: "They book on your own site. Every new account also gets an onboarding call with our team.",
    },
  ],

  faq: [
    {
      q: "Is Getaround still running in the US?",
      a: "No. Getaround announced the wind-down of its US business on Feb 11, 2025. Its European business continues.",
    },
    {
      q: "Can I bring my cars over from Getaround?",
      a: "Yes. Drive247 has no connection to Getaround, so you add each car yourself, with photos, a daily rate and the trip lengths you offer.",
    },
    {
      q: "Do renters pay me directly?",
      a: "Yes. Payments and deposits go to your own Stripe account. Drive247 takes 0% commission.",
    },
    {
      q: "What does Drive247 cost?",
      a: "A flat monthly plan sized to your fleet, with 0% commission on your bookings. Card processing is charged by Stripe at its standard rate.",
    },
    { q: "Is there a free trial?", a: "Yes. You get a 14-day free trial, with no setup fee and no contract." },
    {
      q: "What about insurance?",
      a: "You can offer renters on-trip insurance through Bonzah at checkout. Check with your own insurer about cover for the cars themselves.",
    },
    { q: "Is Drive247 part of Getaround?", a: "No. Drive247 is not affiliated with Getaround." },
  ],

  closing: {
    heading: "Your cars. Your site. Your renters.",
    body: "Open your own booking site today, take payments to your own Stripe and keep 0% commission on every booking.",
  },
  disclaimer: "Drive247 is not affiliated with Getaround or Turo.",
  sources: [
    { label: "Getaround, Inc.: wind-down of US business operations (Feb 11, 2025)", url: GETAROUND_US_WIND_DOWN },
    { label: "Getaround help: guide to pricing and owner earnings", url: GETAROUND_PRICING_HELP },
    { label: "Getaround help: understanding payout timeframes", url: GETAROUND_PAYOUTS_HELP },
    { label: "Getaround for professionals", url: GETAROUND_PROFESSIONALS },
    { label: "Getaround: list your car", url: GETAROUND_LIST_YOUR_CAR },
  ],
  src: "getaround-alt",
};
