"use client";

import { useEffect } from "react";
import { rememberSignupSource, TURO_ALT_SRC } from "@/lib/signup-source";
import { withAdParams } from "./signup-href";

/**
 * Two jobs on /turo-alternative, once the page has loaded. Renders nothing.
 *
 * 1. Keep this page's tag (`src=turo-alt`), so a signup started from it is credited to it even when
 *    the visitor finishes it later, in another tab, or through a plan card.
 * 2. Add the ad's `gclid` and utm_* tags to every button (`data-ta-cta`), so they reach the signup's
 *    address as well as the cookies (lib/signup-source.ts, lib/meta-tracking.ts).
 */
export function CarryAdParams() {
  useEffect(() => {
    rememberSignupSource(TURO_ALT_SRC);
    const search = window.location.search;
    if (!search) return;
    document.querySelectorAll<HTMLAnchorElement>("a[data-ta-cta]").forEach((link) => {
      const href = link.getAttribute("href");
      if (href) link.setAttribute("href", withAdParams(href, search));
    });
  }, []);
  return null;
}
