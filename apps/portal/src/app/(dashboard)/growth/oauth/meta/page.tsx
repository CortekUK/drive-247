"use client";

import { useEffect } from "react";

/**
 * Facebook Login popup lands here with ?code=…. We hand the code back to the
 * window that opened the popup (the Sources page) and close. feat-035 Part 2.
 */
export default function GrowthMetaOAuthCallback() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (window.opener) {
      window.opener.postMessage({ type: "growth-oauth", provider: "meta", code }, window.location.origin);
    }
    window.close();
  }, []);
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
      Finishing sign-in… you can close this window.
    </div>
  );
}
