"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  OPEN_COOKIE_SETTINGS_EVENT,
  privacyState,
  setConsent,
} from "@/lib/privacy-choices";

/**
 * The cookie banner (privacy policy, section 5: "Visitors in the UK and EU are asked for consent
 * before analytics and advertising cookies are used"). Shown to a UK/EU visitor who has not answered
 * yet, and to anyone who clicks "Cookie settings" in the footer.
 *
 * Accept and Reject are the same size and weight: rejecting must be as easy as accepting. Accept
 * starts the tags at once (lib/privacy-choices.ts). Rejecting after an earlier Accept reloads the
 * page, because a tag that already started cannot be stopped from inside it.
 */
export function CookieBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const state = privacyState();
    if (state.consentRegion && state.consent === null) setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  if (!open) return null;

  const answer = (choice: "granted" | "denied") => {
    const before = privacyState();
    setConsent(choice);
    setOpen(false);
    if (choice === "denied" && (before.analytics || before.ads)) window.location.reload();
  };

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie choices"
      className="fixed inset-x-3 bottom-3 z-[90] mx-auto max-w-xl rounded-xl border border-border bg-background p-4 text-foreground shadow-lg sm:bottom-5 sm:p-5"
    >
      <p className="text-sm leading-relaxed">
        We use cookies to understand how the site is used and to measure our ads on Meta and Google.
        Accept to allow them, or reject to keep only the cookies the site needs to work.{" "}
        <a href="/privacy#cookies" className="underline underline-offset-2">
          Privacy Policy
        </a>
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => answer("denied")}>
          Reject
        </Button>
        <Button variant="outline" onClick={() => answer("granted")}>
          Accept
        </Button>
      </div>
    </div>
  );
}
