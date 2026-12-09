import type { SeoPage } from "../types";

/**
 * Feature page: car rental software for small fleets (SEO list item 28b). Also the landing page
 * of the Google Ads ad group "Small fleet software". Every claim is listed with its source in the
 * writer's notes (feature-claims.md); keep them in step when the product changes.
 */
export const page: SeoPage = {
  slug: "car-rental-software-small-fleets",
  kind: "feature",
  draft: true,
  updated: "2026-12-08",

  title: "Car Rental Software for Small Fleets",
  description:
    "Run a small rental fleet from one place: your own booking site, one calendar, card payments, ID checks and e-signed agreements. 14-day free trial.",
  keywords: [
    "car rental software for small business",
    "small fleet rental software",
    "car rental software small fleet",
    "car rental management software",
    "car rental business software",
    "software for small car rental company",
    "rental car management system",
    "car rental fleet management software",
    "car rental app for small business",
    "software for turo hosts",
  ],

  eyebrow: "Small fleet software",
  h1: "Car rental software built for small fleets",
  lead: "Bookings, payments, ID checks, agreements and your cars in one place, with your own booking site included. Run it from your laptop or your phone, with 0% commission on your bookings.",

  sections: [
    {
      heading: "Every rental, start to finish, in one place",
      body: [
        "Customers, cars, availability, agreements and money all sit in one portal. Log in, see how the business is doing, and **get straight to what needs you.**",
      ],
      points: [
        {
          title: "One calendar for the fleet",
          body: "Every car on one timeline. See what goes out, what comes back and which days are still free, and never double-book a car.",
        },
        {
          title: "Your own booking site",
          body: "Renters pick their dates, choose a car and pay under your name, on your own web address.",
        },
        {
          title: "Payments and deposits",
          body: "Renters pay by card into your own Stripe or Square account. With Stripe, deposits are held on the card and released when the car is back.",
        },
        {
          title: "Checked before pickup",
          body: "A license and selfie check and an e-signed agreement on every rental, done on the renter's phone before the keys leave.",
        },
      ],
    },
    {
      heading: "Made for a small team",
      points: [
        {
          title: "Logins for your staff",
          body: "Each person gets their own login and role. Give a manager access tab by tab, as viewer or editor.",
        },
        {
          title: "Run it from your phone",
          body: "Your portal installs on a phone like an app, so bookings, returns and payments go where you go.",
        },
        {
          title: "Every renter in one thread",
          body: "Chat, SMS and email with each renter in one conversation, with the whole history in one place.",
        },
        {
          title: "Key handover without meeting",
          body: "Use a lockbox and the renter is sent the code and where to find the box by email or SMS.",
        },
      ],
    },
    {
      heading: "Know which cars make you money",
      points: [
        {
          title: "Insights for every car",
          body: "See what each car took in and what it cost to run, and spot the cars sitting idle.",
        },
        {
          title: "Where the money went",
          body: "A month split into what you took, what you gave back, what was never yours, what you spent and what you kept, plus what renters still owe.",
        },
        {
          title: "Ask Trax",
          body: "Trax, the assistant in your portal, answers questions like \"who still owes me money this month?\" from your own records.",
        },
        {
          title: "Rates that follow demand",
          body: "Add a weekend surcharge and your busy holidays once. Give any car its own price or leave it out of a rule.",
        },
      ],
    },
  ],

  steps: [
    {
      title: "Start your free trial",
      body: "Name your business. Your portal and booking site are built the same day.",
    },
    {
      title: "Connect your payments",
      body: "Connect Stripe or Square so renters' card payments go straight to your own account.",
    },
    {
      title: "Add your cars",
      body: "Add each car with photos, a daily rate and the trip lengths you offer.",
    },
    {
      title: "Take your first booking",
      body: "Send renters your link. Every new account also gets an onboarding call with our team.",
    },
  ],

  faq: [
    {
      q: "Is Drive247 only for Turo hosts?",
      a: "No. Drive247 is built for independent rental operators, whether you list on Turo today, take bookings through social media, manage rentals by hand or already have a website.",
    },
    {
      q: "What does Drive247 cost?",
      a: "One monthly subscription, with 0% commission on your bookings. Card processing is charged by Stripe or Square at their standard rates. You can try it free for 14 days.",
    },
    {
      q: "Can my staff use it too?",
      a: "Yes. Each person gets their own login and role, and you can give a manager access tab by tab.",
    },
    {
      q: "Can I run my rentals from my phone?",
      a: "Yes. The portal installs on your phone like an app, and your renters' portal installs on theirs with your name on it.",
    },
    {
      q: "Do renters pay me directly?",
      a: "Yes. Renters pay by card on your booking site, and the money goes to your own Stripe or Square account.",
    },
    {
      q: "Will someone help me set up?",
      a: "Yes. Every new account gets a free onboarding call with our team. Bring your fleet and your first booking, and we'll go through it together.",
    },
  ],

  closing: {
    heading: "Run your fleet from one place",
    body: "Start your 14-day free trial and your booking site and portal are ready the same day. One monthly subscription, 0% commission.",
  },

  disclaimer: "Drive247 is not affiliated with Turo.",

  src: "small-fleet",
};
