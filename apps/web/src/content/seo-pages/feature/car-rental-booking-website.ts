import type { SeoPage } from "../types";

/**
 * Feature page: car rental booking website (SEO list item 28a). Also the landing page of the
 * Google Ads ad group "Own booking website". Every claim is listed with its source in the
 * writer's notes (feature-claims.md); keep them in step when the product changes.
 */
export const page: SeoPage = {
  slug: "car-rental-booking-website",
  kind: "feature",
  draft: true,
  updated: "2026-12-08",

  title: "Car Rental Booking Website With 0% Commission",
  description:
    "Your own car rental booking website: renters pick dates, choose a car and pay you directly, with ID checks and e-signed agreements. Free for 14 days.",
  keywords: [
    "car rental booking website",
    "car rental website",
    "car rental website builder",
    "booking website for car rental business",
    "car rental booking system",
    "car rental website with online booking",
    "online booking for car rental",
    "car rental reservation website",
    "direct booking website car rental",
    "turo host booking website",
  ],

  eyebrow: "Car rental booking website",
  h1: "Your own car rental booking website, live the day you sign up",
  lead: "Renters pick their dates, choose a car and pay on your site, under your name. The money goes to your own account, and Drive247 takes 0% commission on your bookings.",

  sections: [
    {
      heading: "A booking site that works as your whole website",
      body: [
        "Your booking site goes live the moment you sign up, with your business name already on it. You edit it yourself from your portal, with **no developer and no waiting.**",
      ],
      points: [
        {
          title: "Your name in the address bar",
          body: "Your business name becomes your web address. When you're ready, connect your own domain from your portal with two DNS records.",
        },
        {
          title: "Three steps to book",
          body: "Dates, car, checkout. Renters see the full price for their exact dates before they pay, so nothing is new at the counter.",
        },
        {
          title: "More than a booking form",
          body: "Pages for your fleet and pricing, promotions, reviews, about and contact come with the site.",
        },
        {
          title: "Your brand throughout",
          body: "Add your logo and brand color in Branding. They carry across the site and your renters' portal.",
        },
      ],
    },
    {
      heading: "Paid to you, not to a marketplace",
      points: [
        {
          title: "Straight to your own account",
          body: "Connect Stripe or Square from your portal. Renters pay by card on your site, and the money lands in your own account.",
        },
        {
          title: "Deposits held, not taken",
          body: "With Stripe, a refundable deposit is held on the renter's card and released when the car comes back as it left.",
        },
        {
          title: "Weekend and holiday rates",
          body: "Set a weekend surcharge once and add your busy holidays. Short bookings that include those days are priced up on their own.",
        },
        {
          title: "Insurance at checkout",
          body: "Turn on Bonzah and renters can add cover for their trip as they book. The policy is kept on the rental.",
        },
      ],
    },
    {
      heading: "Checked and signed before pickup",
      points: [
        {
          title: "License and selfie check",
          body: "Renters photograph their driver's license and take a selfie on their phone. The result is on their record before the keys leave.",
        },
        {
          title: "E-signed agreements",
          body: "Your rental agreement is filled in from the booking and signed on the renter's phone. The signed copy stays on the rental.",
        },
        {
          title: "Your booking rules",
          body: "Set the minimum driver age, how much notice you need, the shortest and longest trip, and the gap between rentals.",
        },
      ],
    },
    {
      heading: "A portal for your renters, in your brand",
      points: [
        {
          title: "Everything in one login",
          body: "Each renter gets their own login on your site, with their rentals, payments, agreements, documents and insurance together.",
        },
        {
          title: "Messages to you",
          body: "Renters message you from their portal, so questions arrive in one place instead of scattered across texts.",
        },
        {
          title: "On their home screen",
          body: "Your renters' portal installs on a phone like an app, with your name on it.",
        },
      ],
    },
  ],

  steps: [
    {
      title: "Start your free trial",
      body: "Name your business. Your name becomes your web address, and your site and portal are built.",
    },
    {
      title: "Connect Stripe or Square",
      body: "So you can take card payments from your first booking.",
    },
    {
      title: "Add your cars",
      body: "Add each car with photos, a daily rate and the trip lengths you offer.",
    },
    {
      title: "Send renters your link",
      body: "They book on your own site. Every new account also gets an onboarding call with our team.",
    },
  ],

  faq: [
    {
      q: "Do I need a web designer?",
      a: "No. Your booking site is ready the day you sign up, with your business name on it. You change the pages, your logo and your colors yourself from your portal.",
    },
    {
      q: "Can I use my own domain?",
      a: "Yes. Connect your own domain from your portal with two DNS records, or start on a Drive247 address and switch later.",
    },
    {
      q: "Does Drive247 take a cut of my bookings?",
      a: "No. You pay one monthly subscription and Drive247 takes 0% commission. Card processing is charged by Stripe or Square at their standard rates.",
    },
    {
      q: "How do renters pay?",
      a: "By card, on your site. Payments go to your own Stripe or Square account, and with Stripe a refundable deposit can be held on the card until the car is back.",
    },
    {
      q: "Will my site bring me bookings like a marketplace?",
      a: "Drive247 is not a marketplace, so bookings don't come from shared listings. Traffic comes from your brand, your repeat renters and any ads you choose to run, all pointed at your own site.",
    },
    {
      q: "Is there a free trial?",
      a: "Yes. You get a 14-day free trial, and an onboarding call with our team to help you set up.",
    },
  ],

  closing: {
    heading: "Open your own booking site today",
    body: "Start your 14-day free trial and your site goes live under your name. One monthly subscription, 0% commission.",
  },

  src: "booking-site",
};
