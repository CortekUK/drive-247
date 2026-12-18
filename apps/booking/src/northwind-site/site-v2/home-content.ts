/**
 * Every word on the v2 home page, with the design's own copy as the default.
 *
 * Each block is one `home / <section_key>` row, edited in place from the
 * portal. A field the operator never touched (or cleared) falls back to the
 * copy here, so an untouched page looks exactly as it was designed.
 *
 * Every section has a `hidden` flag the editor's "Hide section" handle writes.
 * A hidden section is left out of the public page; in the editor it stays,
 * faded, so it can be shown again.
 *
 * Plain data, safe to import from client components. The server read is
 * `loadHomeContent` in `home-content-loader.ts`.
 *
 * The pictures are not here on purpose: the illustrations belong to the
 * design and are not the operator's to change (yet).
 */

export type HeroContent = {
  headline_lead: string;
  /** The underlined word. */
  headline_highlight: string;
  headline_tail: string;
  subheading: string;
  primary_button: string;
  secondary_button: string;
  search_button: string;
  pickup_label: string;
  dropoff_label: string;
  /** Icon picks for the search bar. Blank keeps the design's own icon. */
  pickup_icon: string;
  dropoff_icon: string;
  pickup_date_icon: string;
  return_date_icon: string;
};

export type FleetContent = {
  hidden: boolean;
  title: string;
  subtitle: string;
  per_day_title: string;
  per_day_body: string;
  per_day_button: string;
  /** Car ids, first to last. Cars not listed follow in the fleet's own order. */
  car_order: string[];
  /** Car ids left off the home row. */
  hidden_cars: string[];
};

export type WhyRentContent = {
  hidden: boolean;
  title: string;
  subtitle: string;
  points: { title: string; body: string }[];
};

export type NumberKey = "cars" | "from" | "rating" | "years";
export type NumberOverride = { value: string; label: string; hidden: boolean };
export type NumbersContent = { hidden: boolean } & Record<NumberKey, NumberOverride>;

export type StepContent = { title: string; body: string; details: string[]; need: string; need_icon: string };
export type StepsContent = {
  hidden: boolean;
  title: string;
  subtitle: string;
  button: string;
  steps: StepContent[];
};

export type ReviewsContent = { hidden: boolean; title: string; subtitle: string };

export type SiteFaqOverride = { question: string; answer: string; hidden: boolean };
export type FaqContent = {
  hidden: boolean;
  title: string;
  subtitle: string;
  /** Edits to the site's own built-in answers, by their id (`site-need`…). */
  site: Record<string, SiteFaqOverride>;
};

export type CtaContent = {
  hidden: boolean;
  title: string;
  description: string;
  button: string;
  trust_points: string[];
};

export const HOME_HERO: HeroContent = {
  headline_lead: "Your car is",
  headline_highlight: "ready",
  headline_tail: "when you are.",
  subheading: "Pick a car, choose your dates and pay online. We'll have it clean and waiting for you.",
  primary_button: "Choose your dates",
  secondary_button: "See all cars",
  search_button: "Find a car",
  pickup_label: "Pick-up location",
  dropoff_label: "Drop-off location",
  pickup_icon: "",
  dropoff_icon: "",
  pickup_date_icon: "",
  return_date_icon: "",
};

export const HOME_FLEET: FleetContent = {
  hidden: false,
  title: "Ready to drive",
  subtitle: "Swipe through our cars. Tap one to book it.",
  per_day_title: "Prices are per day",
  per_day_body: "Add your dates in the search above and we'll show you the total for your trip.",
  per_day_button: "Add dates",
  car_order: [],
  hidden_cars: [],
};

export const WHY_RENT_POINTS: WhyRentContent["points"] = [
  {
    title: "Book in a few taps, day or night",
    body: "No phone calls and no queue. Pick a car and your dates, see the total and book, at any hour.",
  },
  {
    title: "The price you see is the price you pay",
    body: "Your total, with every fee in it, is on screen before you pay. Nothing is added at the counter.",
  },
  {
    title: "Paperwork done before you arrive",
    body: "Check your license and sign your rental agreement from your phone, so collecting the car takes minutes.",
  },
  {
    title: "Your rental in your pocket",
    body: "Your booking, payments, agreement and messages to us are all in your account, whenever you need them.",
  },
];

const BLANK_NUMBER: NumberOverride = { value: "", label: "", hidden: false };

export const HOME_NUMBERS: NumbersContent = {
  hidden: false,
  cars: BLANK_NUMBER,
  from: BLANK_NUMBER,
  rating: BLANK_NUMBER,
  years: BLANK_NUMBER,
};

/**
 * The steps as the booking really goes (19 Dec 2026): three to book, then the
 * license, cover and agreement from the phone. The pictures in `home-steps.tsx`
 * follow this order.
 */
export const HOME_STEPS: StepsContent = {
  hidden: false,
  title: "How renting works",
  subtitle: "Three steps to book, two more from your phone, then you collect your keys.",
  button: "Start booking",
  steps: [
    {
      title: "Choose your dates and place",
      body: "Tell us when you need the car and where you'd like to collect it.",
      details: ["You only see cars that are free on your dates", "Your total updates as you pick"],
      need: "",
      need_icon: "",
    },
    {
      title: "Pick your car",
      body: "Every car shows its real price for your dates, so you can compare them fairly.",
      details: ["Narrow it down by type, like SUV or Economy", "Mileage included is on every car"],
      need: "",
      need_icon: "",
    },
    {
      title: "Pay online",
      body: "Add your name and email, pay by card, and confirm your email with a code.",
      details: ["Any deposit is shown on its own line", "The car is yours as soon as you pay"],
      need: "A card in your name",
      need_icon: "",
    },
    {
      title: "Check your license",
      body: "Take a photo of your driver’s license and one of yourself. It takes about two minutes.",
      details: ["Done on your phone, before you arrive", "The name must match the card you paid with"],
      need: "Your driver’s license",
      need_icon: "",
    },
    {
      title: "Add cover and sign",
      body: "Show your own insurance or add cover, then sign your rental agreement on your phone.",
      details: ["Sign with your finger, on screen", "Your copy stays in your account"],
      need: "",
      need_icon: "",
    },
    {
      title: "Collect your keys",
      body: "Come to the place you chose at the time you chose. Your car is clean and waiting.",
      details: ["Bring the license and card you booked with", "Message us from your account if plans change"],
      need: "",
      need_icon: "",
    },
  ],
};

export const HOME_REVIEWS: ReviewsContent = {
  hidden: false,
  title: "What our customers say",
  subtitle: "In their own words.",
};

export const HOME_FAQ: FaqContent = {
  hidden: false,
  title: "Good to know before you book",
  subtitle: "Quick answers about booking, paying and collecting your car.",
  site: {},
};

export const HOME_CTA: CtaContent = {
  hidden: false,
  title: "Ready to book your car?",
  description: "Pick your dates and see which cars are ready, with the full price for your trip.",
  button: "Choose your dates",
  trust_points: [],
};

export type HomeContent = {
  editing: boolean;
  hero: HeroContent;
  fleet: FleetContent;
  whyRent: WhyRentContent;
  numbers: NumbersContent;
  steps: StepsContent;
  reviews: ReviewsContent;
  faq: FaqContent;
  cta: CtaContent;
};

/** Is this part on the page? Hidden parts stay in the editor, faded. */
export const shows = (content: { hidden?: boolean }, editing: boolean) => editing || !content.hidden;
