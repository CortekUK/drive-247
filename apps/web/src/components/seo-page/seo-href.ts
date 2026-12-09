import { SIGNUP_START_HREF } from "@/lib/open-signup";

/** The signup, tagged with a search page's own `src` (e.g. "getaround-alt"). Relative, so test sites keep their own. */
export function seoSignupHref(src: string): string {
  return `${SIGNUP_START_HREF}&src=${encodeURIComponent(src)}`;
}
