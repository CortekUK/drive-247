import { ArrowRight } from "lucide-react";
import "@/components/sections/section-cta.css";
import { TURO_ALT_SIGNUP_HREF } from "./signup-href";

/**
 * The page's one call to action, in the landing page's solid pill (section-cta.css). Every copy goes
 * to the same tagged signup; CarryAdParams adds the ad's gclid and utm_* tags once the page loads.
 */
export function TrialButton({ className = "" }: { className?: string }) {
  return (
    <div className={`scta is-light is-center ${className}`.trim()}>
      <a href={TURO_ALT_SIGNUP_HREF} className="scta-solid" data-ta-cta="">
        Start your free trial
        <ArrowRight strokeWidth={2} aria-hidden />
      </a>
    </div>
  );
}
