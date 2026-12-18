/**
 * Lean-product tenant gate — edge-function (Deno) mirror.
 *
 * The lean v2 product ships a deliberately smaller surface than v1, and has NO
 * test modes: everything is live, and a missing prerequisite is reported plainly
 * rather than silently producing a broken flow.
 *
 * MIRROR — this file is duplicated on purpose. The three runtimes cannot share a
 * module (portal and booking are separate Next apps with separate `@` aliases;
 * edge functions are Deno with URL imports), so the same tenant list lives in:
 *   - portal  : apps/portal/src/lib/lean-areas.ts          (canonical)
 *   - booking : apps/booking/src/lib/lean-tenants.ts
 *   - edge fns: this file
 * Changing the list in one place without the others yields a HALF-GATED mode,
 * which is worse than no gate: signing would start live in the app while the
 * `boldsign-webhook` downloaded the signed PDF with the test key, and the
 * document 404s — leaving a signed agreement no one can retrieve.
 *
 * Keyed on tenant SLUG, not tenant id.
 * ------------------------------------
 * The same tenant has a DIFFERENT primary key in every environment (`northwind`
 * is 6e5c544f-… in production but 8e6bc88f-… on the staging branch, which was
 * seeded rather than cloned). An id-keyed gate therefore resolves to the ungated
 * path with no error and no failed deploy. The slug is stable everywhere.
 */

/**
 * Tenants running the lean v2 product, by slug.
 *
 * Annotated `readonly string[]` rather than written `as const` ON PURPOSE.
 * `as const` narrows the element type to the literal union `'northwind'`, which
 * narrows `Array.prototype.includes` to accept only that literal — so
 * `LEAN_TENANTS.includes(someString)` stops being a membership test and becomes
 * a compile error rather than a gate.
 */
import { fromV2Link } from './v2-link.ts';

const LEAN_TENANTS: readonly string[] = ['northwind'];

/**
 * Is this tenant on the lean v2 product?
 *
 * True when the slug is in `LEAN_TENANTS` (the canary list) OR `onV2` says the
 * tenant's row carries `portal_experience = 'v2'`.
 *
 * Fails OPEN on every unknown: a null, undefined or unresolved slug is NOT lean,
 * so every gate built on this keeps v1 behaviour until the tenant is known —
 * and that holds even with `onV2` set, because `onV2` can only be true for a
 * tenant whose row we just read. One rule: no resolved tenant, nothing lean.
 *
 * `onV2` defaults to false, so a caller that has not been given the row answers
 * exactly what it answered before the column existed.
 */
export function isLeanTenant(
  tenantSlug: string | null | undefined,
  onV2: boolean = false,
): boolean {
  if (!tenantSlug) return false;
  if (onV2) return true;
  return LEAN_TENANTS.includes(tenantSlug);
}

/**
 * The lean product has NO test modes — BoldSign is always live.
 *
 * Resolves the mode a *tenant* signs in. Lean tenants get `live` whatever
 * `tenants.boldsign_mode` says; everyone else keeps the historical default of
 * `test` unless the column explicitly says `live`.
 *
 * SCOPE — tenant-level resolution only. Callers still prefer the mode recorded
 * on the agreement/rental row when there is one, and that history is NOT
 * rewritten: a document created in the BoldSign sandbox must keep being read
 * with the sandbox key or it 404s. New records for a lean tenant simply record
 * `live`, because creation resolves through here.
 *
 * `onV2` carries `tenants.portal_experience = 'v2'`. It MUST be passed wherever
 * this decides a live/test key, or a column-flagged tenant signs live from the
 * portal and in the sandbox from here — the half-gated state described above.
 */
export function resolveBoldSignMode(
  tenantMode: string | null | undefined,
  tenantSlug: string | null | undefined,
  onV2: boolean = false,
): 'test' | 'live' {
  if (isLeanTenant(tenantSlug, onV2)) return 'live';
  return tenantMode === 'live' ? 'live' : 'test';
}

/** The v2 switch on `public.tenants`. */
const V2_EXPERIENCE = 'v2';

/**
 * The narrowest thing this needs from a Supabase client, so a caller can pass
 * the client it already built without dragging table generics through here.
 */
type TenantByIdReader = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
};

/**
 * Is the tenant with this id on v2, per `tenants.portal_experience`?
 *
 * DELIBERATELY A SECOND QUERY rather than one more column on the select the
 * caller already makes for `boldsign_mode`. Postgres refuses the WHOLE row when
 * a named column is missing or ungranted (42703 / 42501), so widening those
 * selects would make `boldsign_mode` come back undefined for EVERY tenant while
 * the deploy is ahead of the SQL — every tenant currently on `live` would fall
 * back to `test` and their signed documents would 404 against the wrong key.
 * A separate query cannot do that: it fails on its own and answers false.
 *
 * Fails closed to false — v1 — on a missing id, a missing row, an unreadable
 * column, an unknown value, or any thrown error. Never throws.
 */
export async function readTenantOnV2ById(
  client: TenantByIdReader,
  tenantId: string | null | undefined,
  /**
   * The request being answered, where the caller wants a company's v2 link to
   * count (Ghulam, 18 Dec 2026): a company still on v1 that is working from
   * `v2-<slug>…` is on v2 for that request. Left out, only the row decides,
   * which is what every job with no browser behind it must keep doing.
   */
  req?: Request | Headers | null,
): Promise<boolean> {
  if (!tenantId) return false;
  try {
    const { data, error } = (await client
      .from('tenants')
      .select('portal_experience')
      .eq('id', tenantId)
      .maybeSingle()) as {
      data: { portal_experience?: string | null } | null;
      error: { message?: string } | null;
    };
    if (error) return false;
    if (data?.portal_experience === V2_EXPERIENCE) return true;
    return req ? await cameFromV2Link(client, tenantId, req) : false;
  } catch {
    return false;
  }
}

/** The address the browser was on: its Origin, or failing that its Referer. */
export function requestSite(req: Request | Headers): string | null {
  const headers = req instanceof Headers ? req : req.headers;
  const origin = headers.get('origin');
  if (origin && origin !== 'null') return origin;
  return headers.get('referer');
}

/** Did this request come from this company's own v2 link? Its own query, so it can only ever answer false on a failure. */
async function cameFromV2Link(client: TenantByIdReader, tenantId: string, req: Request | Headers): Promise<boolean> {
  try {
    const { data } = (await client.from('tenants').select('slug').eq('id', tenantId).maybeSingle()) as { data: { slug?: string | null } | null };
    return fromV2Link(requestSite(req), data?.slug ?? null);
  } catch {
    return false;
  }
}

/**
 * The lean product has NO test modes — Square connects live too (feat-020).
 *
 * New v2 accounts are created with `tenants.square_mode = 'test'` (the column's
 * default) and the lean portal shows no switch, so "Connect Square" sent real
 * operators to Square's SANDBOX login, which refuses every real account ("To
 * start the OAuth flow for a sandbox account, first launch the seller test
 * account from the Developer Console"). Dunn Tranportaion, 2-3 Dec 2026.
 *
 * Lean tenants connect live whatever the column says; everyone else keeps the
 * column (default test).
 */
export function resolveSquareConnectModeForLean(
  tenantMode: string | null | undefined,
  lean: boolean,
): 'test' | 'live' {
  if (lean) return 'live';
  return tenantMode === 'live' ? 'live' : 'test';
}

/**
 * After a Square connection is stored: should the tenant's own
 * `square_mode` now be switched to live? Only for a lean tenant, only for a
 * LIVE connection that can take cards (a card-capable location in the
 * account's currency), and only when the column still says test. Payments
 * read `tenants.square_mode`, so without this a lean tenant would hold a live
 * connection while every payment looked for a sandbox one.
 */
export function squareModeToSetAfterConnect(args: {
  lean: boolean;
  connectedMode: 'test' | 'live';
  usable: boolean;
  tenantMode: string | null | undefined;
}): 'live' | null {
  const { lean, connectedMode, usable, tenantMode } = args;
  if (!lean || connectedMode !== 'live' || !usable) return null;
  return tenantMode === 'live' ? null : 'live';
}
