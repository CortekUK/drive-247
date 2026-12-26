/* ─────────────────────────────────────────────────────────────────────────────
 * Customer record v2 — everything the screen works out for itself.
 *
 * These live in one file because more than one place reads each of them, and a
 * number derived twice is a number that eventually disagrees with itself. The
 * Money tab, the line at the top of the page and the amber banners all come
 * from here.
 * ────────────────────────────────────────────────────────────────────────── */

import { formatCurrency } from "@/lib/format-utils";
import { owedCents, receivedCents, toCents } from "@/lib/customer-rules";
import { addressOf, fmtDate } from "./kit";
import type { Drift } from "./kit";
import type { CustomerRecord } from "./types";

export const moneyIn = (currency: string) => (n: number) =>
  formatCurrency(n, currency, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const signedMoney = (n: number, money: (v: number) => string) =>
  n < 0 ? `−${money(Math.abs(n))}` : money(n);

/* ══════════════════════════════════════════════════════════════════════════
   Money
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * The numbers the Money tab and the line at the top of the page both read (feat-024 spec 04).
 *
 * Worked in whole cents through the shared rules in
 * supabase/functions/_shared/customer-money-rules.ts, the same ones the
 * customer list and the CSV export use, so one customer shows one number.
 *
 * - outstanding = what is left unpaid on the charges (`remaining_amount`).
 * - received    = payments less refunds.
 * - refunded    = money given back. A refund is never "written off" and never
 *                 lowers what is owed.
 * Returned in dollars for display.
 */
export function ledgerTotals(c: CustomerRecord) {
  const abs = (n: number) => Math.abs(toCents(n));
  const chargeRows = c.ledger.filter((r) => r.kind === "charge");
  const payments = c.paymentCents ?? c.ledger.filter((r) => r.kind === "payment").map((r) => abs(r.amount));
  const refunds = c.ledger.filter((r) => r.kind === "refund").map((r) => abs(r.amount));

  const chargesC = chargeRows.reduce((sum, r) => sum + abs(r.amount), 0);
  const owedC = owedCents(chargeRows.map((r) => toCents(r.remaining ?? r.amount)));
  const receivedC = receivedCents(payments, refunds);
  const refundedC = refunds.reduce((sum, n) => sum + n, 0);
  /** Money that arrived but has not been pointed at a charge yet. */
  const creditC = c.ledger.reduce((sum, r) => sum + toCents(r.unallocated ?? 0), 0);

  return {
    charges: chargesC / 100,
    received: receivedC / 100,
    refunded: refundedC / 100,
    credit: creditC / 100,
    outstanding: owedC / 100,
    net: (owedC - creditC) / 100,
  };
}

/* ══════════════════════════════════════════════════════════════════════════
   Staleness — the two outputs that can fall behind their inputs
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * What the verdict promised, against what the record says now.
 *
 * This needs no new column and no snapshot of our own:
 * `identity_verifications` already stores document_number, first_name,
 * last_name, date_of_birth and address as the provider read them at the moment
 * it decided. Those values ARE the snapshot, and this function is the whole
 * mechanism behind the amber banner.
 *
 * Licence EXPIRY is deliberately not compared. There is no expiry column on
 * `customers` for it to drift against — the verification row is the only place
 * the date exists, so it is displayed from there and cannot disagree with
 * itself.
 */
export function verificationDrift(c: CustomerRecord): Drift[] {
  const ex = c.ai.extracted;
  if (c.ai.state !== "passed" || !ex) return [];

  const [first = "", ...rest] = c.identity.name.trim().split(/\s+/);
  const last = rest.join(" ");
  const accepted = c.ai.acceptedBaseline || {};

  const out: Drift[] = [];
  // Values stay SHORT — the banner strikes the "was" through, and a struck-out
  // sentence is unreadable. Blanks on either side are skipped rather than
  // reported: a provider that never read a field has not disagreed about it.
  const cmp = (key: string, label: string, was: string, now: string) => {
    if (!was.trim() || !now.trim()) return;
    if (was.trim().toLowerCase() === now.trim().toLowerCase()) return;
    // Someone has already looked at exactly this value and let the verdict
    // stand. Raising it again every time the page opens is how a warning
    // becomes furniture.
    if ((accepted[key] ?? "").trim().toLowerCase() === now.trim().toLowerCase()) return;
    out.push({ label, was, now });
  };

  cmp("documentNumber", "License number", ex.documentNumber, c.licence.number);
  cmp("firstName", "First name", ex.firstName, first);
  cmp("lastName", "Last name", ex.lastName, last);
  cmp("dob", "Date of birth", fmtDate(ex.dob), fmtDate(c.identity.dob));
  cmp("address", "Address", ex.address, addressOf(c.identity));
  return out;
}

/** The values a "verdict still stands" decision would be recorded against. */
export function currentBaseline(c: CustomerRecord): Record<string, string> {
  const [first = "", ...rest] = c.identity.name.trim().split(/\s+/);
  return {
    documentNumber: c.licence.number,
    firstName: first,
    lastName: rest.join(" "),
    dob: fmtDate(c.identity.dob),
    address: addressOf(c.identity),
  };
}

export const reviewAverage = (c: CustomerRecord) =>
  c.reviews.length ? c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length : 0;

/**
 * The summary against the set it was written from. Both numbers are stored
 * beside the paragraph, so this needs nothing new either.
 */
export function summaryDrift(c: CustomerRecord): Drift[] {
  if (!c.summary || c.summary.basedOn === c.reviews.length) return [];
  return [
    { label: "Review count", was: `${c.summary.basedOn} review${c.summary.basedOn === 1 ? "" : "s"}`, now: `${c.reviews.length} review${c.reviews.length === 1 ? "" : "s"}` },
    {
      label: "Average rating",
      was: `${c.summary.avg.toFixed(1)} / 10`,
      now: `${reviewAverage(c).toFixed(1)} / 10`,
    },
  ];
}
