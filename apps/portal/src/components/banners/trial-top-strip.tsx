"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { BannerStack } from "./banner-stack";
import { useNoCardTrialBanner } from "./sources/no-card-trial-banner";
import { useTrialCountdownBanner } from "./sources/trial-countdown-banner";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The free-trial strip on v2: across the very top of the page, end to end,
 * above the sidebar and the search bar (Ghulam, 21 Dec 2026). It used to sit in
 * the banner row under the search bar. The words, the button and the closing
 * rules are the same two sources as before; only the place is new. On v1 they
 * stay in the banner row (use-app-banners.ts).
 *
 * It takes the slot the "Drive247 V2 is here" strip uses on v1 and makes room
 * the same way: a spacer, plus `html[data-v2-strip]` + `--v2-strip-h`, which
 * global.css uses to move the sidebar, the page and a system announcement bar
 * down. The two strips never meet: that one is v1 only, this one v2 only.
 */
export function TrialTopStrip() {
  const noCard = useNoCardTrialBanner();
  const trial = useTrialCountdownBanner();
  const banners = noCard.length ? noCard : trial;

  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const has = banners.length > 0;

  useIsomorphicLayoutEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    const clear = () => {
      root.removeAttribute("data-v2-strip");
      root.style.removeProperty("--v2-strip-h");
    };
    if (!has || !el) {
      setHeight(0);
      return;
    }
    // Empty while it is closed for the day or hidden on this page: 0, no room taken.
    const publish = () => {
      const measured = Math.ceil(el.getBoundingClientRect().height);
      setHeight(measured);
      if (measured > 0) {
        root.setAttribute("data-v2-strip", "");
        root.style.setProperty("--v2-strip-h", `${measured}px`);
      } else clear();
    };
    publish();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(publish);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      clear();
    };
  }, [has]);

  if (!has) return null;
  return (
    <>
      <div aria-hidden="true" style={{ height }} />
      {/* The strip's own tint is see-through, so it needs a ground of its own. */}
      {/* On a phone it touches the header, so it is the stronger purple of the two:
          it is there to be noticed (Ghulam, 23 Dec). */}
      <div
        ref={ref}
        data-trial-top-strip=""
        className="fixed inset-x-0 top-0 z-[45] bg-background max-sm:[&_[data-severity=info]]:bg-primary/[0.34]"
      >
        <BannerStack banners={banners} scope="app" />
      </div>
    </>
  );
}
