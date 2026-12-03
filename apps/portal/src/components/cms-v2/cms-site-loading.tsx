"use client";

import { cn } from "@/lib/utils";

/**
 * What the editor shows while the website loads in its frame: a small drawing
 * of the site arriving (a browser window with a car driving in) over a
 * skeleton of the page, so the wait reads as "your site is on its way" rather
 * than a blank box with a spinner.
 *
 * `phone` draws the phone-width skeleton, to match the view the operator chose.
 */
export function CmsSiteLoading({ pageName, phone = false }: { pageName: string; phone?: boolean }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center overflow-hidden bg-muted/30 px-4 pt-10 sm:pt-14">
      <Arrival />
      <p className="mt-5 font-heading text-[17px] font-medium tracking-tight">Bringing your site in</p>
      <p className="mt-1 text-[13px] text-muted-foreground">Getting {pageName} ready to edit</p>

      {/* The page's skeleton, laid out like the real site so nothing jumps when it lands. */}
      <div
        aria-hidden
        className={cn(
          "mt-8 w-full flex-1 overflow-hidden rounded-t-3xl bg-background/80 ring-1 ring-foreground/5",
          phone ? "max-w-[390px]" : "max-w-5xl",
        )}
      >
        <div className="flex items-center justify-between px-6 py-4">
          <span className="h-4 w-24 animate-pulse rounded-full bg-foreground/10" />
          <span className="hidden gap-3 sm:flex">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-3 w-12 animate-pulse rounded-full bg-foreground/[0.07]" />
            ))}
          </span>
          <span className="h-7 w-20 animate-pulse rounded-full bg-foreground/10" />
        </div>
        <div className={cn("grid gap-8 px-6 pt-6", phone ? "" : "sm:grid-cols-2")}>
          <div className="space-y-3">
            <span className="block h-9 w-4/5 animate-pulse rounded-2xl bg-foreground/10" />
            <span className="block h-9 w-3/5 animate-pulse rounded-2xl bg-foreground/10" />
            <span className="mt-5 block h-3 w-full animate-pulse rounded-full bg-foreground/[0.07]" />
            <span className="block h-3 w-4/5 animate-pulse rounded-full bg-foreground/[0.07]" />
            <span className="mt-6 flex gap-2">
              <span className="h-10 w-32 animate-pulse rounded-full bg-primary/15" />
              <span className="h-10 w-28 animate-pulse rounded-full bg-foreground/[0.07]" />
            </span>
          </div>
          {!phone ? <span className="hidden h-52 animate-pulse rounded-3xl bg-foreground/[0.06] sm:block" /> : null}
        </div>
        <span className="mx-6 mt-8 block h-16 animate-pulse rounded-full bg-foreground/[0.06]" />
        <div className={cn("grid gap-4 px-6 pt-8", phone ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-4")}>
          {(phone ? [0] : [0, 1, 2, 3]).map((i) => (
            <span key={i} className="h-40 animate-pulse rounded-3xl bg-foreground/[0.06]" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** A browser window, and a car driving into it. */
function Arrival() {
  return (
    <svg viewBox="0 0 220 120" className="h-[92px] w-auto text-primary" fill="none" aria-hidden>
      <rect x="10" y="8" width="200" height="104" rx="14" className="fill-background stroke-foreground/15" strokeWidth="2" />
      <path d="M10 30 H210" className="stroke-foreground/10" strokeWidth="2" />
      <circle cx="24" cy="19" r="3.5" className="fill-foreground/15" />
      <circle cx="35" cy="19" r="3.5" className="fill-foreground/15" />
      <circle cx="46" cy="19" r="3.5" className="fill-foreground/15" />
      <rect x="62" y="14" width="96" height="10" rx="5" className="fill-foreground/[0.07]" />
      {/* The road. */}
      <path d="M22 96 H198" className="stroke-foreground/15" strokeWidth="2" strokeLinecap="round" strokeDasharray="6 7">
        <animate attributeName="stroke-dashoffset" from="0" to="-26" dur="0.6s" repeatCount="indefinite" />
      </path>
      {/* The car, rolling in and settling. */}
      <g>
        <animateTransform
          attributeName="transform"
          type="translate"
          values="-70 0; 4 0; 0 0; 0 0"
          keyTimes="0; 0.45; 0.6; 1"
          dur="2.4s"
          repeatCount="indefinite"
        />
        <path
          d="M78 88 c0-6 4-9 10-10 l10-11 c3-3 6-4 10-4 h22 c4 0 8 2 11 5 l9 10 c7 1 12 4 12 10 v4 H78 z"
          fill="currentColor"
          opacity="0.9"
        />
        <path d="M101 69 h12 v9 h-20 z M118 69 h12 c2 0 4 1 5 2 l6 7 h-23 z" className="fill-background" opacity="0.85" />
        <circle cx="96" cy="92" r="7" className="fill-foreground/80" />
        <circle cx="96" cy="92" r="2.5" className="fill-background" />
        <circle cx="136" cy="92" r="7" className="fill-foreground/80" />
        <circle cx="136" cy="92" r="2.5" className="fill-background" />
      </g>
      <circle cx="176" cy="52" r="10" className="fill-primary/15">
        <animate attributeName="r" values="8;11;8" dur="2.4s" repeatCount="indefinite" />
      </circle>
      <path d="M171 52 l3.5 3.5 6.5-7" className="stroke-primary" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
