"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { trackVisit } from "./track-visit";

/** A visit ends after 30 minutes with no new page. */
const SESSION_GAP_MS = 30 * 60 * 1000;

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private window: the visit still counts, just not joined to the last one */
  }
};
const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Where this visit came from, worked out once when it starts. */
function sourceOf(): string {
  const utm = new URLSearchParams(window.location.search).get("utm_source")?.toLowerCase() ?? "";
  const ref = document.referrer;
  let host = "";
  let refPath = "";
  try {
    if (ref) ({ hostname: host, pathname: refPath } = new URL(ref));
  } catch {
    /* a referrer that is not a URL counts as direct */
  }
  const from = `${utm} ${host}`;
  if (host === window.location.hostname && !utm) return "direct";
  if (/maps\.google|google\..*\/maps/.test(`${host}${refPath}`) || /maps/.test(utm)) return "maps";
  if (/google/.test(from)) return "google";
  if (/facebook|fb\.com|fb\.me/.test(from)) return "facebook";
  if (/instagram/.test(from)) return "instagram";
  if (/bing|duckduckgo|yahoo|ecosia|baidu|yandex/.test(from)) return "other_search";
  if (!host && !utm) return "direct";
  return "other";
}

/**
 * Counts each page a visitor opens on the website, for the portal's Website
 * dashboard. Off inside the portal's editor and on the portal's preview frame.
 * The visitor is a random id kept in their own browser; nothing else about
 * them is sent.
 */
export function useTrackVisits(signedIn: boolean | null, off: boolean) {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    // Wait until we know whether they are signed in, so each page is counted once.
    if (off || signedIn === null || window.parent !== window) return;
    const path = window.location.pathname;
    if (last.current === path) return;
    last.current = path;

    let visitorId = read("nw_vid");
    if (!visitorId) {
      visitorId = newId();
      write("nw_vid", visitorId);
    }
    const now = Date.now();
    const seen = Number(read("nw_seen") ?? 0);
    let sessionId = read("nw_sid");
    let source = read("nw_src") ?? "direct";
    if (!sessionId || now - seen > SESSION_GAP_MS) {
      sessionId = newId();
      source = sourceOf();
      write("nw_sid", sessionId);
      write("nw_src", source);
    }
    write("nw_seen", String(now));

    trackVisit({ path, visitorId, sessionId, source, signedIn }).catch(() => undefined);
  }, [pathname, signedIn, off]);
}
