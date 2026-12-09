import { ArrowRight } from "lucide-react";
import "@/components/sections/section-cta.css";
import { FEE_CALC_SIGNUP_HREF } from "./signup-href";

/**
 * The calculator page's call to action: the same solid pill as /turo-alternative's TrialButton
 * (components/turo-alternative/trial-button.tsx), going to the signup tagged `src=fee-calc`.
 * FeeCalcSource adds the ad's gclid and utm_* tags to it once the page loads (`data-fc-cta`).
 */
export function FeeCalcTrialButton({ className = "" }: { className?: string }) {
  return (
    <div className={`scta is-light is-center ${className}`.trim()}>
      <a href={FEE_CALC_SIGNUP_HREF} className="scta-solid" data-fc-cta="">
        Start your free trial
        <ArrowRight strokeWidth={2} aria-hidden />
      </a>
    </div>
  );
}
