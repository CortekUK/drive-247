"use client";

import { useEffect } from "react";
import { rememberTagDebug } from "@/lib/google-ads";
import { captureAdClick } from "@/lib/meta-tracking";
import { captureSignupSource } from "@/lib/signup-source";
import { PRIVACY_CHANGED_EVENT } from "@/lib/privacy-choices";

/**
 * Remembers the ad a visitor arrived from (see lib/meta-tracking.ts), and the page tag and Google
 * click id (lib/signup-source.ts), when ad sharing is allowed (lib/privacy-choices.ts). Renders nothing.
 */
export function AdClickCapture() {
  useEffect(() => {
    rememberTagDebug();
    const capture = () => {
      captureAdClick();
      captureSignupSource();
    };
    capture();
    // Accepting cookies on the page the ad landed on keeps its click id after all.
    window.addEventListener(PRIVACY_CHANGED_EVENT, capture);
    return () => window.removeEventListener(PRIVACY_CHANGED_EVENT, capture);
  }, []);
  return null;
}
