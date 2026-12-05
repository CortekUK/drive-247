/**
 * turo-bridge-ingest — landing point for the Drive247 Turo Bridge Chrome
 * extension.
 *
 * ─── WHAT CHANGED, AND WHAT DELIBERATELY DID NOT ────────────────────────────
 * This was a one-reservation-per-call endpoint. It is now a BATCH endpoint that
 * also opens, heartbeats and finalises a SYNC RUN. The single-reservation wire
 * format still works byte-for-byte — `{ token, reservation: {...} }` returns the
 * same `{ ok, success, action, tenantName, reservation }` the shipped popup and
 * apps/portal/src/hooks/use-turo-bridge.ts already read. Nothing was renamed.
 *
 * ─── AUTH MODEL — TWO DOORS, ONE INVARIANT ──────────────────────────────────
 * verify_jwt = false, and this function does its own auth, because it accepts
 * EITHER credential:
 *
 *   A. A DRIVE247 SESSION. `Authorization: Bearer <supabase access token>`,
 *      minted by the tenant signing into the extension with their Drive247
 *      account. Resolved to a tenant through app_users exactly the way
 *      turo-bridge-reconcile:173 resolves its operator — same table, same
 *      is_active gate, same "never from a header, never from the body" rule.
 *      This is the door the shipped extension uses.
 *
 *   B. A PAIRING TOKEN in the JSON body. The original credential, kept working
 *      byte-for-byte: tokens are already minted, already pasted into installed
 *      extensions, and apps/portal/src/hooks/use-turo-bridge.ts still reads
 *      this wire format. Removing it would break live installs for no gain.
 *
 * If BOTH arrive they must agree. A session and a token naming different
 * tenants is the single worst thing that can happen here — one operator's trips
 * landing in another operator's account — so it is refused with a 403 rather
 * than resolved by precedence. Same rule, same wording, as
 * turo-bridge-reconcile:279.
 *
 * The extension may still be signed out of Drive247 while signed into turo.com;
 * that is not this function's problem. What it will never accept is a request
 * carrying neither credential.
 *
 * The client NEVER names a tenant. tenant_id is resolved server-side from the
 * credential alone, so a cross-tenant write is not expressible in the wire
 * format — even a caller holding a valid credential plus a guessed tenant uuid
 * cannot aim a row at another operator. Any future change that lets the body
 * carry a tenant id or slug destroys this property; don't. `body.tenant_id` is
 * read NOWHERE in this file, and that is deliberate, not an oversight.
 *
 * Do NOT move the PAIRING TOKEN into an Authorization: Bearer header. It is not
 * a JWT, and the gateway may try to parse that header as one even with
 * verify_jwt off, producing a 401 the handler never sees — which surfaces in
 * DevTools as an unexplained CORS failure. It cannot go in a custom header
 * either: _shared/cors.ts:5 whitelists only `authorization, x-client-info,
 * apikey, content-type, x-tenant-slug`, so an `x-turo-bridge-token` would fail
 * preflight from a chrome-extension:// origin before this function ever runs.
 * PAIRING TOKEN: BODY ONLY. A real Supabase access token is a JWT and does
 * belong in the Authorization header — that is door A above, and it is the same
 * header turo-bridge-reconcile has always accepted from the portal.
 *
 * ⚠ TOKEN COLUMN — THE LIVE DEFECT THIS FILE NOW SURVIVES.
 *   turo-bridge-poc/sql/01-schema.sql adds `token_hash` and drops the plaintext
 *   `token`. It has NEVER BEEN APPLIED: production turo_bridge_tokens today has
 *   {id, tenant_id, token, label, created_at, last_used_at, revoked_at} and NO
 *   token_hash (verified against the live catalog of hviqoaokxvlancmftwuo,
 *   2026-09-02). The previous revision of this file queried token_hash
 *   unconditionally, so deploying it turned EVERY sync into a 500 via the
 *   tokenError branch. resolvePairing() below now tries the digest column first
 *   and falls back to the plaintext column ONLY on Postgres 42703 (undefined
 *   column) — so this function is correct before AND after 01-schema.sql is
 *   applied, and the fallback disappears on its own the moment it is. The
 *   digest path is always preferred: a dump of a hashed table yields no usable
 *   credential.
 *
 * ─── THE RUN, AND WHY THE CLIENT CANNOT DECLARE ITSELF HEALTHY ──────────────
 * A batch arrives attached to a turo_sync_jobs row. The client reports only RAW
 * OBSERVATIONS — how many pages it fetched, whether it saw the end of the feed,
 * which Turo vehicle ids it actually laid eyes on, what went wrong. It cannot
 * report `completeness`, `is_authoritative`, `observed_complete` or
 * `progress_denominator`: those are GENERATED ALWAYS columns and Postgres
 * refuses any write to them, service_role included. Authority is DERIVED, never
 * asserted. See turo-bridge-poc/sql/03-foundation-schema.sql §1 and §10.
 *
 * ─── THE DEGRADED-RUN FLAG ──────────────────────────────────────────────────
 * ONE permission bit is not enough, and collapsing the two is the single
 * mistake that makes absence able to delete. A truncated read is perfectly safe
 * to WRITE from (upserting trips we did see is idempotent and strictly more
 * information) and catastrophic to RELEASE from. So:
 *
 *   writeSafe   — may we upsert what we did read?
 *   releaseSafe — may ABSENCE be read as a trip having ended?   (never decided
 *                 here; reconcile decides it, and the DB re-proves it)
 *
 * When the run's outcome is not writeSafe — a bot challenge, a signed-out
 * session, an unrecognised envelope, an HTTP-200-with-empty-body from the WAF —
 * THE WHOLE BATCH WRITES NOTHING. Not a partial write, not a best-effort
 * subset: zero reservation rows. The one row that is still written is the job
 * itself, carrying the failure, because invisible degradation is its own
 * failure mode: an operator who is told nothing learns nothing.
 *
 * ─── IDEMPOTENCY ────────────────────────────────────────────────────────────
 * Upsert on the UNIQUE (tenant_id, reservation_id) constraint
 * (turo_bridge_reservations_tenant_reservation_key). The MV3 service worker can
 * be killed after the rows commit but before the response lands, so replaying a
 * page must be safe — and is.
 *
 * ─── FAIL CLOSED ────────────────────────────────────────────────────────────
 * Every ambiguity resolves toward refusal: missing env is a 500 (never a
 * degraded write), an unknown token is a 401, an unrecognised `source` is a 400
 * rather than a silent default to "live". The one thing this endpoint must
 * never do is let demo data enter the database labelled as a real reservation.
 */

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";

/** Mirrors the CHECK on turo_bridge_reservations.source. */
const SOURCES = new Set(["turo", "fixture"]);
/** Mirrors the CHECK on turo_bridge_reservations.status. */
const STATUSES = new Set(["synced", "imported", "failed"]);
/** Mirrors the CHECK on turo_sync_jobs.job_kind. */
const JOB_KINDS = new Set(["trips", "vehicles", "guests", "earnings_csv", "manual_single"]);
/** Mirrors the CHECK on turo_sync_jobs.degraded_reason. CLOSED LIST — see below. */
const DEGRADED_REASONS = new Set([
  "waf_challenge", "waf_empty_200", "captcha", "session_expired", "not_signed_in",
  "http_error", "shape_unrecognised", "page_cap_reached", "worker_killed",
  "tab_closed", "timeout", "user_cancelled", "heartbeat_lost", "unknown",
]);
/** Mirrors the CHECK on turo_sync_jobs.reader_outcome (03 §10). */
const READER_OUTCOMES = new Set([
  "OK", "NO_TRIPS_CONFIRMED", "EMPTY_UNCONFIRMED", "NOT_LOGGED_IN", "BOT_BLOCKED",
  "RATE_LIMITED", "UNREACHABLE", "SHAPE_CHANGED", "TRUNCATED", "PAGINATION_STALLED",
  "UNPARSEABLE", "NO_TRIPS", "UNKNOWN",
]);

/**
 * writeSafe per outcome — the server's own copy of the policy table in
 * turo-bridge-poc/extension/turo-read-contract.js. Duplicated on purpose: the
 * client is the thing that might be compromised, confused, or three versions
 * out of date, and "may this batch be written at all" is not a question we
 * delegate to it. The client's own `write_safe` flag can only ever make this
 * STRICTER (see resolveWriteSafety) — never more permissive.
 *
 * Note TRUNCATED and PAGINATION_STALLED are writeSafe. A partial read is still
 * true as far as it goes; refusing to write it would throw away real bookings
 * to no benefit. What a partial read may never do is authorise a release, and
 * that decision does not live here.
 */
const WRITE_SAFE: Record<string, boolean> = {
  OK: true,
  NO_TRIPS_CONFIRMED: true,   // nothing to write, but the run is honest
  TRUNCATED: true,            // fewer records, all of them real
  PAGINATION_STALLED: true,   // ditto
  RATE_LIMITED: true,         // what arrived before the 429 is still real
  NO_TRIPS: true,             // legacy single-record path
  EMPTY_UNCONFIRMED: false,   // ⚠ THE WAF CASE. 200 + valid JSON + nothing.
  NOT_LOGGED_IN: false,
  BOT_BLOCKED: false,
  UNREACHABLE: false,
  SHAPE_CHANGED: false,       // items present, none normalised => OUR bug
  UNPARSEABLE: false,
  UNKNOWN: false,
};

/**
 * A minted token is 'd247_turo_' + 64 hex = 74 chars. The bounds are loose
 * enough to survive a format change and tight enough to reject junk before it
 * reaches the database.
 */
const TOKEN_MIN_LENGTH = 32;
const TOKEN_MAX_LENGTH = 200;

/** The undocumented Turo feed could be large; the row is not a document store. */
const MAX_RAW_BYTES = 64 * 1024;
/** One page of a Turo feed is ~200 records; this is generous headroom per call. */
const MAX_BATCH_RECORDS = 500;
/** Guards against a runaway client posting a whole run's page log in one go. */
const MAX_PAGES_PER_CALL = 100;

/** Identical to _shared/subscription-link.ts:50-53 — one hashing idiom in the repo. */
async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function asText(v: unknown, max: number): string | null {
  if (typeof v === "number" || typeof v === "boolean") return String(v).slice(0, max);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t.slice(0, max);
}

function asAmount(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v * 100) / 100;
  if (typeof v === "string") {
    const n = Number(v.replace(/[^0-9.\-]/g, ""));
    if (Number.isFinite(n)) return Math.round(n * 100) / 100;
  }
  return null;
}

function asInt(v: unknown, min = 0, max = 1_000_000_000): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return null;
  const i = Math.trunc(n);
  return i < min ? min : i > max ? max : i;
}

function asBool(v: unknown): boolean {
  return v === true || v === "true" || v === 1 || v === "1";
}

/**
 * The extension normalises instants to ISO before sending, but it reads an
 * undocumented feed: a bad string here would be a Postgres 500 rather than a
 * NULL column. Re-parse and drop anything unusable — one empty column beats a
 * lost reservation.
 *
 * ⚠ This does NOT accept a display string. `new Date('Sep 14')` yields a valid
 *   Date in the CURRENT year, so a rendered date would silently import as a
 *   confidently-wrong booking window. The reader refuses those upstream
 *   (turo-read-contract.js toIso); the length floor here is the backstop.
 */
function asTimestamp(v: unknown): string | null {
  const s = asText(v, 64);
  if (!s) return null;

  // ⚠ THE BACKSTOP HAS TO BE THE YEAR, NOT THE LENGTH.
  //
  // A length floor only catches "Sep 14". It does not catch "Sep 14, 10:00 AM"
  // (16 chars) or "Mon 14 Sep 10:00" — both of which V8 parses happily into a
  // valid Date in the CURRENT year. That is the worst failure available to this
  // function: not a rejected record, but a confidently-wrong booking window,
  // which becomes a block on the wrong dates and then a double-sold car. It
  // would also be invisible in November and wrong in January.
  //
  // Every real instant Turo can send — ISO 8601, RFC 2822, a rendered US or UK
  // date — carries an explicit four-digit year. Anything that does not is a
  // rendered fragment, and a rendered fragment is refused. The reader refuses
  // these upstream too (turo-read-contract.js toIso); this is the server's own
  // copy of the rule, because "the client already checked" is not a check.
  if (!/(?:^|\D)(19|20|21)\d{2}(?:\D|$)/.test(s)) return null;

  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;

  // And the year we PARSED must be one the string actually named. A string like
  // "14 2026 Sep" can satisfy the pattern above and still parse to something
  // else entirely; agreeing with itself is cheap to require.
  if (!s.includes(String(d.getUTCFullYear())) && !s.includes(String(d.getFullYear()))) return null;

  return d.toISOString();
}

function asJsonObject(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
}

function asStringArray(v: unknown, maxItems = 2000, maxLen = 200): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    const s = asText(item, maxLen);
    if (s !== null) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Two extension scaffolds exist and they disagree on the key name for the
 * credential (`token`, `pairing_token`, `pairingToken`). Accepting all three is
 * a one-line liberality on the server that removes an entire class of
 * demo-morning failure; the security property is unaffected, because what
 * matters is that the value hashes to a known digest, not what it was called.
 */
function extractToken(body: Record<string, unknown>): string {
  const candidates = [body.token, body.pairing_token, body.pairingToken];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim() !== "") return c.trim();
  }
  return "";
}

/**
 * DOOR A — the tenant behind a Drive247 sign-in.
 *
 * Byte-for-byte the same lookup as turo-bridge-reconcile:173. Identity comes
 * from the JWT via app_users and from nowhere else: not from a header the
 * caller chose, not from the body, and never from `tenants` (which would let a
 * slug stand in for proof of membership).
 *
 * Returns null for every failure mode — bad JWT, no staff row, deactivated
 * user — because the caller turns all of them into one 401. Distinguishing
 * "your token expired" from "you were deactivated" to an unauthenticated
 * caller tells a prober which accounts exist.
 *
 * A super admin (tenant_id NULL) resolves to a null tenantId, NOT to an error:
 * the caller decides what to do with that, and for ingest the answer is to
 * refuse, because a synced reservation has to land in exactly one account.
 */
async function resolveActor(
  supabase: SupabaseClient,
  authHeader: string | null,
): Promise<{ appUserId: string; tenantId: string | null; isSuperAdmin: boolean } | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const jwt = authHeader.slice(7).trim();
  if (!jwt) return null;
  const { data, error } = await supabase.auth.getUser(jwt);
  if (error || !data?.user) return null;
  const { data: appUser } = await supabase
    .from("app_users")
    .select("id, tenant_id, is_super_admin, is_active")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();
  if (!appUser || appUser.is_active === false) return null;
  return {
    appUserId: appUser.id as string,
    tenantId: (appUser.tenant_id as string | null) ?? null,
    isSuperAdmin: appUser.is_super_admin === true,
  };
}

/**
 * The same shape as the database's turo_norm_label(): lowercased, collapsed
 * whitespace, trimmed. Kept in step deliberately — match_key is what the
 * UNIQUE (tenant_id, match_key) index dedupes on, so a client and a server that
 * normalise differently would create two rows for one guest.
 */
function normaliseName(value: string): string {
  return String(value ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Normalise the provenance label onto the two values the CHECK constraint
 * permits. One sibling emits "live", the other emits "turo"; both mean the same
 * thing. An UNRECOGNISED value is rejected rather than defaulted, because the
 * only defaulting mistake that matters here is quietly stamping fixture data as
 * a real Turo reservation.
 */
function normaliseSource(raw: string | null): string | null | "invalid" {
  if (raw === null) return null;
  const s = raw.toLowerCase();
  if (s === "turo" || s === "live" || s === "turo_live") return "turo";
  if (s === "fixture" || s === "demo" || s === "sample" || s === "turo_fixture") return "fixture";
  return "invalid";
}

/** A sha256 hex digest and nothing else — mirrors the CHECK in 03 §7. */
function asFingerprint(v: unknown): string | null {
  const s = asText(v, 64);
  return s && /^[0-9a-f]{64}$/.test(s) ? s : null;
}

// ---------------------------------------------------------------------------
// TOKEN RESOLUTION — correct against BOTH the live plaintext shape and the
// hashed shape 01-schema.sql introduces. See the header note.
// ---------------------------------------------------------------------------
type Pairing = {
  id: string;
  tenant_id: string;
  revoked_at: string | null;
  column_used: "token_hash" | "token";
};

async function resolvePairing(
  supabase: SupabaseClient,
  token: string,
): Promise<{ pairing: Pairing | null; hardError: string | null }> {
  const tokenHash = await sha256Hex(token);

  // Preferred: equality on a UNIQUE index over the digest of a 256-bit secret.
  // Nothing leaks by timing here that is not already public.
  const digest = await supabase
    .from("turo_bridge_tokens")
    .select("id, tenant_id, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!digest.error) {
    return {
      pairing: digest.data
        ? { ...(digest.data as Omit<Pairing, "column_used">), column_used: "token_hash" }
        : null,
      hardError: null,
    };
  }

  // 42703 = undefined_column. That is the ONE error we interpret as "this
  // database has not had 01-schema.sql applied yet" — any other error is a real
  // failure and must fail closed rather than silently retry in plaintext.
  if (digest.error.code !== "42703") {
    return { pairing: null, hardError: digest.error.message };
  }

  console.warn(
    "[TURO-BRIDGE] turo_bridge_tokens.token_hash is absent — falling back to the " +
      "plaintext column. APPLY turo-bridge-poc/sql/01-schema.sql: tokens are " +
      "currently stored in the clear.",
  );

  const plain = await supabase
    .from("turo_bridge_tokens")
    .select("id, tenant_id, revoked_at")
    .eq("token", token)
    .maybeSingle();

  if (plain.error) return { pairing: null, hardError: plain.error.message };
  return {
    pairing: plain.data
      ? { ...(plain.data as Omit<Pairing, "column_used">), column_used: "token" }
      : null,
    hardError: null,
  };
}

// ---------------------------------------------------------------------------
// RESERVATION NORMALISATION
//
// Tolerant on the way in, LOUD about what it could not understand. Every key we
// looked for and did not find is recorded by name in `unmapped`, and every key
// the payload carried that no extractor claimed survives there too. That is
// "never guess silently" made queryable: after the first real run against a
// real Turo account, `SELECT jsonb_object_keys(unmapped)` IS Turo's schema.
// ---------------------------------------------------------------------------

/** Alias lists. THESE ARE UNCONFIRMED — we have no Turo host account. */
const KEYS = {
  reservation_id: ["reservation_id", "reservationId", "id", "tripId", "trip_id", "reservationCode"],
  guest_name: ["guest_name", "guestName", "renterName", "renter_name", "guest", "driverName"],
  vehicle_label: ["vehicle_label", "vehicleLabel", "vehicleName", "vehicle_name", "listingName", "vehicle"],
  vehicle_plate: ["vehicle_plate", "vehiclePlate", "plate", "licensePlate", "license_plate", "registration", "reg"],
  turo_vehicle_id: ["turo_vehicle_id", "turoVehicleId", "vehicleId", "vehicle_id", "listingId", "listing_id"],
  turo_guest_id: ["turo_guest_id", "turoGuestId", "guestId", "guest_id", "renterId", "driverId"],
  starts_at: ["starts_at", "startsAt", "start", "startTime", "pickupTime", "tripStart", "startDateTime"],
  ends_at: ["ends_at", "endsAt", "end", "endTime", "returnTime", "tripEnd", "endDateTime"],
  /* `tripItemStatus` is the live host feed's own name for this, and it was the
     only status key present on a real account: values like "ENDED_TODAY".
     Measured, it is null on most rows -- the upcoming-trips feed lists trips
     that are HAPPENING, so a status is usually redundant there and a cancelled
     trip is simply absent rather than marked. Reading it still matters for the
     rows that do carry one.

     `upcomingTripFeedItemType` ("OWNER_TRIP_END", "CO_HOST_TRIP_END") is
     DELIBERATELY NOT HERE. It says what kind of feed entry this is, not what
     state the booking is in, and mapping it would fill turo_status with a
     confident value that answers a different question. */
  turo_status: ["turo_status", "turoStatus", "tripStatus", "trip_status", "tripItemStatus", "state", "reservationStatus"],
  total_amount: ["total_amount", "totalAmount", "total", "earnings", "tripTotal", "amount"],
  currency: ["currency", "currencyCode", "currency_code"],
  timezone: ["timezone", "timeZone", "tz", "locationTimezone"],
  supersedes: [
    "supersedes_reservation_id", "supersedesReservationId", "previousReservationId",
    "previous_reservation_id", "replacesReservationId", "originalReservationId", "rebookedFrom",
  ],
} as const;

type FieldPick = { value: unknown; key: string | null };

function pick(record: Record<string, unknown>, aliases: readonly string[]): FieldPick {
  for (const k of aliases) {
    if (Object.prototype.hasOwnProperty.call(record, k)) {
      const v = record[k];
      if (v !== null && v !== undefined && v !== "") return { value: v, key: k };
    }
  }
  return { value: null, key: null };
}

/**
 * `status` on the wire is ambiguous and always has been. Two different things
 * have been called `status` by the two extension scaffolds:
 *   - OUR import lane ('synced' | 'imported' | 'failed'), which is the shipped
 *     contract turo-bridge-ingest and use-turo-bridge.ts:47 speak; and
 *   - TURO'S OWN trip state ('BOOKED', 'COMPLETED', ...).
 * Disambiguated by VALUE, not by key, and anything unrecognised is treated as
 * Turo's word — the safe direction, because misreading a Turo status as an
 * import status would silently mark a row 'failed'.
 */
function splitStatus(record: Record<string, unknown>): { importStatus: string; turoStatus: string | null; keyUsed: string | null } {
  const explicitTuro = pick(record, KEYS.turo_status);
  const bare = asText(record.status, 60);

  let turoStatus = asText(explicitTuro.value, 60);
  let keyUsed = explicitTuro.key;
  let importStatus = "synced";

  if (bare !== null) {
    if (STATUSES.has(bare)) {
      importStatus = bare;
    } else if (turoStatus === null) {
      turoStatus = bare;
      keyUsed = "status";
    }
  }
  return { importStatus, turoStatus, keyUsed };
}

type NormalisedRow = {
  ok: true;
  reservationId: string;
  row: Record<string, unknown>;
  unknowns: string[];
  /** The id of the trip THIS one replaces, if the feed said so. Backward pointer. */
  supersedes: string | null;
} | {
  ok: false;
  reservationId: string | null;
  reason: string;
  observedKeys: string[];
};

function normaliseReservation(
  raw: unknown,
  tenantId: string,
  resolvedSource: string,
  jobId: string | null,
  parserVersion: string | null,
  nowIso: string,
): NormalisedRow {
  const record = asJsonObject(raw);
  const observedKeys = Object.keys(record);

  const idPick = pick(record, KEYS.reservation_id);
  const reservationId = asText(idPick.value, 120);
  if (!reservationId) {
    return {
      ok: false,
      reservationId: null,
      reason: "no recognised reservation id",
      observedKeys,
    };
  }

  const claimed = new Set<string>([idPick.key!].filter(Boolean) as string[]);
  const evidence: Record<string, string> = { reservation_id: idPick.key ?? "unconfirmed" };
  const unknowns: Record<string, unknown> = {};
  const missing: string[] = [];

  const take = (field: keyof typeof KEYS, max: number): string | null => {
    const p = pick(record, KEYS[field]);
    if (p.key) {
      claimed.add(p.key);
      evidence[field] = p.key;
      return asText(p.value, max);
    }
    evidence[field] = "unconfirmed";
    missing.push(field);
    return null;
  };

  const guestName = take("guest_name", 160);
  const vehicleLabel = take("vehicle_label", 200);
  const vehiclePlate = take("vehicle_plate", 40);
  const turoVehicleId = take("turo_vehicle_id", 120);
  const turoGuestId = take("turo_guest_id", 120);
  const currency = take("currency", 3);
  const timezone = take("timezone", 64);
  const supersedes = take("supersedes", 120);

  const startPick = pick(record, KEYS.starts_at);
  const endPick = pick(record, KEYS.ends_at);
  if (startPick.key) { claimed.add(startPick.key); evidence.starts_at = startPick.key; }
  else { evidence.starts_at = "unconfirmed"; missing.push("starts_at"); }
  if (endPick.key) { claimed.add(endPick.key); evidence.ends_at = endPick.key; }
  else { evidence.ends_at = "unconfirmed"; missing.push("ends_at"); }

  const startsAt = asTimestamp(startPick.value);
  const endsAt = asTimestamp(endPick.value);

  // A date we could not parse is REPORTED, never approximated. Importing a
  // confidently-wrong booking window is how a car gets blocked on the wrong
  // days — or, worse, left on sale on the right ones.
  if (startPick.key && startPick.value !== null && startsAt === null) {
    unknowns[startPick.key] = { field: "starts_at", reason: "value_unparseable", sample: String(startPick.value).slice(0, 80) };
  }
  if (endPick.key && endPick.value !== null && endsAt === null) {
    unknowns[endPick.key] = { field: "ends_at", reason: "value_unparseable", sample: String(endPick.value).slice(0, 80) };
  }

  const amountPick = pick(record, KEYS.total_amount);
  if (amountPick.key) { claimed.add(amountPick.key); evidence.total_amount = amountPick.key; }
  const totalAmount = asAmount(amountPick.value);

  const { importStatus, turoStatus, keyUsed } = splitStatus(record);
  if (keyUsed) claimed.add(keyUsed);
  claimed.add("status");
  evidence.turo_status = keyUsed ?? "unconfirmed";

  // Every key no extractor claimed. This is the half of `unmapped` that lets a
  // Turo rename be diagnosed instead of merely suffered.
  const overflowSource = asJsonObject(record.raw ?? record);
  for (const k of Object.keys(overflowSource)) {
    if (claimed.has(k)) continue;
    if (k === "raw" || k === "source") continue;
    unknowns[k] = { field: null, reason: "no_key_matched", sample: sampleOf(overflowSource[k]) };
  }
  for (const f of missing) {
    unknowns[`__missing.${f}`] = { field: f, reason: "no_key_matched", candidatesTried: KEYS[f as keyof typeof KEYS] };
  }

  // The whole object always travels along: guessing a column wrong then costs
  // one NULL, not the reservation.
  const rawPayload = asJsonObject(record.raw);
  const rawOut: Record<string, unknown> = Object.keys(rawPayload).length > 0 ? { ...rawPayload } : { ...record };
  // apps/portal/src/hooks/use-turo-bridge.ts:63 reads raw.__turo_status and
  // NOTHING has ever written it. Written here as well as into the column, so
  // the shipped hook starts telling the truth without being touched.
  if (turoStatus !== null) rawOut.__turo_status = turoStatus;
  if (timezone !== null) rawOut.__turo_timezone = timezone;

  if (JSON.stringify(rawOut).length > MAX_RAW_BYTES) {
    return { ok: false, reservationId, reason: "payload too large", observedKeys };
  }

  const row: Record<string, unknown> = {
    tenant_id: tenantId,           // from the credential. Never from the request body.
    reservation_id: reservationId,
    source: resolvedSource,
    guest_name: guestName,
    vehicle_label: vehicleLabel,
    vehicle_plate: vehiclePlate,   // the ONLY safe vehicle join key (vehicles.reg)
    turo_vehicle_id: turoVehicleId,
    turo_guest_id: turoGuestId,
    turo_status: turoStatus,       // TURO'S word, never ours
    starts_at: startsAt,
    ends_at: endsAt,
    status: importStatus,          // OUR import lane; legacy wire contract
    total_amount: totalAmount,
    currency: currency ? currency.toUpperCase() : null,
    raw: rawOut,
    unmapped: unknowns,
    field_confidence: evidence,
    parser_version: parserVersion,
    synced_at: nowIso,
    updated_at: nowIso,
    last_seen_at: nowIso,
  };
  if (jobId) row.last_seen_job_id = jobId;

  // ⚠ DIRECTION. The alias list above ("previousReservationId",
  //   "originalReservationId", "rebookedFrom") reads the id of the trip this
  //   one REPLACES — a backward pointer, new -> old. The column
  //   `superseded_by_reservation_id` is the FORWARD one, old -> new: §12's
  //   CHECK turo_bridge_reservations_superseded_needs_successor only makes
  //   sense that way round, and reconcile writes it that way when it detects a
  //   reissue itself.
  //
  //   Writing the claim onto THIS row would therefore say "this brand-new trip
  //   has already been replaced by its own predecessor" — backwards, and it
  //   would let a row satisfy the SUPERSEDED constraint while pointing at a
  //   trip that is over. The claim is carried out of here instead and stamped
  //   onto the PREDECESSOR after the batch lands (see §7b below).
  return { ok: true, reservationId, row, unknowns: Object.keys(unknowns), supersedes };
}

function sampleOf(v: unknown): string {
  try {
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return (s ?? "null").slice(0, 120);
  } catch {
    return "(unserialisable)";
  }
}

// ---------------------------------------------------------------------------
// WRITE SAFETY
// ---------------------------------------------------------------------------
function resolveWriteSafety(
  outcome: string | null,
  clientSaysSafe: unknown,
): { writeSafe: boolean; why: string | null } {
  // No outcome declared at all: this is the legacy single-record path, which
  // predates the taxonomy. Treat it as writeSafe — it always has been — and
  // note the absence on the run.
  if (outcome === null) return { writeSafe: true, why: null };

  const serverVerdict = WRITE_SAFE[outcome];
  if (serverVerdict === undefined) {
    return { writeSafe: false, why: `outcome '${outcome}' is not in the server's policy table` };
  }
  if (!serverVerdict) {
    return {
      writeSafe: false,
      why: outcome === "EMPTY_UNCONFIRMED"
        ? "the read returned a valid but empty body that nothing corroborated — indistinguishable from a WAF answering 200 with nothing"
        : `read outcome ${outcome} is not safe to write from`,
    };
  }
  // The client may only ever tighten. A client that says "do not write" is
  // obeyed; a client that says "do write" over a server NO is ignored.
  if (clientSaysSafe === false) {
    return { writeSafe: false, why: "the client marked this run unsafe to write from" };
  }
  return { writeSafe: true, why: null };
}

// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return errorResponse("Method not allowed. POST a JSON body.", 405);
  }

  // Env first: a half-configured function must refuse, never write.
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("[TURO-BRIDGE] Missing Supabase environment configuration");
    return errorResponse("Server is not configured.", 500);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (_) {
    return errorResponse("Body must be JSON.", 400);
  }

  // ---- 1. The credential -------------------------------------------------
  // Two doors (see the AUTH MODEL note at the top of this file). Whichever one
  // opens supplies the tenant; if both open they must name the same one.
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  let tenantId: string | null = null;
  let pairing: Pairing | null = null;
  let credentialKind: "session" | "pairing_token" | "session+pairing_token" = "pairing_token";

  /* Door B — the pairing token, if the body carries one. Checked first only
     because it is the cheaper lookup; precedence between the doors is not a
     thing, since disagreement is refused rather than resolved. */
  const token = extractToken(body);
  if (token) {
    if (token.length < TOKEN_MIN_LENGTH || token.length > TOKEN_MAX_LENGTH) {
      // Deliberately the SAME message as an unknown token below. Whether a
      // rejected string was the right length is not a fact worth confirming to
      // someone probing the endpoint.
      return errorResponse("Pairing token not recognised.", 401);
    }
    const { pairing: found, hardError } = await resolvePairing(supabase, token);
    if (hardError) {
      console.error("[TURO-BRIDGE] Token lookup failed:", hardError);
      // Fail closed: an unreadable token table is never an authorised request.
      return errorResponse("Could not verify the pairing token.", 500);
    }
    if (!found) return errorResponse("Pairing token not recognised.", 401);
    if (found.revoked_at) {
      // Distinguishable on purpose: the holder of a revoked token is a known
      // operator who needs to be told to get a new one, not an unknown prober.
      return errorResponse("This pairing token has been revoked.", 401);
    }
    pairing = found;
    tenantId = found.tenant_id;
  }

  /* Door A — a Drive247 sign-in. This is the extension's normal path now. */
  const authHeader = req.headers.get("Authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const actor = await resolveActor(supabase, authHeader);
    if (!actor) {
      // One message for expired, revoked, unknown and deactivated alike.
      return errorResponse("Your Drive247 sign-in is no longer valid. Sign in again.", 401);
    }
    /* A super admin has tenant_id NULL by design (see CLAUDE.md: "Super admins
       must have tenant_id = NULL in app_users"). There is therefore no single
       account a scraped reservation could belong to, and GUESSING one is
       precisely the cross-tenant write this function exists to make impossible.

       So a super admin may NAME the account instead -- and that naming is
       honoured only because is_super_admin was proved from the JWT one step
       earlier, never because the body said so. This is the same rule
       turo-bridge-promote:266 and turo-bridge-confirm-vehicle-map:165 already
       enforce; it is extended here rather than reinvented, so there is one
       story about who may name a tenant instead of three.

       FOR EVERYONE ELSE THE BODY STILL CANNOT NAME A TENANT. That is the
       invariant this whole function is built on and it is untouched: an
       ordinary staff account that names a different tenant is refused, not
       quietly overridden. */
    let actorTenantId = actor.tenantId;
    const claimedTenantId = asText(body.tenant_id, 64);
    if (!actorTenantId) {
      if (!actor.isSuperAdmin) {
        return errorResponse(
          "This Drive247 account is not linked to a single rental account, so there is nothing to sync into. " +
            "Sign in with the account that owns the vehicles.",
          403,
        );
      }
      if (!claimedTenantId) {
        return errorResponse(
          "This is a super admin sign-in, which is not tied to one rental account. " +
            "Open the Drive247 portal for the account you want to sync into, then try again.",
          403,
        );
      }
      const { data: named } = await supabase
        .from("tenants").select("id").eq("id", claimedTenantId).maybeSingle();
      // Not "no such tenant": a 404 that distinguishes real ids from invented
      // ones is an enumeration oracle, even for a super admin's client bug.
      if (!named) return errorResponse("That Drive247 account could not be found.", 404);
      actorTenantId = claimedTenantId;
    } else if (claimedTenantId && claimedTenantId !== actorTenantId) {
      return errorResponse(
        "You are signed in to a different Drive247 account than the one this sync names.",
        403,
      );
    }
    if (tenantId && actorTenantId !== tenantId) {
      // The worst outcome in this system, refused rather than warned about.
      // Same sentence as turo-bridge-reconcile:282.
      return errorResponse(
        "This pairing token belongs to a different Drive247 account than the one you are signed into.",
        403,
      );
    }
    credentialKind = tenantId ? "session+pairing_token" : "session";
    tenantId = actorTenantId;
  }

  if (!tenantId) {
    return errorResponse("Sign in to Drive247 in the extension before syncing.", 401);
  }

  // THE ONLY SOURCE OF TENANT IDENTITY IN THIS FUNCTION. Narrowed to a plain
  // string here so nothing below has to re-null-check what auth already proved.
  const resolvedTenantId: string = tenantId;

  /* ── THE FEATURE TOGGLE, ENFORCED SERVER-SIDE ──────────────────────────────
     tenants.turo_bridge_enabled was being honoured by turo-bridge-promote and
     by the portal's sidebar, and by nothing else. So a tenant who had the
     feature switched OFF still accumulated staged reservations, sync jobs and
     guest records the moment anybody pointed an extension at their account —
     the switch hid a tab and stopped nothing.

     It is checked HERE rather than in the extension because a client-side gate
     is a suggestion. The extension is the component most likely to be stale,
     and "is this tenant allowed to use the feature" is not a question we
     delegate to it, for the same reason we never let it name its own tenant.

     Read AFTER the credential, so the answer is about the tenant the
     credential actually resolved to and never one named by the caller. */
  const { data: tenantFlag, error: tenantFlagError } = await supabase
    .from("tenants")
    .select("turo_bridge_enabled")
    .eq("id", resolvedTenantId)
    .maybeSingle();

  if (tenantFlagError) {
    /* FAIL CLOSED. An unreadable tenants row is not permission to write. The
       one exception is a database that predates the column (42703 =
       undefined_column), where refusing would break every existing install for
       a flag that cannot yet be set. */
    if (tenantFlagError.code === "42703") {
      console.warn(
        "[TURO-BRIDGE] tenants.turo_bridge_enabled is absent — APPLY " +
        "turo-bridge-poc/sql/04-turo-sync-flag.sql. Syncing without a feature gate.",
      );
    } else {
      console.error("[TURO-BRIDGE] could not read the tenant flag:", tenantFlagError.message);
      return errorResponse("Could not verify whether Turo Sync is enabled for this account.", 500);
    }
  } else if (tenantFlag?.turo_bridge_enabled !== true) {
    /* 403, not 401: the credential was perfectly good and re-authenticating
       will not help. The fix is a switch in the portal, and the message says
       so rather than sending somebody back to a login screen. */
    console.warn(`[TURO-BRIDGE] refused: Turo Sync is disabled for tenant ${resolvedTenantId}`);
    return errorResponse(
      "Turo Sync is switched off for this company. Ask Drive247 support to turn it on.",
      403,
    );
  }
  const nowIso = new Date().toISOString();

  // ---- 2. Provenance -----------------------------------------------------
  const singleReservation =
    body.reservation && typeof body.reservation === "object" && !Array.isArray(body.reservation)
      ? body.reservation as Record<string, unknown>
      : body.trip && typeof body.trip === "object" && !Array.isArray(body.trip)
      ? body.trip as Record<string, unknown>
      : null;

  const listed =
    Array.isArray(body.reservations) ? body.reservations
    : Array.isArray(body.trips) ? body.trips
    : null;

  const incoming: unknown[] = listed ?? (singleReservation ? [singleReservation as unknown] : []);
  const legacySingle = !listed && !!singleReservation;

  if (incoming.length > MAX_BATCH_RECORDS) {
    return errorResponse(
      `Too many reservations in one call (${incoming.length} > ${MAX_BATCH_RECORDS}). Send them a page at a time.`,
      413,
    );
  }

  /* ── STILL PRESENT, UNCHANGED ────────────────────────────────────────────
     Ids the extension read this run and found byte-identical to what it last
     had accepted, so it did not re-send the record itself.

     THIS FIELD IS A PRESENCE SIGNAL AND NOTHING ELSE. It can move
     last_seen_job_id forward and it can do nothing else — not a date, not a
     status, not a guest name. That restriction is load-bearing, because
     "unchanged" is the extension's opinion and the extension is the component
     most likely to be stale, confused, or three versions old. The worst a
     wrong opinion can do here is keep a block that should have been released,
     which ages out; the worst an unrestricted version could do is overwrite a
     real row with an assumption.

     It is equally load-bearing that this exists AT ALL. Reconcile decides
     absence by `last_seen_job_id !== jobId` (turo-bridge-reconcile:780), so an
     extension that simply skipped unchanged records would report every steady
     booking as missing and walk them toward release. Skipping the payload is
     safe; skipping the id is not. */
  const stillPresent = Array.isArray(body.seen_reservation_ids)
    ? [...new Set(
        (body.seen_reservation_ids as unknown[])
          .map((v) => asText(v, 200))
          .filter((v): v is string => !!v),
      )]
    : [];
  if (stillPresent.length > MAX_BATCH_RECORDS) {
    return errorResponse(
      `Too many ids in one call (${stillPresent.length} > ${MAX_BATCH_RECORDS}).`,
      413,
    );
  }
  if (!listed && !singleReservation && stillPresent.length === 0) {
    return errorResponse("Nothing to record: no reservations and no seen ids.", 400);
  }

  const declaredSource =
    asText(singleReservation?.source, 20) ??
    asText(body.source, 20) ??
    asText(asJsonObject(body.job).source, 20);
  const source = normaliseSource(declaredSource);
  if (source === "invalid") {
    return errorResponse("`source` must be 'turo' (live) or 'fixture' (bundled demo data).", 400);
  }
  // Absent means live: the fixture path always labels itself explicitly.
  const resolvedSource = source ?? "turo";
  if (!SOURCES.has(resolvedSource)) return errorResponse("Unrecognised `source`.", 400);

  // ---- 3. The run --------------------------------------------------------
  const job = asJsonObject(body.job);
  const jobKindRaw = asText(job.kind ?? job.job_kind, 30);
  const jobKind = jobKindRaw && JOB_KINDS.has(jobKindRaw)
    ? jobKindRaw
    : legacySingle ? "manual_single" : "trips";

  const readerOutcomeRaw = asText(job.reader_outcome ?? job.outcome, 30);
  const readerOutcome = readerOutcomeRaw && READER_OUTCOMES.has(readerOutcomeRaw) ? readerOutcomeRaw : null;
  if (readerOutcomeRaw && !readerOutcome) {
    // An unrecognised outcome is not defaulted to OK. It is recorded as UNKNOWN
    // below, which is NOT writeSafe — the safe direction for a value we have
    // never seen.
    console.warn(`[TURO-BRIDGE] unrecognised reader_outcome '${readerOutcomeRaw}'`);
  }
  const effectiveOutcome = readerOutcomeRaw ? (readerOutcome ?? "UNKNOWN") : null;

  const degradedReasonRaw = asText(job.degraded_reason, 40);
  const degradedReason = degradedReasonRaw
    // The vocabulary is a CLOSED CHECK list written against failures we
    // PREDICTED, not observed. An unrecognised one becomes 'unknown' rather
    // than being dropped: a failure we cannot name is still a failure, and
    // 'unknown' is not authoritative either.
    ? (DEGRADED_REASONS.has(degradedReasonRaw) ? degradedReasonRaw : "unknown")
    : null;

  const { writeSafe, why: unsafeReason } = resolveWriteSafety(effectiveOutcome, job.write_safe);

  const fingerprint = asFingerprint(job.turo_account_fingerprint);
  const accountRef = asText(job.turo_account_ref, 200);

  // Observations only. completeness / is_authoritative / observed_complete /
  // progress_denominator are GENERATED ALWAYS and are not writable from here —
  // by anyone, service_role included.
  const jobObservations: Record<string, unknown> = {
    tenant_id: resolvedTenantId,
    /* Nullable by design (03-foundation-schema.sql:121). A run authorised by a
       Drive247 sign-in has no token row to point at, and inventing one would be
       a lie in the audit trail. */
    token_id: pairing?.id ?? null,
    job_kind: jobKind,
    source: resolvedSource,
    saw_end_of_feed: asBool(job.saw_end_of_feed),
    degraded_reason: degradedReason,
    http_error_count: asInt(job.http_error_count) ?? 0,
    parse_failure_count: asInt(job.parse_failure_count) ?? 0,
    pages_fetched: asInt(job.pages_fetched) ?? 0,
    records_seen: asInt(job.records_seen) ?? incoming.length,
    raw_item_count: asInt(job.raw_item_count),
    reader_outcome: effectiveOutcome,
    // feed_reported_total is captured and NEVER used as a denominator: it
    // arrives from the same possibly-degraded surface as the records.
    feed_reported_total: asInt(job.feed_reported_total),
    requested_window_start: asTimestamp(job.requested_window_start),
    requested_window_end: asTimestamp(job.requested_window_end),
    window_start: asTimestamp(job.window_start),
    window_end: asTimestamp(job.window_end),
    observed_turo_vehicle_ids: asStringArray(job.observed_turo_vehicle_ids),
    turo_account_fingerprint: fingerprint,
    turo_account_ref: accountRef,
    heartbeat_at: nowIso,
    updated_at: nowIso,
  };

  const finalize = asBool(job.finalize ?? job.finalise ?? (legacySingle ? true : false));

  // ---- 3a. Open or continue the run --------------------------------------
  let jobId = asText(job.job_id ?? job.id, 64);
  const isContinuation = jobId !== null;
  let jobRow: Record<string, unknown> | null = null;

  if (jobId) {
    const { data: existingJob, error: jobReadError } = await supabase
      .from("turo_sync_jobs")
      .select("id, tenant_id, state, records_seen, records_ingested, parsed_count, pages_fetched, observed_turo_vehicle_ids")
      .eq("id", jobId)
      .maybeSingle();

    if (jobReadError) {
      console.error("[TURO-BRIDGE] job lookup failed:", jobReadError.message);
      return errorResponse("Could not read the sync run.", 500);
    }
    // A job id from the body that is not ours is not an error we explain — it
    // is simply not found. Cross-tenant probing gets nothing back.
    if (!existingJob || existingJob.tenant_id !== resolvedTenantId) {
      return errorResponse("Unknown sync run.", 404);
    }
    if (existingJob.state !== "running") {
      return errorResponse(
        `Sync run ${jobId} is already ${existingJob.state}. A finished run's evidence is immutable — start a new one.`,
        409,
      );
    }
    jobRow = existingJob as Record<string, unknown>;
  } else {
    // Cumulative counters start at this page's numbers.
    const openRun = () =>
      supabase
        .from("turo_sync_jobs")
        .insert({ ...jobObservations, state: "running", started_at: nowIso, records_ingested: 0, parsed_count: 0 })
        .select("id, tenant_id, state, records_seen, records_ingested, parsed_count, pages_fetched, observed_turo_vehicle_ids")
        .single();
    let { data: created, error: createError } = await openRun();

    // A run whose browser went away stays 'running' until something retires
    // it, and until then this tenant cannot sync at all. If the run in the way
    // has lost its heartbeat (the reaper's own rule), retire it here the way
    // turo_reap_stale_sync_jobs() would, then try once more.
    if (createError?.code === "23505" && await abandonStaleRun(supabase, resolvedTenantId, jobKind)) {
      ({ data: created, error: createError } = await openRun());
    }

    if (createError) {
      // The partial unique index turo_sync_jobs_one_running_per_kind means a
      // second concurrent run of the same kind for one tenant is refused. That
      // is deliberate: two readers racing over one Turo session produce two
      // half-windows and neither is authoritative.
      if (createError.code === "23505") {
        return errorResponse(
          "A sync of this kind is already running for this account. Wait for it to finish, or let the reaper retire it.",
          409,
        );
      }
      // 23514 from the §7 guard = the account fingerprint pin. One Chrome
      // profile can hold one Turo cookie jar and be paired to two Drive247
      // tenants over its life; syncing A's trips into B is the worst outcome
      // available in this system, so it is refused rather than warned about.
      if (createError.code === "23514") {
        console.error("[TURO-BRIDGE] run refused by a guard:", createError.message);
        return errorResponse(createError.message, 409);
      }
      console.error("[TURO-BRIDGE] could not open sync run:", createError.message);
      return errorResponse("Could not open the sync run.", 500);
    }
    jobRow = created as Record<string, unknown>;
    jobId = created!.id as string;
  }

  // ---- 3b. Page receipts -------------------------------------------------
  // url_path is a PATH ONLY. A session-bearing query string must never be
  // persisted, and observed_keys holds TOP-LEVEL KEY NAMES ONLY — enough to
  // diagnose a rename, never enough to leak a guest.
  const pages = Array.isArray(job.pages) ? job.pages.slice(0, MAX_PAGES_PER_CALL) : [];
  if (pages.length > 0) {
    const pageRows = pages.map((p) => {
      const page = asJsonObject(p);
      const rawPath = asText(page.url_path ?? page.path, 300) ?? "";
      const prRaw = asText(page.degraded_reason, 40);
      return {
        tenant_id: resolvedTenantId,
        job_id: jobId,
        seq: asInt(page.seq ?? page.index) ?? 0,
        requested_at: asTimestamp(page.requested_at) ?? nowIso,
        url_path: rawPath.split("?")[0].slice(0, 300) || null,
        http_status: asInt(page.http_status, 0, 999),
        byte_count: asInt(page.byte_count),
        record_count: asInt(page.record_count),
        cursor_in: asText(page.cursor_in, 400),
        cursor_out: asText(page.cursor_out, 400),
        degraded_reason: prRaw ? (DEGRADED_REASONS.has(prRaw) ? prRaw : "unknown") : null,
        observed_keys: asStringArray(page.observed_keys, 200, 120),
      };
    });
    const { error: pageError } = await supabase
      .from("turo_sync_job_pages")
      .upsert(pageRows, { onConflict: "job_id,seq" });
    if (pageError) {
      // A lost page receipt costs diagnosis, not correctness. Never fail an
      // ingest that could otherwise land real bookings.
      console.error("[TURO-BRIDGE] page receipts failed:", pageError.message);
    }
  }

  // ---- 4. THE DEGRADED-RUN GATE ------------------------------------------
  // Not writeSafe => ZERO reservation rows. The run row is still written and
  // finalised, because a degradation nobody can see is a degradation nobody
  // fixes.
  if (!writeSafe) {
    const { error: finErr } = await supabase
      .from("turo_sync_jobs")
      .update({
        ...jobObservations,
        state: "failed",
        finished_at: nowIso,
        // failure_needs_reason CHECK: a failed run must name a reason.
        degraded_reason: degradedReason ?? mapOutcomeToReason(effectiveOutcome),
        // ⚠ NEVER let records_seen fall below what earlier pages already
        //   ingested: turo_sync_jobs_ingested_le_seen would reject the update
        //   and a degraded read would surface as a 500 instead of the honest
        //   "nothing was written" this branch exists to return.
        records_seen: Math.max(
          asInt(jobRow?.records_seen) ?? 0,
          asInt(jobRow?.records_ingested) ?? 0,
          asInt(job.records_seen) ?? 0,
        ),
        records_ingested: (asInt(jobRow?.records_ingested) ?? 0),
        parsed_count: (asInt(jobRow?.parsed_count) ?? 0),
        notes: unsafeReason,
      })
      .eq("id", jobId)
      .eq("tenant_id", resolvedTenantId);
    if (finErr) console.error("[TURO-BRIDGE] could not finalise a degraded run:", finErr.message);

    console.warn(`[TURO-BRIDGE] degraded run ${jobId} wrote nothing: ${unsafeReason}`);
    return jsonResponse({
      ok: true,
      success: true,
      job_id: jobId,
      write_safe: false,
      wrote_nothing_because: unsafeReason,
      counts: { received: incoming.length, created: 0, updated: 0, rejected: 0 },
      results: [],
      // Said plainly, because this is the message that stops an operator
      // concluding their Turo calendar is empty.
      advice:
        "This read could not be trusted, so nothing was written and nothing was released. " +
        "Existing availability blocks are untouched. Open turo.com in a normal tab, " +
        "confirm you are signed in as the host, then sync again.",
    }, 200);
  }

  // ---- 5. Normalise ------------------------------------------------------
  const parserVersion = asText(body.parser_version ?? job.parser_version, 40);
  const rows: Record<string, unknown>[] = [];
  const results: Record<string, unknown>[] = [];
  const seenIds = new Set<string>();
  /** new -> old claims, applied to the PREDECESSOR after the batch lands. */
  const supersessions: { predecessor: string; successor: string }[] = [];

  for (const item of incoming) {
    const n = normaliseReservation(item, resolvedTenantId, resolvedSource, jobId, parserVersion, nowIso);
    if (!n.ok) {
      results.push({
        reservation_id: n.reservationId,
        action: "rejected",
        reason: n.reason,
        // The keys the payload DID carry. If Turo renamed the id field, this is
        // where you read its new name.
        observed_keys: n.observedKeys.slice(0, 60),
      });
      continue;
    }
    // A page replayed after an MV3 kill can carry the same trip twice. Last one
    // wins locally so the upsert does not see a duplicate key in one statement.
    if (seenIds.has(n.reservationId)) {
      const idx = rows.findIndex((r) => r.reservation_id === n.reservationId);
      if (idx >= 0) rows[idx] = n.row;
    } else {
      seenIds.add(n.reservationId);
      rows.push(n.row);
    }
    if (n.supersedes && n.supersedes !== n.reservationId) {
      supersessions.push({ predecessor: n.supersedes, successor: n.reservationId });
    }
    results.push({ reservation_id: n.reservationId, action: "pending", unknown_fields: n.unknowns.slice(0, 40) });
  }

  // ---- 6. Which of these did we already hold? ----------------------------
  // Read BEFORE the write: PostgREST cannot report which branch an upsert took,
  // and per-record outcome is part of this endpoint's contract.
  const existingIds = new Set<string>();
  if (seenIds.size > 0) {
    const ids = [...seenIds];
    for (let i = 0; i < ids.length; i += 200) {
      const { data: found } = await supabase
        .from("turo_bridge_reservations")
        .select("reservation_id")
        .eq("tenant_id", resolvedTenantId)
        .in("reservation_id", ids.slice(i, i + 200));
      for (const r of found ?? []) existingIds.add(r.reservation_id as string);
    }
  }

  // first_seen_job_id is stamped only on rows we have never held. On an upsert
  // PostgREST sends every column, so setting it unconditionally would rewrite
  // history on every re-sync.
  for (const r of rows) {
    if (!existingIds.has(r.reservation_id as string)) r.first_seen_job_id = jobId;
  }

  // ---- 7. Upsert on the tenant-scoped unique key -------------------------
  let saved: Record<string, unknown>[] = [];
  let writeFailure: string | null = null;

  if (rows.length > 0) {
    const { data, error: writeError } = await supabase
      .from("turo_bridge_reservations")
      .upsert(rows, { onConflict: "tenant_id,reservation_id" })
      .select(
        "id, reservation_id, source, guest_name, turo_guest_id, vehicle_label, vehicle_plate, starts_at, ends_at, status, turo_status, sync_state, presence_state, total_amount, currency, synced_at",
      );

    if (writeError) {
      console.error("[TURO-BRIDGE] batch upsert failed:", writeError.message);
      // ⚠ ALL-OR-NOTHING, ON PURPOSE. PostgREST runs one upsert as one
      // statement, so a constraint violation on any row rolls back the whole
      // batch. Retrying row-by-row here would turn one loud failure into a
      // half-written page, and a half-written page is exactly the state that
      // makes a later reconcile think trips have vanished. Report and stop.
      writeFailure = writeError.message;
    } else {
      saved = (data ?? []) as Record<string, unknown>[];
    }
  }

  if (writeFailure) {
    await supabase
      .from("turo_sync_jobs")
      .update({
        ...jobObservations,
        state: "failed",
        finished_at: nowIso,
        degraded_reason: degradedReason ?? "unknown",
        records_seen: Math.max(
          asInt(jobRow?.records_seen) ?? 0,
          asInt(jobRow?.records_ingested) ?? 0,
          asInt(job.records_seen) ?? 0,
        ),
        notes: `batch write failed: ${writeFailure}`,
      })
      .eq("id", jobId)
      .eq("tenant_id", resolvedTenantId);

    return jsonResponse({
      ok: false,
      success: false,
      job_id: jobId,
      error: "Could not save the reservations.",
      detail: writeFailure,
      counts: { received: incoming.length, created: 0, updated: 0, rejected: results.filter((r) => r.action === "rejected").length },
      results,
    }, 500);
  }

  // ---- 7b. Succession, stamped on the PREDECESSOR ------------------------
  // A reissued trip is a NEW row plus a forward pointer on the OLD one — never
  // an in-place rename of reservation_id, which the §7 guard refuses outright.
  //
  // Only ever stamped when the predecessor does not already carry one: a later
  // read must not silently re-target an existing succession, and a block that
  // is already following one chain must not be quietly handed to another.
  // presence_state is deliberately NOT touched here. Ingest records what the
  // feed said; reconcile is the only thing that draws conclusions from it.
  const supersessionResults: Record<string, unknown>[] = [];
  for (const link of supersessions) {
    if (link.predecessor === link.successor) continue;
    const { data: stamped, error: supError } = await supabase
      .from("turo_bridge_reservations")
      .update({ superseded_by_reservation_id: link.successor, superseded_at: nowIso, updated_at: nowIso })
      .eq("tenant_id", resolvedTenantId)
      .eq("reservation_id", link.predecessor)
      .is("superseded_by_reservation_id", null)
      .select("id");
    if (supError) {
      // Never fatal: the successor has already landed, which is the half that
      // keeps the car blocked. A missing link costs a review item, not a car.
      console.error("[TURO-BRIDGE] succession stamp failed:", supError.message);
      supersessionResults.push({ ...link, linked: false, because: supError.message });
    } else {
      supersessionResults.push({
        ...link,
        linked: (stamped ?? []).length > 0,
        because: (stamped ?? []).length > 0
          ? null
          : "the earlier trip is not staged here, or it is already linked to a different successor",
      });
    }
  }

  const savedById = new Map(saved.map((s) => [s.reservation_id as string, s]));
  let created = 0;
  let updated = 0;
  for (const r of results) {
    if (r.action !== "pending") continue;
    const id = r.reservation_id as string;
    if (existingIds.has(id)) { r.action = "updated"; updated++; } else { r.action = "created"; created++; }
    const s = savedById.get(id);
    if (s) { r.row_id = s.id; r.sync_state = s.sync_state; r.presence_state = s.presence_state; }
  }
  const rejected = results.filter((r) => r.action === "rejected").length;

  /* Declared HERE, above the block that assigns it. It previously sat beside
     `touched` further down, which put the assignment below in the temporal dead
     zone -- the guests were written and the request then died with a bare 500,
     which is the worst shape of bug: the work lands and the caller is told it
     failed. */
  let stagedGuests = 0;

  // ---- 7b2. Stage the guests as customers --------------------------------
  //
  // turo_bridge_customers existed, the portal read it, and NOTHING EVER WROTE
  // IT — 0 rows against 10 staged reservations. The customers surface was a
  // table that could only ever be empty.
  //
  // Derived here from the reservations that just landed rather than sent as a
  // second payload by the extension, for three reasons: the wire format does
  // not change, an older extension starts populating customers the moment this
  // deploys, and the guest identity can never disagree with the booking it came
  // from because there is only one copy of it.
  //
  // MATCHING IS NOT DONE HERE. Rows land as 'unmatched' with matched_customer_id
  // NULL, which is what turo_bridge_customers_unmatched_has_no_target insists
  // on. Deciding that a Turo guest IS a particular Drive247 customer merges two
  // people's histories, and that is an operator's decision made in the portal —
  // the same reasoning that keeps confirmed_by NOT NULL on the vehicle map.
  if (saved.length > 0) {
    /* One row per guest, not per booking: a guest with three trips is one
       customer. Keyed on the Turo guest id when there is one, and otherwise on
       the normalised name, which is the only other identity Turo gives us. */
    const guests = new Map<string, Record<string, unknown>>();
    for (const row of saved) {
      const guestId = asText(row.turo_guest_id, 200);
      const name = asText(row.guest_name, 200);
      if (!guestId && !name) continue;              // nothing to identify them by

      /* THE DATABASE GENERATES THIS KEY; we only mirror it.
         match_key is GENERATED ALWAYS as
             gid:<lower(trim(turo_guest_id))>   when there is a guest id
             nm:<turo_norm_label(display_name)> otherwise
         so the expression below exists purely to dedupe WITHIN this batch and
         to ask which keys we already hold. Sending the column is an error --
         "cannot insert a non-DEFAULT value into a generated column" -- and that
         is the schema doing the right thing: guest identity is derived, not
         asserted by whichever client happened to call. */
      const key = guestId ? "gid:" + guestId.trim().toLowerCase() : "nm:" + normaliseName(name as string);
      if (key === "nm:") continue;

      const existing = guests.get(key);
      if (existing) {
        // Keep the fullest identity we saw across the batch.
        if (!existing.turo_guest_id && guestId) existing.turo_guest_id = guestId;
        if (!existing.display_name && name) existing.display_name = name;
        continue;
      }
      guests.set(key, {
        tenant_id: resolvedTenantId,
        turo_guest_id: guestId,
        display_name: name,
        /* display_name_norm and match_key are BOTH generated columns. Supplying
           either is rejected outright, so they are deliberately absent here. */
        match_state: "unmatched",
        last_seen_job_id: jobId,
        last_seen_at: nowIso,
        updated_at: nowIso,
        /* Provenance, so a support question can be answered without guessing
           which sync a guest arrived on. */
        raw: { source: resolvedSource, first_reservation_id: row.reservation_id },
      });
    }

    if (guests.size > 0) {
      const rows = [...guests.values()];
      /* first_seen_job_id only on rows we have never held, exactly as
         reservations do it — otherwise every re-sync rewrites history. */
      const keys = [...guests.keys()];
      const { data: known } = await supabase
        .from("turo_bridge_customers")
        .select("match_key")
        .eq("tenant_id", resolvedTenantId)
        .in("match_key", keys);
      const knownKeys = new Set((known ?? []).map((k) => k.match_key as string));
      let i = 0;
      for (const k of guests.keys()) { if (!knownKeys.has(k)) rows[i].first_seen_job_id = jobId; i++; }

      const { error: custError } = await supabase
        .from("turo_bridge_customers")
        .upsert(rows, { onConflict: "tenant_id,match_key" });
      if (custError) {
        /* NEVER FATAL. The reservations already landed and they are the
           valuable half; a guest row that failed to stage costs a name in a
           list, not a booking. */
        console.error("[TURO-BRIDGE] guest staging failed:", custError.message);
      } else {
        stagedGuests = guests.size;
      }
    }
  }

  // ---- 7c. Touch the rows that were present and unchanged ----------------
  // Reached only past the degraded gate in section 4, so a read we could not
  // trust never advances anyone's presence.
  //
  // Scoped to `tenant_id` like every other statement in this file. A caller who
  // guessed another tenant's reservation_id still touches nothing: the filter is
  // (tenant_id, reservation_id) and tenant_id came from the credential.
  let touched = 0;
  /* Unchanged ids that matched a row we hold and were not also sent in full
     this call. They count toward parsed_count below: a re-sync where nothing
     changed sends ONLY ids, and without this its parsed_count stays 0, so
     observed_complete is false and reconcile concludes nothing from a clean,
     complete read. */
  let touchedUnchanged = 0;
  /* Unchanged ids that matched NO row. Sent back as unknown_unchanged_ids so
     the extension forgets those digests and sends the full record next time.
     Without it a row removed on the server was never re-sent until the
     operator signed out of the extension (seen in ray1 testing, 5 Dec 2026). */
  const matchedUnchanged = new Set<string>();
  let touchFailed = false;
  if (stillPresent.length > 0) {
    for (let i = 0; i < stillPresent.length; i += 200) {
      const { data: bumped, error: touchErr } = await supabase
        .from("turo_bridge_reservations")
        .update({ last_seen_at: nowIso, last_seen_job_id: jobId })
        .eq("tenant_id", resolvedTenantId)
        .in("reservation_id", stillPresent.slice(i, i + 200))
        .select("id, reservation_id");
      if (touchErr) {
        touchFailed = true;
        /* NOT FATAL, and deliberately not silent. A missed touch means a live
           booking looks absent to the next reconcile, which is the direction
           that HOLDS a block rather than releases one — reconcile needs a
           positive read to release, and this failure produces the opposite of
           one. So the import still stands, and the log says what happened. */
        console.error("[TURO-BRIDGE] presence touch failed:", touchErr.message);
      } else {
        touched += (bumped ?? []).length;
        touchedUnchanged += (bumped ?? []).filter((b) => !seenIds.has(b.reservation_id as string)).length;
        for (const b of bumped ?? []) matchedUnchanged.add(b.reservation_id as string);
      }
    }
    if (touched < stillPresent.length) {
      /* Ids the extension believed we held and we do not. Almost always a row
         the operator deleted, or a fresh install syncing against a wiped
         table. Harmless — the next run re-sends the full record, because the
         extension only claims "unchanged" for records THIS install saw
         accepted — but worth a line when someone is reading logs. */
      console.warn(
        `[TURO-BRIDGE] run ${jobId}: ${stillPresent.length - touched} unchanged id(s) matched no row.`,
      );
    }
  }

  // ---- 8. Advance the run ------------------------------------------------
  // On a NEW run the insert already stamped this page's numbers, so only a
  // CONTINUATION adds to them. Getting this wrong double-counts page 1 and
  // makes a 3-trip fleet look like 6.
  const cumulativeIngested = (asInt(jobRow?.records_ingested) ?? 0) + rows.length;

  /* ── records_seen IS A RUNNING TOTAL, NOT A DELTA ──────────────────────────
     The client sends cursor.recordsAccepted (background.js:2510), which is the
     count for the WHOLE run so far and grows with every batch. This used to ADD
     incoming.length to it on each continuation, so a 71-trip walk that posts one
     record at a time finished with records_seen = 141: the running total, plus
     every record counted a second time on its way past.

     The damage was not cosmetic. completeness and is_authoritative are GENERATED
     from ingested against seen, so 42 of 141 read as a half-failed sync -- the
     panel said "99 of 141 could not be read", the release gate stayed shut, and
     no absence could ever be concluded. A real run looked broken because of
     arithmetic.

     Taking the maximum is what the degraded branch above already does, and it is
     the right shape for a running total: monotonic, idempotent under a replayed
     POST, and never below what we have actually written. */
  const cumulativeSeen = Math.max(
    asInt(jobRow?.records_seen) ?? 0,
    asInt(job.records_seen) ?? 0,
    cumulativeIngested,
    stillPresent.length,
  );
  const cumulativeParsed = (asInt(jobRow?.parsed_count) ?? 0) + rows.length + touchedUnchanged;
  const priorVehicles = asStringArray(jobRow?.observed_turo_vehicle_ids);
  const observedVehicles = [...new Set([
    ...priorVehicles,
    ...asStringArray(job.observed_turo_vehicle_ids),
    // A trip we positively read IS an observation of its vehicle. Without this
    // the release gate in 03 §7 (rule 3) can never be satisfied on a feed that
    // does not separately enumerate vehicles.
    ...rows.map((r) => r.turo_vehicle_id).filter((v): v is string => typeof v === "string" && v !== ""),
  ])];

  const jobUpdate: Record<string, unknown> = {
    ...jobObservations,
    // cumulativeParsed included so turo_sync_jobs_parsed_le_seen holds once
    // unchanged ids count as parsed. Neither is_authoritative nor
    // observed_complete reads records_seen.
    records_seen: Math.max(cumulativeSeen, cumulativeIngested, asInt(job.records_seen) ?? 0, incoming.length, cumulativeParsed),
    records_ingested: cumulativeIngested,
    parsed_count: cumulativeParsed,
    pages_fetched: Math.max(asInt(jobRow?.pages_fetched) ?? 0, asInt(job.pages_fetched) ?? 0, pages.length),
    observed_turo_vehicle_ids: observedVehicles,
  };

  if (finalize) {
    jobUpdate.state = "succeeded";
    jobUpdate.finished_at = nowIso;
    // A run may not claim to have reached the end of the feed AND report a
    // degraded reason: the generated columns would call that partial anyway,
    // but leaving the contradiction in the row misleads whoever reads it later.
    if (degradedReason) jobUpdate.saw_end_of_feed = false;
  }

  const { data: finishedJob, error: jobUpdateError } = await supabase
    .from("turo_sync_jobs")
    .update(jobUpdate)
    .eq("id", jobId)
    .eq("tenant_id", resolvedTenantId)
    .select("id, state, completeness, is_authoritative, observed_complete, degraded, progress_denominator, records_seen, records_ingested, parsed_count, window_start, window_end")
    .maybeSingle();

  if (jobUpdateError) {
    // The reservations already landed and that is the valuable half. A run row
    // that cannot be advanced simply never becomes authoritative, which is the
    // safe failure: nothing can be released on its evidence.
    console.error("[TURO-BRIDGE] could not advance the run:", jobUpdateError.message);
  }

  // ---- 8b. Bring imported rentals back in line with Turo -----------------
  // turo-bridge-promote's resync / resync_apply re-dates imported rentals and
  // closes the ones whose trip has ended, but nothing called it, so imported
  // rentals never followed Turo. Run it here once a full trips sync finishes
  // cleanly. Best effort, after the response where the runtime allows: it can
  // never fail or slow this import.
  //
  // promote only accepts a signed-in Drive247 user (it records an actor on
  // every change), so it runs with the caller's own sign-in. A pairing-token
  // only sync has no person to act as and is skipped.
  let resyncNote: string | null = null;
  if (finalize && !jobUpdateError && finishedJob?.state === "succeeded" && jobKind === "trips" && resolvedSource === "turo") {
    if (credentialKind === "pairing_token" || !authHeader) {
      resyncNote = "skipped: no Drive247 sign-in on this sync";
      console.log(`[TURO-BRIDGE] run ${jobId}: rental resync skipped (pairing token only, no signed-in user)`);
    } else {
      resyncNote = "started";
      const work = resyncImportedRentals(supabaseUrl, authHeader, resolvedTenantId, jobId as string);
      const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(work);
      else await work;
    }
  }

  // Best effort — a failed touch must never fail an import that already landed.
  // Skipped entirely on the session path: there is no token row to touch, and
  // "when was this token last used" must stay honest about tokens only.
  if (pairing) {
    const { error: touchError } = await supabase
      .from("turo_bridge_tokens")
      .update({ last_used_at: nowIso })
      .eq("id", pairing.id);
    if (touchError) console.error("[TURO-BRIDGE] last_used_at touch failed:", touchError.message);
  }

  // Display name for the popup's "Synced to <tenant>" line. Fetched AFTER the
  // write so a slow/failed tenant read can never cost us a landed reservation.
  // `tenants` has no `name` column — company_name is the display name.
  const { data: tenant } = await supabase
    .from("tenants")
    .select("slug, company_name")
    .eq("id", resolvedTenantId)
    .maybeSingle();
  const tenantName =
    (tenant?.company_name as string | null) ?? (tenant?.slug as string | null) ?? "Drive247";

  console.log(
    `[TURO-BRIDGE] run ${jobId}: +${created} new, ${updated} updated, ${rejected} rejected ` +
      (touched ? ` (+${touched} unchanged)` : "") +
      (stagedGuests ? ` (${stagedGuests} guest${stagedGuests === 1 ? "" : "s"})` : "") +
      ` (source=${resolvedSource}, tenant ${resolvedTenantId}, auth ${credentialKind}` +
        (pairing ? `, token column '${pairing.column_used}'` : "") + ")",
  );

  // ---- 9. Respond --------------------------------------------------------
  const authoritative = finishedJob?.is_authoritative === true;
  const payload: Record<string, unknown> = {
    ok: true,
    success: true,
    job_id: jobId,
    write_safe: true,
    tenantName,
    counts: { received: incoming.length, created, updated, rejected },
    results,
    supersessions: supersessionResults,
    rental_resync: resyncNote,
    // Only ids we are sure about: a failed touch leaves matchedUnchanged short,
    // so nothing is reported when any chunk errored (see touchFailed).
    unknown_unchanged_ids: touchFailed ? [] : stillPresent.filter((id) => !matchedUnchanged.has(id) && !seenIds.has(id)),
    run: finishedJob
      ? {
          state: finishedJob.state,
          completeness: finishedJob.completeness,
          is_authoritative: finishedJob.is_authoritative,
          observed_complete: finishedJob.observed_complete,
          degraded: finishedJob.degraded,
          // NULL unless the run is genuinely complete. A progress bar that
          // divides by this renders nothing on a truncated read instead of a
          // confident 8/8 green.
          progress_denominator: finishedJob.progress_denominator,
          records_seen: finishedJob.records_seen,
          /* THE OTHER HALF OF is_authoritative. The generated column compares
             ingested against seen, so a client shown only `records_seen` can
             report that a run was refused but not by how much -- and "Drive247
             read this sync as incomplete" without a number is a dead end for
             whoever has to act on it. Sending both lets the popup say
             "3 of 12 could not be read", which points straight at the cause. */
          records_ingested: finishedJob.records_ingested,
          parsed_count: finishedJob.parsed_count,
        }
      : null,
    // The one sentence an operator needs. Never the word "complete" unless the
    // database itself said so.
    coverage_note: !finalize
      ? "Page accepted. The run is still open."
      : authoritative
      ? "This read reached the end of the feed cleanly and can be used as evidence."
      : "Records were saved, but this read could not prove it saw everything — so nothing will be released on its evidence.",
  };

  // Legacy single-reservation shape, preserved byte-for-byte for the shipped
  // popup and use-turo-bridge.ts.
  if (legacySingle) {
    const only = saved[0] ?? null;
    payload.action = created ? "created" : updated ? "updated" : "rejected";
    payload.reservation = only;
  }

  return jsonResponse(payload);
});

/** turo_reap_stale_sync_jobs()'s default: 5 minutes without a heartbeat. */
const STALE_RUN_MS = 5 * 60 * 1000;

/**
 * Retires this tenant's running job of this kind if its heartbeat is stale,
 * exactly as turo_reap_stale_sync_jobs() does (state 'abandoned', finished_at,
 * degraded_reason kept or 'heartbeat_lost', a line in notes). The heartbeat
 * test is repeated in the UPDATE so a run that just woke up is left alone.
 * Returns true when a run was retired.
 */
async function abandonStaleRun(supabase: SupabaseClient, tenantId: string, jobKind: string): Promise<boolean> {
  const cutoffIso = new Date(Date.now() - STALE_RUN_MS).toISOString();
  const { data: stale, error } = await supabase
    .from("turo_sync_jobs")
    .select("id, degraded_reason, notes")
    .eq("tenant_id", tenantId)
    .eq("job_kind", jobKind)
    .eq("state", "running")
    .lt("heartbeat_at", cutoffIso)
    .maybeSingle();
  if (error) {
    console.error("[TURO-BRIDGE] stale run lookup failed:", error.message);
    return false;
  }
  if (!stale) return false;

  const nowIso = new Date().toISOString();
  const { data: retired, error: retireError } = await supabase
    .from("turo_sync_jobs")
    .update({
      state: "abandoned",
      finished_at: nowIso,
      degraded_reason: (stale.degraded_reason as string | null) ?? "heartbeat_lost",
      notes: (stale.notes ? `${stale.notes}\n` : "") +
        `Reaped at ${nowIso} after 00:05:00 without a heartbeat (a new sync was waiting).`,
      updated_at: nowIso,
    })
    .eq("id", stale.id)
    .eq("tenant_id", tenantId)
    .eq("state", "running")
    .lt("heartbeat_at", cutoffIso)
    .select("id");
  if (retireError) {
    console.error("[TURO-BRIDGE] could not retire stale run:", retireError.message);
    return false;
  }
  const done = (retired ?? []).length > 0;
  if (done) console.warn(`[TURO-BRIDGE] tenant ${tenantId}: retired stale ${jobKind} run ${stale.id} to let a new sync start`);
  return done;
}

/**
 * Calls turo-bridge-promote `resync` (the plan) and then `resync_apply` with
 * that plan's hash, as the signed-in caller. tenant_id is sent only for a
 * super admin's benefit: promote reads it solely when the account has no
 * tenant of its own, and ignores it otherwise. Never throws.
 */
async function resyncImportedRentals(
  supabaseUrl: string,
  authHeader: string,
  tenantId: string,
  jobId: string,
): Promise<void> {
  const url = `${supabaseUrl}/functions/v1/turo-bridge-promote`;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const call = async (body: Record<string, unknown>) => {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        ...(anonKey ? { apikey: anonKey } : {}),
      },
      body: JSON.stringify({ ...body, tenant_id: tenantId }),
      signal: AbortSignal.timeout(30_000),
    });
    let json: Record<string, unknown> | null = null;
    try { json = await res.json(); } catch { /* not JSON */ }
    return { status: res.status, json };
  };

  try {
    const plan = await call({ action: "resync" });
    const planHash = asText(plan.json?.plan_hash, 128);
    if (plan.status !== 200 || !planHash) {
      console.error(
        `[TURO-BRIDGE] run ${jobId}: rental resync plan refused (${plan.status}): ` +
          (asText(plan.json?.error, 300) ?? asText(plan.json?.message, 300) ?? "no detail"),
      );
      return;
    }
    const total = asInt(asJsonObject(plan.json?.counts).total) ?? 0;
    if (total === 0) {
      console.log(`[TURO-BRIDGE] run ${jobId}: rental resync found nothing to change`);
      return;
    }
    const applied = await call({ action: "resync_apply", plan_hash: planHash });
    console.log(
      `[TURO-BRIDGE] run ${jobId}: rental resync apply (${applied.status}): ` +
        (asText(applied.json?.message, 300) ?? asText(applied.json?.error, 300) ?? "no detail"),
    );
  } catch (e) {
    console.error(`[TURO-BRIDGE] run ${jobId}: rental resync failed:`, e instanceof Error ? e.message : String(e));
  }
}

/** A failed run must name a reason (turo_sync_jobs_failure_needs_reason). */
function mapOutcomeToReason(outcome: string | null): string {
  switch (outcome) {
    case "EMPTY_UNCONFIRMED": return "waf_empty_200";
    case "BOT_BLOCKED": return "waf_challenge";
    case "NOT_LOGGED_IN": return "not_signed_in";
    case "RATE_LIMITED": return "http_error";
    case "UNREACHABLE": return "http_error";
    case "SHAPE_CHANGED": return "shape_unrecognised";
    case "UNPARSEABLE": return "shape_unrecognised";
    default: return "unknown";
  }
}
