import type { SeoPage } from "../types";

/**
 * Feature page: renter ID verification (SEO list item 28d). Describes the license-and-selfie
 * check every self-serve operator has today (create-ai-verification-session and
 * process-ai-verification). The paid premium checks of feat-003 are NOT live and are left out on
 * purpose. Every claim is listed with its source in the writer's notes (feature-claims.md).
 */
export const page: SeoPage = {
  slug: "renter-id-verification",
  kind: "feature",
  draft: true,
  updated: "2026-12-08",

  title: "Renter ID Verification for Car Rentals",
  description:
    "Check renters before pickup: they photograph their driver's license and take a selfie on their phone, and the result lands on their record. Try it free.",
  keywords: [
    "renter id verification",
    "car rental id verification",
    "driver license verification for car rental",
    "verify renter identity",
    "driver's license and selfie verification",
    "rental customer identity verification",
    "driver verification car rental",
    "id verification for turo hosts",
    "how to verify a renter's driver's license",
  ],

  eyebrow: "ID verification",
  h1: "Know who is driving before you hand over the keys",
  lead: "Every renter photographs their driver's license and takes a selfie on their own phone. Drive247 reads the license, compares their face with the license photo and puts the result on the renter's record before pickup.",

  sections: [
    {
      heading: "What your renter does",
      body: ["The whole check happens on the renter's own phone, before they arrive. **There is nothing to judge by eye at the curb.**"],
      points: [
        {
          title: "Opens the link",
          body: "You send a verification link by email, or the renter scans a QR code from your booking site. No app to download.",
        },
        {
          title: "Photographs their license",
          body: "The front and the back, with their phone's camera.",
        },
        {
          title: "Takes a selfie",
          body: "Their face is compared with the photo on the license.",
        },
        {
          title: "Done in a couple of minutes",
          body: "The result arrives on their record on its own. Nobody has to wait at the counter.",
        },
      ],
    },
    {
      heading: "What you see",
      points: [
        {
          title: "A clear result",
          body: "Verified, in review or declined, on the renter's record and on their rental.",
        },
        {
          title: "The details from the license",
          body: "The name, date of birth, license number and expiry date read from the license, next to the photos and the selfie.",
        },
        {
          title: "A new link when needed",
          body: "If a check needs another try, send the renter a new verification link from their rental.",
        },
      ],
    },
    {
      heading: "Your rules for who drives",
      points: [
        {
          title: "Verified before pickup",
          body: "By default a renter needs a verified ID before they collect a car, and your booking site tells them so.",
        },
        {
          title: "Minimum driver age",
          body: "Set the youngest age you rent to in your settings.",
        },
        {
          title: "The ID you accept",
          body: "Choose the ID document renters verify with in your settings.",
        },
        {
          title: "Exceptions on the record",
          body: "If you check an ID in person, a head admin can allow rentals without the online check. Staff must type a reason, which is saved on the rental and in your audit log.",
        },
      ],
    },
    {
      heading: "Keep refused renters out",
      points: [
        {
          title: "Your own blacklist",
          body: "Add the license, ID or passport numbers and email addresses you won't rent to.",
        },
        {
          title: "Caught at the check",
          body: "If a renter verifies with a license number on your blacklist, the check is declined and the renter is blocked.",
        },
        {
          title: "Undo it when you choose",
          body: "Unblock a renter or remove a number from the list at any time.",
        },
      ],
    },
    {
      heading: "Extra drivers verify too",
      points: [
        {
          title: "Named by the renter",
          body: "A renter can add one extra driver to a pending rental from their portal on your site.",
        },
        {
          title: "Checked the same way",
          body: "The extra driver gets their own link and verifies their own license and selfie.",
        },
        {
          title: "The name must match",
          body: "The name on the license has to match the name the renter gave, and the license must not be expired.",
        },
      ],
    },
  ],

  steps: [
    {
      title: "The verification link goes out",
      body: "By email, or as a QR code on your booking site. The renter uses their own phone.",
    },
    {
      title: "License and selfie",
      body: "The renter photographs the front and back of their license, then takes a selfie.",
    },
    {
      title: "The result is on the record",
      body: "Verified, in review or declined, with the photos and the details read from the license.",
    },
    {
      title: "The keys leave",
      body: "With a verified driver, a signed agreement and the deposit held, the handover is a greeting and a walk around the car.",
    },
  ],

  faq: [
    {
      q: "Does the renter need to download an app?",
      a: "No. They open a link or scan a QR code and do the check in their phone's browser.",
    },
    {
      q: "How long does the check take?",
      a: "A couple of minutes for the renter: photos of the front and back of their license, then a selfie.",
    },
    {
      q: "What happens if the check can't decide?",
      a: "The renter's record shows the check as in review. You can look at the photos and the details read from the license, and send a new link if they need to try again.",
    },
    {
      q: "Can I rent to someone without an online check?",
      a: "Only if a head admin switches that on. Staff then type a reason for each rental, and it is saved on the rental and in your audit log.",
    },
    {
      q: "Can I stop someone I've refused from booking again?",
      a: "Yes. Add their license number or email to your blacklist. A check with a license number on the list is declined and the renter is blocked.",
    },
    {
      q: "Do additional drivers have to verify?",
      a: "A renter can name one extra driver on a pending rental. That driver verifies their own license and selfie, and the name on the license must match the name given.",
    },
  ],

  closing: {
    heading: "Check every renter, the same way, every time",
    body: "Start your 14-day free trial and verify your next renter before pickup. One monthly subscription, 0% commission.",
  },

  src: "id-check",
};
