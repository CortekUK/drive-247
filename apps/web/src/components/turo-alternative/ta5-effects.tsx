"use client";

import { useEffect } from "react";
import { rememberSignupSource, TURO_ALT_SRC } from "@/lib/signup-source";
import { withAdParams } from "./signup-href";

/**
 * The v5 page's script (Neema's handover, 11 Dec 2026), once the page has loaded. Renders nothing.
 *
 * 1. Signup tags (note 5). The page's tag is kept (`src=turo-alt`), and every signup link gets the
 *    ad's utm_*, gclid, gbraid, wbraid and fbclid; each button's own position is already in its
 *    link (`src=turo-alt-hero` and so on, signup-href.ts).
 * 2. The hero comparison plays once on load (note 10): each bar's fee grows to its share and the
 *    "you keep" figure counts down from the trip's price to what is kept.
 * 3. The calendar plays Turo Sync once, when it comes into view.
 * 4. The phone's sticky trial bar (at the top of the screen: Safari's toolbar covers the bottom,
 *    Neema 11 Dec) shows once the hero's buttons are scrolled past, and hides again at the
 *    closing section and the footer.
 *
 * Every motion stays still under prefers-reduced-motion: the page then shows the end state.
 */
export function Ta5Effects() {
  useEffect(() => {
    const cleanups: (() => void)[] = [];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // 1. Signup tags.
    rememberSignupSource(TURO_ALT_SRC);
    const tag = (link: HTMLAnchorElement) => {
      const href = link.getAttribute("href");
      if (href && window.location.search) link.setAttribute("href", withAdParams(href, window.location.search));
    };
    const LINKS = "a[data-cta], a[data-ta-cta]";
    document.querySelectorAll<HTMLAnchorElement>(LINKS).forEach(tag);
    // Again at the click, for links React drew after the first pass (the plan table's buttons).
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(LINKS);
      if (link) tag(link);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    cleanups.push(() => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    });

    // 2. The hero comparison.
    const trip = document.getElementById("trip");
    if (trip) {
      const bars = trip.querySelectorAll<HTMLElement>(".bar i[data-w]");
      const kept = trip.querySelectorAll<HTMLElement>(".kept b[data-to]");
      if (reduce) {
        bars.forEach((bar) => (bar.style.width = `${bar.dataset.w}%`));
      } else {
        const raf = requestAnimationFrame(() => bars.forEach((bar) => (bar.style.width = `${bar.dataset.w}%`)));
        cleanups.push(() => cancelAnimationFrame(raf));
        // In step with the bars: 1.2s after a 0.3s pause, easing out.
        const start = performance.now() + 300;
        let frame = 0;
        const run = (now: number) => {
          const k = Math.min(1, Math.max(0, (now - start) / 1200));
          const eased = 1 - Math.pow(1 - k, 3);
          kept.forEach((b) => {
            const from = Number(b.dataset.from);
            const to = Number(b.dataset.to);
            b.textContent = `$${Math.round(from + (to - from) * eased).toLocaleString("en-US")}`;
          });
          if (k < 1) frame = requestAnimationFrame(run);
        };
        frame = requestAnimationFrame(run);
        cleanups.push(() => {
          cancelAnimationFrame(frame);
          kept.forEach((b) => (b.textContent = `$${Number(b.dataset.to).toLocaleString("en-US")}`));
        });
      }
    }

    // 3. The calendar's Turo Sync.
    const cal = document.getElementById("calframe");
    if (cal && !reduce && "IntersectionObserver" in window) {
      cal.classList.add("anim");
      const timers: number[] = [];
      const play = () => {
        const bookings = cal.querySelectorAll(".bk");
        const feed = cal.querySelectorAll(".feed li");
        bookings.forEach((bk, i) => timers.push(window.setTimeout(() => bk.classList.add("in"), 500 + i * 110)));
        const feedStart = 500 + bookings.length * 110 + 250;
        feed.forEach((li, i) => timers.push(window.setTimeout(() => li.classList.add("in"), feedStart + i * 260)));
        timers.push(window.setTimeout(() => cal.classList.add("synced"), feedStart + feed.length * 260 + 200));
      };
      const io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          io.disconnect();
          play();
        },
        { threshold: 0.35 },
      );
      io.observe(cal);
      cleanups.push(() => {
        io.disconnect();
        timers.forEach((t) => window.clearTimeout(t));
        cal.classList.remove("anim", "synced");
        cal.querySelectorAll(".in").forEach((el) => el.classList.remove("in"));
      });
    }

    // 4. The phone's sticky bar.
    const bar = document.getElementById("mbar");
    const heroButtons = document.querySelector(".ta5 .hero .ctas");
    if (bar && heroButtons && "IntersectionObserver" in window) {
      let pastHero = false;
      const ends = new Set<Element>();
      const update = () => {
        const show = pastHero && ends.size === 0;
        bar.classList.toggle("show", show);
        bar.inert = !show;
      };
      update();
      const heroIo = new IntersectionObserver(([entry]) => {
        pastHero = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        update();
      });
      heroIo.observe(heroButtons);
      const endIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => (entry.isIntersecting ? ends.add(entry.target) : ends.delete(entry.target)));
        update();
      });
      document.querySelectorAll(".ta5 .final, footer").forEach((el) => endIo.observe(el));
      cleanups.push(() => {
        heroIo.disconnect();
        endIo.disconnect();
      });
    }

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return null;
}
