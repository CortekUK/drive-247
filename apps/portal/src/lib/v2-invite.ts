// "Drive247 V2 is here": the strip and the dialog a company on v1 sees in its
// portal, with its own two v2 links (Ghulam, 19 Dec 2026).
//
// Pure: no React, no DOM. The strip and dialog are in components/v2-invite/.

import { v2Addresses } from "@/lib/v2-link";

/**
 * Who sees it. Only the v1 test company while Ghulam looks at it
 * (`audit-weekly` is its staging twin and does not exist on production).
 * To show it to every company on v1, make this "everyone".
 */
export const V2_INVITE_FOR: "everyone" | readonly string[] = ["test", "audit-weekly"];

/** The dialog comes back by itself this long after it was last shown. */
export const V2_INVITE_EVERY_MS = 24 * 60 * 60 * 1000;

export function seesV2Invite(slug: string | null | undefined, onV2: boolean): boolean {
  if (!slug || onV2) return false;
  return V2_INVITE_FOR === "everyone" || V2_INVITE_FOR.includes(slug.toLowerCase());
}

/** The last time this person was shown the dialog in this browser. */
export interface V2InviteSeen {
  /** The sign-in it was shown in (Supabase's `last_sign_in_at`). */
  signIn: string | null;
  /** When, in ms. */
  at: number;
}

/** Due on every new sign-in, and again every 24 hours for somebody who stays signed in. */
export function v2InviteDue(seen: V2InviteSeen | null, signIn: string | null, now: number): boolean {
  if (!seen || !Number.isFinite(seen.at)) return true;
  if (signIn && seen.signIn !== signIn) return true;
  // A clock that was set back must not silence it for good.
  return now - seen.at >= V2_INVITE_EVERY_MS || seen.at > now + V2_INVITE_EVERY_MS;
}

export const v2InviteKey = (tenantId: string, userId: string) => `drive247:v2-invite:${tenantId}:${userId}`;

export function parseV2InviteSeen(raw: string | null): V2InviteSeen | null {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<V2InviteSeen> | null;
    if (!value || typeof value.at !== "number") return null;
    return { at: value.at, signIn: typeof value.signIn === "string" ? value.signIn : null };
  } catch {
    return null;
  }
}

/**
 * The company's two v2 addresses, on the environment this page is on:
 * `acme.portal.staging.drive-247.com` gives the staging pair. Any other host
 * (a company's own domain) gets the live pair.
 */
export function v2InviteLinks(slug: string, host: string): { portal: string; booking: string } {
  const start = `${slug.toLowerCase()}.portal.`;
  const here = host.toLowerCase();
  const root = here.startsWith(start) ? here.slice(start.length) : "";
  if (/^localhost(:\d+)?$/.test(root)) {
    const local = v2Addresses(slug, false, root);
    return { portal: local.portal.replace("https:", "http:"), booking: local.booking.replace("https:", "http:") };
  }
  return /^((staging|ray\d{1,2})\.)?drive-247\.com$/.test(root) ? v2Addresses(slug, false, root) : v2Addresses(slug, false);
}
