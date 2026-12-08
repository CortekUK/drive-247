import { SIGNUP_START_HREF } from "@/lib/open-signup";

/**
 * The tag on every trial button on /turo-fee-calculator, so signups from the calculator can be told
 * apart from /turo-alternative's (`src=turo-alt`) in PostHog and on the signup lead.
 * Must pass lib/signup-source.ts's cleanSrc: lowercase letters, digits and dashes.
 */
export const FEE_CALC_SRC = "fee-calc";

/** Where the calculator's trial buttons go. Relative, so ray and staging sites keep their own signup. */
export const FEE_CALC_SIGNUP_HREF = `${SIGNUP_START_HREF}&src=${FEE_CALC_SRC}`;
