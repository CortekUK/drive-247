"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  PRIVACY_CHANGED_EVENT,
  openCookieSettings,
  privacyState,
  setAdOptOut,
  type PrivacyState,
} from "@/lib/privacy-choices";

/**
 * The opt-out control on /do-not-sell. Reads the choice after the page loads (it lives in a cookie
 * and in the browser's Global Privacy Control setting), so the server render shows nothing here.
 */
export function DoNotSellChoice() {
  const [state, setState] = useState<PrivacyState | null>(null);

  useEffect(() => {
    const read = () => setState(privacyState());
    read();
    window.addEventListener(PRIVACY_CHANGED_EVENT, read);
    return () => window.removeEventListener(PRIVACY_CHANGED_EVENT, read);
  }, []);

  if (!state) return <div className="not-prose min-h-24" aria-hidden />;

  return (
    <div className="not-prose rounded-xl border border-border p-5">
      {state.gpc ? (
        <p className="text-sm leading-relaxed">
          <strong>You are opted out.</strong> Your browser sends Global Privacy Control, so we do not share your
          information for advertising. To change this, turn Global Privacy Control off in your browser.
        </p>
      ) : state.adOptOut ? (
        <>
          <p className="text-sm leading-relaxed">
            <strong>You are opted out on this browser.</strong> We do not load Meta, Google or TikTok tags for you,
            and if you sign up we do not send your details to them.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => setAdOptOut(false)}>
            Opt back in
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm leading-relaxed">
            You are not opted out. Opt out to stop us sharing your information with advertising platforms from this
            browser.
          </p>
          <Button className="mt-4" onClick={() => setAdOptOut(true)}>
            Opt out of sharing
          </Button>
        </>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Your choice is saved in a cookie on this browser. If you clear your cookies or use another browser or device,
        opt out there too. Tags already running on this page stop when you move to another page.{" "}
        <button type="button" className="underline underline-offset-2" onClick={openCookieSettings}>
          Cookie settings
        </button>
      </p>
    </div>
  );
}
