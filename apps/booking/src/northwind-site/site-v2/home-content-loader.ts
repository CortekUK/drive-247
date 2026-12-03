import { completeLines, completeRows, getSection } from "@nw/lib/cms/merge";
import { isEditMode, loadPageSections, resolveTenant } from "@nw/lib/cms/server";
import {
  HOME_CTA,
  HOME_FAQ,
  HOME_FLEET,
  HOME_HERO,
  HOME_NUMBERS,
  HOME_REVIEWS,
  HOME_STEPS,
  WHY_RENT_POINTS,
  type FleetContent,
  type HomeContent,
  type StepContent,
} from "@nw/site-v2/home-content";

/** Server only: reads `next/headers` through the CMS loaders. */

const ids = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && id !== "") : [];

/**
 * The whole home page's copy in one read (`loadPageSections` is cached per
 * request, so the sections that call this again cost nothing).
 */
export async function loadHomeContent(): Promise<HomeContent> {
  const [sections, editing, tenant] = await Promise.all([loadPageSections("home"), isEditMode(), resolveTenant()]);
  const name = tenant?.company_name?.trim() || tenant?.app_name?.trim() || "";

  const rawFleet = (sections.home_fleet ?? {}) as Partial<FleetContent>;
  const fleet = getSection(sections, "home_fleet", HOME_FLEET);

  const whyRent = getSection(sections, "why_rent", {
    hidden: false,
    title: name ? `Why rent from ${name}` : "Why rent from us",
    subtitle: "Everything you need to rent a car, done from your phone.",
    points: WHY_RENT_POINTS,
  });

  const steps = getSection(sections, "home_steps", HOME_STEPS);
  const storedSteps = (sections.home_steps as { steps?: unknown } | undefined)?.steps;

  const cta = getSection(sections, "home_cta_v2", HOME_CTA);

  return {
    editing,
    hero: getSection(sections, "home_hero_v2", HOME_HERO),
    fleet: {
      ...fleet,
      // Lists of ids are written whole by the editor; an empty list is a real
      // value here ("nothing hidden"), not "unset".
      car_order: ids(rawFleet.car_order),
      hidden_cars: ids(rawFleet.hidden_cars),
    },
    whyRent: {
      ...whyRent,
      // Always the four points the four pictures belong to.
      points: completeRows(whyRent.points, WHY_RENT_POINTS).slice(0, WHY_RENT_POINTS.length),
    },
    numbers: getSection(sections, "home_numbers", HOME_NUMBERS),
    steps: {
      ...steps,
      steps: HOME_STEPS.steps.map((fallback, index) => {
        const row = (Array.isArray(storedSteps) ? storedSteps[index] : null) as Partial<StepContent> | null;
        const merged = completeRows([row ?? {}], [fallback])[0];
        return { ...merged, details: completeLines(row?.details ?? fallback.details, fallback.details).slice(0, 2) };
      }),
    },
    reviews: getSection(sections, "testimonials_header", HOME_REVIEWS),
    faq: getSection(sections, "faq_header", HOME_FAQ),
    cta: {
      ...cta,
      // Written whole by the editor's add/remove, so an empty list means "none".
      trust_points: Array.isArray((sections.home_cta_v2 as { trust_points?: unknown } | undefined)?.trust_points)
        ? cta.trust_points.filter((point) => typeof point === "string")
        : HOME_CTA.trust_points,
    },
  };
}

