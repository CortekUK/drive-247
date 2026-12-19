// The final invoice of a finished rental (feat-034). Numbers and words only, no
// database, so every sum can be proved on its own.
//
// The invoice row made at booking covers the booking only: extensions, fines and
// excess mileage are added to the rental's charges later and never reach it. This
// is built from the charges themselves, with the same rules as the Balance Due
// card on the rental page, so the two always agree.

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export interface FinalInvoiceInput {
  startDate: string | null;
  endDate: string | null;
  /** ledger_entries of the rental, types Charge and Refund. */
  entries: Row[];
  /** rental_extension_totals of the rental. */
  extensions: Row[];
  /** payment_applications of the charges, each with its payment: { amount_applied, payment_id, payments: { payment_date, method } }. */
  applications: Row[];
  /** fines of the rental. */
  fines: Row[];
  /** Prints an amount in the company's currency, for the warnings. */
  money: (cents: number) => string;
}

export interface InvoiceLine { label: string; cents: number }
export interface FinalInvoice {
  lines: InvoiceLine[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  payments: InvoiceLine[];
  paidCents: number;
  refundedCents: number;
  balanceCents: number;
  /** For staff only, never in the email. */
  warnings: string[];
}

export const toCents = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const iso = (v: unknown) => (v ? String(v).slice(0, 10) : '');

/** "Oct 16, 2026". Dates are calendar days, so they are read and printed in UTC. */
export function invoiceDay(v: unknown): string {
  const d = iso(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    : '';
}
const period = (from: unknown, to: unknown) => [invoiceDay(from), invoiceDay(to)].filter(Boolean).join(' to ');

const TAX = new Set(['Tax', 'Extension Tax']);
const ORDER = ['Rental', 'Extension Rental', 'Insurance', 'Extras', 'Delivery Fee', 'Collection Fee', 'Excess Mileage', 'Fine', 'Other', 'Service Fee', 'Adjustment', 'Security Deposit'];
/** An extension's insurance, service fee and so on are added to the same line as the rental's own. */
const familyOf = (category: string) =>
  category === 'Extension' ? 'Extension Rental'
    : category === 'Fines' ? 'Fine'
    : category !== 'Extension Rental' && category.startsWith('Extension ') ? category.slice('Extension '.length)
    : category;
const LABEL: Row = { Insurance: 'Insurance', Extras: 'Extras', Other: 'Other charges', Adjustment: 'Adjustments', 'Security Deposit': 'Security deposit', 'Excess Mileage': 'Excess mileage', 'Service Fee': 'Service fee', 'Delivery Fee': 'Delivery fee', 'Collection Fee': 'Collection fee' };

/** Not owed by the customer: the same three states the Balance Due card leaves out. */
const isDead = (e: Row) => ['cancelled', 'refunded', 'pending_approval'].includes(String(e.display_status ?? ''));

const METHODS: Row = { card: 'Card', cash: 'Cash', zelle: 'Zelle', check: 'Check', cheque: 'Cheque', bank_transfer: 'Bank transfer', 'bank transfer': 'Bank transfer', stripe: 'Card', square: 'Card' };
const methodLabel = (m: unknown) => {
  const t = String(m ?? '').trim();
  return METHODS[t.toLowerCase()] ?? (/^[a-z ]{2,24}$/i.test(t) ? t : 'Payment');
};

export function buildFinalInvoice(input: FinalInvoiceInput): FinalInvoice {
  const warnings: string[] = [];
  const { money } = input;
  const extById = new Map(input.extensions.map((e) => [String(e.id), e]));
  const fineById = new Map(input.fines.map((f) => [String(f.id), f]));

  // What each charge puts on the invoice. A cancelled or refunded extension counts
  // only for what was really paid on it; its unpaid part is not owed.
  const charges = input.entries.filter((e) => e.type === 'Charge').map((e) => {
    const ext = e.extension_id ? extById.get(String(e.extension_id)) : undefined;
    const amount = toCents(e.amount);
    const owed = toCents(e.remaining_amount);
    const dead = !!ext && isDead(ext);
    return { row: e, ext, category: familyOf(String(e.category ?? 'Other')), rawCategory: String(e.category ?? ''), cents: dead ? amount - owed : amount, owed: dead ? 0 : owed };
  });
  // A fine that is open but was never put on the bill is still owed.
  const billedFines = new Set(charges.filter((c) => c.category === 'Fine').map((c) => String(c.row.reference ?? '')));
  for (const f of input.fines) {
    if ((f.status === 'Open' || f.status === 'Charged') && !billedFines.has(`FINE-${f.id}`)) {
      charges.push({ row: { reference: `FINE-${f.id}` }, ext: undefined, category: 'Fine', rawCategory: 'Fine', cents: toCents(f.amount), owed: toCents(f.amount) });
    }
  }

  const live = input.extensions.filter((e) => !isDead(e)).sort((a, b) => Number(a.sequence_number) - Number(b.sequence_number));
  const firstEnd = [...input.extensions].sort((a, b) => Number(a.sequence_number) - Number(b.sequence_number))[0]?.previous_end_date ?? input.endDate;

  const lines: InvoiceLine[] = [];
  const add = (label: string, cents: number) => { if (cents !== 0) lines.push({ label, cents }); };
  const known = new Set(ORDER);
  const families = [...ORDER, ...new Set(charges.filter((c) => !TAX.has(c.rawCategory) && !known.has(c.category)).map((c) => c.category))];
  for (const family of families) {
    const mine = charges.filter((c) => !TAX.has(c.rawCategory) && c.category === family);
    if (!mine.length) continue;
    if (family === 'Rental') {
      const when = period(input.startDate, firstEnd);
      add(when ? `Rental, ${when}` : 'Rental', sum(mine.map((c) => c.cents)));
    } else if (family === 'Extension Rental') {
      const groups = new Map<string, typeof mine>();
      for (const c of mine) {
        const key = c.ext ? String(c.ext.id) : 'none';
        groups.set(key, [...(groups.get(key) ?? []), c]);
      }
      const ordered = [...groups.values()].sort((a, b) => Number(a[0].ext?.sequence_number ?? 1e9) - Number(b[0].ext?.sequence_number ?? 1e9));
      for (const g of ordered) {
        const when = g[0].ext ? period(g[0].ext.previous_end_date, g[0].ext.new_end_date) : '';
        add(when ? `Extension, ${when}` : 'Extension', sum(g.map((c) => c.cents)));
      }
    } else if (family === 'Fine') {
      for (const c of mine) {
        const fine = fineById.get(String(c.row.reference ?? '').replace(/^FINE-/, ''));
        const kind = String(fine?.type ?? '').trim();
        const ref = String(fine?.reference_no ?? '').trim();
        add(['Fine', kind && kind.toLowerCase() !== 'fine' ? `: ${kind}` : '', ref ? ` (${ref})` : ''].join(''), c.cents);
      }
    } else {
      add(LABEL[family] ?? family, sum(mine.map((c) => c.cents)));
    }
  }

  const taxCents = sum(charges.filter((c) => TAX.has(c.rawCategory)).map((c) => c.cents));
  const subtotalCents = sum(lines.map((l) => l.cents));
  const totalCents = subtotalCents + taxCents;
  const balanceCents = sum(charges.map((c) => c.owed));
  const paidCents = totalCents - balanceCents;

  // One line per payment, as long as the payments explain what is no longer owed.
  const byPayment = new Map<string, { date: string; method: string; cents: number }>();
  for (const a of input.applications) {
    const key = String(a.payment_id);
    const p = byPayment.get(key) ?? { date: iso(a.payments?.payment_date), method: methodLabel(a.payments?.method), cents: 0 };
    p.cents += toCents(a.amount_applied);
    byPayment.set(key, p);
  }
  const applied = sum([...byPayment.values()].map((p) => p.cents));
  let payments: InvoiceLine[] = [...byPayment.values()].filter((p) => p.cents !== 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({ label: [p.method, invoiceDay(p.date)].filter(Boolean).join(', '), cents: p.cents }));
  if (applied !== paidCents) {
    payments = paidCents !== 0 ? [{ label: 'Payments and credits', cents: paidCents }] : [];
    warnings.push(`The payments recorded on this rental add up to ${money(applied)}, but its charges show ${money(paidCents)} as settled. Check the payments before you send.`);
  }

  // Money held back from the deposit for mileage is not money given back.
  const mileage = charges.some((c) => c.category === 'Excess Mileage');
  const refundedCents = sum(input.entries.filter((e) => e.type === 'Refund' && !(mileage && e.category === 'Security Deposit')).map((e) => Math.abs(toCents(e.amount))));

  const end = iso(input.endDate);
  const after = end ? live.filter((e) => iso(e.previous_end_date) >= end) : [];
  if (after.length) {
    const cents = sum(after.map((e) => toCents(e.total_amount)));
    warnings.push(`${after.length === 1 ? 'An extension is' : `${after.length} extensions are`} for days after the rental's end date, ${invoiceDay(end)} (${money(cents)} with tax). Check the customer really had the car then.`);
  }
  if (balanceCents > 0) warnings.push(`${money(balanceCents)} is still unpaid. The email will show it as the balance due.`);

  return { lines, subtotalCents, taxCents, totalCents, payments, paidCents, refundedCents, balanceCents, warnings };
}

/** Changes whenever anything printed on the invoice changes: staff only ever send what they were shown. */
export const invoiceFingerprint = (i: FinalInvoice) =>
  JSON.stringify([i.lines.map((l) => [l.label, l.cents]), i.taxCents, i.payments.map((l) => [l.label, l.cents]), i.refundedCents, i.balanceCents]);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The invoice as it sits inside the email. Styles are inline: email apps drop the rest. */
export function invoiceHtml(i: FinalInvoice, opts: { money: (cents: number) => string; heading: string; accent: string }): string {
  const cell = 'padding:9px 0;border-bottom:1px solid #eee;font-size:14px;vertical-align:top;';
  const row = (label: string, amount: string, strong = false) =>
    `<tr><td style="${cell}width:auto;color:${strong ? '#1a1a1a' : '#444'};font-weight:${strong ? 700 : 400};">${esc(label)}</td><td style="${cell}text-align:right;white-space:nowrap;color:#1a1a1a;font-weight:${strong ? 700 : 400};">${esc(amount)}</td></tr>`;
  const rows = [
    ...i.lines.map((l) => row(l.label, opts.money(l.cents))),
    ...(i.taxCents !== 0 ? [row('Subtotal', opts.money(i.subtotalCents)), row('Tax', opts.money(i.taxCents))] : []),
    row('Total', opts.money(i.totalCents), true),
    ...i.payments.map((l) => row(`Paid: ${l.label}`, opts.money(-l.cents))),
    ...(i.refundedCents > 0 ? [row('Refunded to you', opts.money(i.refundedCents))] : []),
  ].join('');
  const accent = /^#[0-9a-f]{3,8}$/i.test(opts.accent) ? opts.accent : '#1a1a1a';
  return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 24px;"><tr><td colspan="2" style="width:auto;padding:0 0 8px;border-bottom:2px solid ${accent};font-size:16px;font-weight:700;color:#1a1a1a;">${esc(opts.heading)}</td></tr>${rows}<tr><td style="width:auto;padding:14px 0;border-bottom:none;font-size:16px;font-weight:700;color:#1a1a1a;">Balance due</td><td style="padding:14px 0;border-bottom:none;text-align:right;white-space:nowrap;font-size:20px;font-weight:700;color:#1a1a1a;">${esc(opts.money(i.balanceCents))}</td></tr></table>`;
}

const SLOT = '@@FINAL_INVOICE@@';
/** Put the invoice where the template says {{invoice}}; a template without it gets the invoice at the end. */
export function withInvoiceSlot(template: string): string {
  const marked = template
    .replace(/<p[^>]*>\s*(?:<[^/>]+>\s*)*\{\{\s*invoice\s*\}\}\s*(?:<\/[^>]+>\s*)*<\/p>/gi, SLOT)
    .replace(/\{\{\s*invoice\s*\}\}/gi, SLOT);
  if (!marked.includes(SLOT)) return `${marked}\n${SLOT}`;
  // Printed once, however many times the template names it.
  const at = marked.indexOf(SLOT) + SLOT.length;
  return marked.slice(0, at) + marked.slice(at).split(SLOT).join('');
}
export const fillInvoiceSlot = (content: string, html: string) => content.split(SLOT).join(html);
