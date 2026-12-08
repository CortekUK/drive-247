"use client";

import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import "@/components/sections/section-cta.css";
import { rememberSignupSource } from "@/lib/signup-source";
import { withAdParams } from "@/components/turo-alternative/signup-href";
import { seoSignupHref } from "./seo-href";


/** The page's one call to action, in the landing page's solid pill, like /turo-alternative's. */
export function SeoTrialButton({ src, className = "" }: { src: string; className?: string }) {
  return (
    <div className={`scta is-light is-center ${className}`.trim()}>
      <a href={seoSignupHref(src)} className="scta-solid" data-seo-cta="">
        Start your free trial
        <ArrowRight strokeWidth={2} aria-hidden />
      </a>
    </div>
  );
}

/**
 * Once the page has loaded: keep its tag so a signup started from it is credited to it, and add the
 * ad's click ids and utm_* tags to every button (like the Turo page's CarryAdParams). Renders nothing.
 */
export function SeoSourceTag({ src }: { src: string }) {
  useEffect(() => {
    rememberSignupSource(src);
    const search = window.location.search;
    if (!search) return;
    document.querySelectorAll<HTMLAnchorElement>("a[data-seo-cta]").forEach((link) => {
      const href = link.getAttribute("href");
      if (href) link.setAttribute("href", withAdParams(href, search));
    });
  }, [src]);
  return null;
}
