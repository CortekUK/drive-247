"use client";

import { usePortalExperience } from "@/lib/v2-context";
import "./logo-loader.css";

/** Every copy turns in step, so one screen handing over to the next does not
 *  make the ring jump back to its start. */
function keepInStep(el: HTMLDivElement | null) {
  el?.getAnimations?.({ subtree: true }).forEach((a) => {
    a.startTime = 0;
  });
}

/**
 * The full-screen wait on the way into the portal: the signup's own logo loader
 * on the same light purple, so signing up and arriving read as one screen
 * (Ghulam, 22 Dec). Shown while the company loads, while sign-in is checked, and
 * before the dashboard's first paint on a device that has not opened it before.
 */
export function LogoLoader() {
  // A company still on v1, on its v2 link, never wears our mark (company-mark.tsx).
  const { v2Link } = usePortalExperience();
  return (
    <div
      role="status"
      className="fixed inset-0 flex flex-col items-center justify-center gap-5 overflow-hidden bg-background bg-app-gradient text-center"
    >
      {/* The signup wash's two soft blobs (apps/web SignupWash), for the same purple. */}
      <div aria-hidden className="pointer-events-none absolute -right-48 -top-48 size-[44rem] rounded-full bg-[hsl(var(--v2-wash)/0.08)] blur-[130px]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-48 size-[44rem] rounded-full bg-[hsl(var(--chart-3)/0.07)] blur-[130px]" />
      <div aria-hidden ref={keepInStep} className="logo-loader">
        <span className="logo-loader-ring" />
        {v2Link ? null : (
          <span className="logo-loader-mark">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/apple-touch-icon.png" alt="" width={180} height={180} />
          </span>
        )}
      </div>
      <p className="relative text-[15px] text-muted-foreground">Opening your portal…</p>
    </div>
  );
}
