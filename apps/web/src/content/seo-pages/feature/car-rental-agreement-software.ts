import type { SeoPage } from "../types";

/**
 * Feature page: rental agreements (SEO list item 28c). Every claim is listed with its source in
 * the writer's notes (feature-claims.md); keep them in step when the product changes.
 */
export const page: SeoPage = {
  slug: "car-rental-agreement-software",
  kind: "feature",
  draft: true,
  updated: "2026-12-08",

  title: "Car Rental Agreement Software With E-Signatures",
  description:
    "Send rental agreements filled in from each booking, have renters e-sign on their phone and keep the signed copy on the rental. Free for 14 days.",
  keywords: [
    "car rental agreement software",
    "car rental agreement e signature",
    "e sign car rental agreement",
    "online car rental agreement",
    "digital car rental agreement",
    "car rental contract software",
    "rental car contract app",
    "car rental agreement template",
    "rental agreement software for turo hosts",
  ],

  eyebrow: "Rental agreements",
  h1: "Rental agreements your renters sign on their phone",
  lead: "Write your agreement once. Drive247 fills in the renter, the car and the dates from each booking, sends it for e-signature and keeps the signed copy on the rental.",

  sections: [
    {
      heading: "Write it once, use it on every rental",
      body: [
        "Start from a ready-made agreement and add your own terms. Every rental after that uses the same template, **filled in for you.**",
      ],
      points: [
        {
          title: "Your terms, your template",
          body: "Edit the agreement in your portal: your rules on fuel, mileage, late returns, damage and anything else you need.",
        },
        {
          title: "Filled in from the booking",
          body: "The renter's name and license details, the car's make, model and VIN, the dates, the pickup and return places and the price go in by themselves.",
        },
        {
          title: "No typing at the counter",
          body: "Nothing is copied by hand, so the agreement says exactly what the booking says.",
        },
      ],
    },
    {
      heading: "Signed before the keys leave",
      points: [
        {
          title: "Sent from the rental",
          body: "Send the agreement from the rental in your portal. The renter gets a signing email under your business name.",
        },
        {
          title: "Signed on their phone",
          body: "The renter reads it and signs it on their phone. No printing, no app to download.",
        },
        {
          title: "See where it stands",
          body: "The rental shows the agreement as sent, opened and signed, so you know before pickup whether it's done.",
        },
        {
          title: "The signed copy is kept",
          body: "The signed PDF stays on the rental, and the renter can open their copy in their portal on your site.",
        },
      ],
    },
    {
      heading: "When the rental changes",
      points: [
        {
          title: "Out-of-date agreements are flagged",
          body: "If the rental changes after the agreement went out, the rental tells you the agreement no longer matches it.",
        },
        {
          title: "Send an updated agreement",
          body: "Send an updated agreement with the new terms in one step, or keep the one already signed.",
        },
      ],
    },
    {
      heading: "Part of the same check before pickup",
      points: [
        {
          title: "A verified driver",
          body: "Renters photograph their driver's license and take a selfie, and the result is on their record.",
        },
        {
          title: "A signed agreement",
          body: "Filled in from the booking and signed on the renter's phone.",
        },
        {
          title: "A deposit held on the card",
          body: "With Stripe, the deposit is held, not taken, and released when the car comes back as it left.",
        },
      ],
    },
  ],

  steps: [
    {
      title: "Set up your agreement",
      body: "Start from the ready-made agreement and add your own terms.",
    },
    {
      title: "A booking comes in",
      body: "The agreement is filled in with the renter, the car and the dates.",
    },
    {
      title: "Send it from the rental",
      body: "The renter signs on their phone. You see it go from sent to opened to signed.",
    },
    {
      title: "Hand over the keys",
      body: "The signed copy is already on the rental, and in the renter's portal.",
    },
  ],

  faq: [
    {
      q: "Do renters need an app to sign?",
      a: "No. The renter opens the signing email on their phone, reads the agreement and signs it there.",
    },
    {
      q: "How are agreements signed?",
      a: "By e-signature through BoldSign, which is built into Drive247. You don't need a separate e-signature account.",
    },
    {
      q: "Can I use my own rental terms?",
      a: "Yes. Start from the ready-made agreement and change it to your own terms. It's worth having a lawyer in your state read your terms before you use them.",
    },
    {
      q: "What details are filled in for me?",
      a: "The renter's name, contact and license details, the car, the rental dates and times, the pickup and return places, the price and the deposit, all taken from the booking.",
    },
    {
      q: "What happens if the booking changes after it's signed?",
      a: "The rental shows that the agreement no longer matches. You can send an updated agreement or keep the signed one.",
    },
    {
      q: "Where is the signed agreement kept?",
      a: "On the rental in your portal, and in the renter's own portal on your booking site.",
    },
  ],

  closing: {
    heading: "Stop chasing signatures",
    body: "Start your 14-day free trial, set up your agreement and send your first one from a rental. One monthly subscription, 0% commission.",
  },

  src: "agreements",
};
