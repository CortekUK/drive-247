/**
 * A company's v2 link (Ghulam, 18 Dec 2026).
 *
 * Every company still on v1 also has v2 at an address of its own, beside the
 * one it has always had. Same company, same data, the v2 screens:
 *
 *   v1  ghulam.portal.drive-247.com      ghulam.drive-247.com
 *   v2  v2-ghulam.portal.drive-247.com   v2-ghulam.drive-247.com
 *
 * A company whose row already says v2 needs no prefix: its own address is v2.
 *
 * The rule itself (who reads the prefix, and how) is in
 * supabase/functions/_shared/v2-link.ts. This only builds the two addresses
 * for the super admin to open and copy.
 */
export const V2_LINK_PREFIX = 'v2-';

export interface V2Links {
  /** True when the company's row is already v2, so these are its ordinary addresses. */
  onV2: boolean;
  portal: string;
  booking: string;
}

export function v2LinksFor(slug: string, portalExperience: string | null | undefined): V2Links {
  const onV2 = portalExperience === 'v2';
  const label = onV2 ? slug : `${V2_LINK_PREFIX}${slug}`;
  return { onV2, portal: `https://${label}.portal.drive-247.com`, booking: `https://${label}.drive-247.com` };
}
