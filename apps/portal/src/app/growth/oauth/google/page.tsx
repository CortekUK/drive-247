"use client";

import { useEffect } from "react";

/**
 * Google sign-in popup lands here with ?code=…&state=…. feat-035.
 *
 * This route is PUBLIC (outside the dashboard auth group) and doubles as the
 * environment's shared OAuth broker, exactly like /growth/oauth/meta. Google
 * always redirects to one fixed host (e.g. northwind.portal.<env>), so only one
 * redirect URI is whitelisted for every tenant. The tenant's own origin travels
 * in `state.o`:
 *   - If we are not on that origin yet, forward the code there (same route).
 *   - Once on the tenant's origin, hand the code to the opener and close.
 */
function decodeState(s: string): { o?: string; n?: string } {
  try {
    const b = s.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(b));
  } catch {
    return {};
  }
}

export default function GrowthGoogleOAuthCallback() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state") ?? "";
    const forwarded = params.get("forwarded");
    const target = decodeState(state).o || window.location.origin;

    if (window.location.origin !== target && !forwarded) {
      // Broker hop: send the code to the tenant's own origin (a plain
      // navigation, not a Google redirect, so it needs no whitelisting).
      const q = new URLSearchParams({ code: code ?? "", state, forwarded: "1" });
      window.location.replace(`${target}/growth/oauth/google?${q.toString()}`);
      return;
    }

    if (window.opener) {
      window.opener.postMessage({ type: "growth-oauth", provider: "google", code, state }, target);
    }
    window.close();
  }, []);

  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
      Finishing sign-in… you can close this window.
    </div>
  );
}
