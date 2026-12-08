"use client";

import { useEffect } from "react";
import { rememberSignupSource } from "@/lib/signup-source";
import { withAdParams } from "@/components/turo-alternative/signup-href";
import { FEE_CALC_SRC } from "./signup-href";

/**
 * /turo-fee-calculator's version of CarryAdParams. Renders nothing.
 *
 * 1. Keeps this page's tag (`src=fee-calc`), so a signup started here is credited to it.
 * 2. Adds the ad's `gclid` and utm_* tags to every trial button (`data-fc-cta`). The calculator's
 *    own inputs (cars, price, days, plan) are not ad parameters and are not carried.
 */
export function FeeCalcSource() {
  useEffect(() => {
    rememberSignupSource(FEE_CALC_SRC);
    const search = window.location.search;
    if (!search) return;
    document.querySelectorAll<HTMLAnchorElement>("a[data-fc-cta]").forEach((link) => {
      const href = link.getAttribute("href");
      if (href) link.setAttribute("href", withAdParams(href, search));
    });
  }, []);
  return null;
}
