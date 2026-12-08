"use client";

import { useEffect } from "react";
import { captureAdClick } from "@/lib/meta-tracking";
import { captureSignupSource } from "@/lib/signup-source";

/**
 * Remembers the ad a visitor arrived from (see lib/meta-tracking.ts), and the page tag and Google
 * click id (lib/signup-source.ts). Renders nothing.
 */
export function AdClickCapture() {
  useEffect(() => {
    captureAdClick();
    captureSignupSource();
  }, []);
  return null;
}
