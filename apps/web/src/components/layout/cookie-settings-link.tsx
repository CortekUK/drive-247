"use client";

import { openCookieSettings } from "@/lib/privacy-choices";

/** "Cookie settings" in the footer: opens the cookie banner again, to change or withdraw consent. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={openCookieSettings}>
      Cookie settings
    </button>
  );
}
