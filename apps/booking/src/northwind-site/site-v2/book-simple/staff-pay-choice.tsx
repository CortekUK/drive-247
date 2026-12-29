"use client";

/**
 * "How is the customer paying?" (feat-030). Staff only: the portal's New Rental.
 *
 *   card    the customer types their card on this screen (the booking site's own form)
 *   person  paid in person: cash, the shop's card machine or a bank transfer, recorded by hand
 *   link    a Stripe payment page is emailed; the rental is saved unpaid until they pay
 *
 * The money for "person" and "link" goes through the `staff-rental-payment`
 * function, which adds up what the rental owes itself.
 */
import { supabase } from "@nw/integrations/supabase/client";
import { cn } from "@nw/lib/utils";

import { FLOW_INPUT } from "../book/steps/flow-fields";

export type PayWay = "card" | "person" | "link";
export type PaidWith = "Cash" | "Card" | "Bank Transfer";

const WAYS: Array<{ value: PayWay; label: string; hint: string }> = [
  { value: "card", label: "Card on this screen", hint: "The customer types their card here." },
  { value: "person", label: "Paid in person", hint: "Cash, the card machine or a bank transfer." },
  { value: "link", label: "Email a payment link", hint: "They pay on their own phone." },
];

const PAID_WITH: Array<{ value: PaidWith; label: string }> = [
  { value: "Cash", label: "Cash" },
  { value: "Card", label: "Card machine" },
  { value: "Bank Transfer", label: "Bank transfer" },
];

export function StaffPayChoice({
  way, onWay, paidWith, onPaidWith, note, onNote, total, email, picked, linkAllowed, disabled, inParts = false,
}: {
  /** The rental is paid in parts (feat-033): `total` is the first part only. */
  inParts?: boolean;
  way: PayWay; onWay: (way: PayWay) => void;
  paidWith: PaidWith; onPaidWith: (value: PaidWith) => void;
  note: string; onNote: (value: string) => void;
  /** A customer has been chosen; `email` is theirs. */
  picked: boolean;
  total: string; email: string | null; linkAllowed: boolean; disabled: boolean;
}) {
  const ways = linkAllowed ? WAYS : WAYS.filter((w) => w.value !== "link");
  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="mb-2 text-[15px] font-semibold text-pv-fg">How is the customer paying?</legend>
      <div role="radiogroup" aria-label="How is the customer paying?" className="grid gap-2 sm:grid-cols-3">
        {ways.map((w) => (
          <button
            key={w.value}
            type="button"
            role="radio"
            aria-checked={way === w.value}
            onClick={() => onWay(w.value)}
            className={cn(
              "cursor-pointer rounded-2xl px-4 py-3 text-left ring-1 transition-colors",
              way === w.value ? "bg-pv-primary/[0.06] ring-2 ring-pv-primary" : "ring-pv-fg/[0.12] hover:ring-pv-fg/25",
            )}
          >
            <span className="block text-[14px] font-medium text-pv-fg">{w.label}</span>
            <span className="mt-0.5 block text-[12.5px] text-pv-muted-fg">{w.hint}</span>
          </button>
        ))}
      </div>

      {way === "person" ? (
        <div className="space-y-4 rounded-2xl bg-pv-fg/[0.03] p-4">
          <div>
            <p className="mb-2 text-[13px] font-medium text-pv-fg">Paid with</p>
            <div role="radiogroup" aria-label="Paid with" className="flex flex-wrap gap-2">
              {PAID_WITH.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={paidWith === p.value}
                  onClick={() => onPaidWith(p.value)}
                  className={cn(
                    "h-9 cursor-pointer rounded-full px-4 text-[13.5px] ring-1",
                    paidWith === p.value ? "bg-pv-primary text-white ring-pv-primary" : "text-pv-fg ring-pv-fg/[0.15]",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-pv-fg">Note (optional)</span>
            <input
              value={note}
              maxLength={200}
              onChange={(e) => onNote(e.target.value)}
              placeholder="For example a receipt number"
              className={cn(FLOW_INPUT, "w-full")}
            />
          </label>
          <p className="text-[13px] leading-relaxed text-pv-muted-fg">
            {total} is recorded as paid today{inParts ? " for the first part" : " and the rental shows as paid"}. No card is kept, so later charges (fuel, tolls, damage) must be taken another way.
            {inParts ? " The customer is emailed a link to pay each later part the day before it is due, or you can record it on the rental." : ""}
          </p>
        </div>
      ) : null}

      {way === "link" ? (
        <p className={cn("rounded-2xl p-4 text-[13px] leading-relaxed", email || !picked ? "bg-pv-fg/[0.03] text-pv-muted-fg" : "bg-pv-danger-light text-pv-danger")}>
          {email ? (
            <>We&apos;ll email a secure Stripe payment link for <strong className="text-pv-fg">{total}</strong>{inParts ? " (the first part)" : ""} to <strong className="text-pv-fg">{email}</strong>. The rental is saved now and shows as unpaid until they pay; then it updates by itself. The link holds the car for 24 hours: if it is not paid by then, the rental is cancelled and the car is free again.</>
          ) : picked ? (
            "This customer has no email address. Add one, or choose another way to pay."
          ) : (
            "Select a customer first. We'll email the link to their saved address."
          )}
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * The same question for a company that takes cash for now (feat-030, spec 05): no card form and
 * no link, so only how the money came, or that it has not come yet. `null` is "Not paid yet".
 */
export function StaffCashChoice({ paidWith, onPaidWith, note, onNote, total, onSetUpPayments, disabled }: {
  paidWith: PaidWith | null; onPaidWith: (value: PaidWith | null) => void;
  note: string; onNote: (value: string) => void;
  total: string; onSetUpPayments?: () => void; disabled: boolean;
}) {
  const options: Array<{ value: PaidWith | null; label: string }> = [...PAID_WITH, { value: null, label: "Not paid yet" }];
  return (
    <fieldset className="space-y-4" disabled={disabled}>
      <legend className="mb-2 text-[15px] font-semibold text-pv-fg">How did the customer pay?</legend>
      <div role="radiogroup" aria-label="How did the customer pay?" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {options.map((o) => (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={paidWith === o.value}
            onClick={() => onPaidWith(o.value)}
            className={cn(
              "min-h-12 cursor-pointer rounded-2xl px-3 py-3 text-center text-[14px] font-medium text-pv-fg ring-1 transition-colors",
              paidWith === o.value ? "bg-pv-primary/[0.06] ring-2 ring-pv-primary" : "ring-pv-fg/[0.12] hover:ring-pv-fg/25",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {paidWith ? (
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-pv-fg">Note (optional)</span>
          <input
            value={note}
            maxLength={200}
            onChange={(e) => onNote(e.target.value)}
            placeholder="For example a receipt number"
            className={cn(FLOW_INPUT, "w-full")}
          />
        </label>
      ) : null}
      <p className="text-[13px] leading-relaxed text-pv-muted-fg">
        {paidWith
          ? `${total} is recorded as paid today.`
          : `The car is booked and ${total} stays owed. Record the money on the rental before you hand over the car.`}
      </p>
      {onSetUpPayments ? (
        <p className="text-[13px] text-pv-muted-fg">
          Want to take cards too?{" "}
          <button type="button" onClick={onSetUpPayments} className="cursor-pointer font-medium text-pv-primary underline underline-offset-2">
            Set up payments
          </button>
        </p>
      ) : null}
    </fieldset>
  );
}

/** Records the payment or emails the link for a rental that now exists. Answers the words to show staff. */
export async function takeStaffPayment(
  way: Exclude<PayWay, "card">,
  a: { rentalId: string; expectedCents: number; paidWith: PaidWith; note: string },
): Promise<{ ok: true; notice: string } | { ok: false; message: string; carGone?: boolean }> {
  const origin = typeof window === "undefined" ? undefined : bookingOrigin();
  const { data, error } = await supabase.functions.invoke("staff-rental-payment", {
    body: way === "person"
      ? { action: "record", rentalId: a.rentalId, expectedCents: a.expectedCents, method: a.paidWith, note: a.note }
      : { action: "link", rentalId: a.rentalId, expectedCents: a.expectedCents, origin },
  });
  let answer = data as { ok?: boolean; error?: string; email?: string } | null;
  if (error) {
    // A refusal arrives as an error with the function's own answer inside.
    const context = (error as { context?: Response }).context;
    answer = context ? await context.json().catch(() => null) : null;
  }
  if (!answer?.ok) return { ok: false, message: answer?.error ?? "Something went wrong. Nothing was charged. Try again." };
  return way === "person"
    ? { ok: true, notice: "Payment recorded. The rental is paid." }
    : { ok: true, notice: `Payment link emailed to ${answer.email}.` };
}

/** The company's booking site, where the customer's rental page lives. */
function bookingOrigin(): string {
  const { protocol, host } = window.location;
  // portal: {slug}.portal.{rest}  ->  booking: {slug}.{rest}
  if (host.startsWith("localhost") || host.includes(".localhost")) return `${protocol}//${host.replace(".portal.", ".").replace(/:\d+$/, ":3000")}`;
  return `${protocol}//${host.replace(".portal.", ".")}`;
}

/**
 * feat-030 (E5): the company's extras, added while staff make the rental, so the
 * first payment covers them. The quote and the bill already handle
 * `selectedExtras`; this only sets the quantities, up to what is free.
 */
export function StaffExtras({
  extras, selected, onChange, formatCurrency, disabled,
}: {
  extras: Array<{ id: string; name: string; price: number; billingType: string; bookableQuantity: number | null }>;
  selected: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
  formatCurrency: (amount: number) => string;
  disabled: boolean;
}) {
  if (!extras.length) return null;
  const set = (id: string, qty: number) => onChange({ ...selected, [id]: Math.max(0, qty) });
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="mb-2 text-[15px] font-semibold text-pv-fg">Extras</legend>
      <ul className="divide-y divide-pv-fg/[0.08] rounded-2xl ring-1 ring-pv-fg/[0.1]">
        {extras.map((extra) => {
          const qty = selected[extra.id] ?? 0;
          const cap = extra.bookableQuantity;
          return (
            <li key={extra.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-[14px] font-medium text-pv-fg">{extra.name}</span>
                <span className="block text-[12.5px] text-pv-muted-fg">
                  {formatCurrency(extra.price)}{extra.billingType === "per_day" ? " a day" : " once"}
                  {cap !== null ? ` · ${cap} free` : ""}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <button type="button" aria-label={`One less ${extra.name}`} disabled={qty === 0} onClick={() => set(extra.id, qty - 1)}
                  className="size-8 cursor-pointer rounded-full ring-1 ring-pv-fg/[0.15] disabled:cursor-not-allowed disabled:opacity-40">−</button>
                <span className="w-5 text-center text-[14px] tabular-nums">{qty}</span>
                <button type="button" aria-label={`One more ${extra.name}`} disabled={cap !== null && qty >= cap} onClick={() => set(extra.id, qty + 1)}
                  className="size-8 cursor-pointer rounded-full ring-1 ring-pv-fg/[0.15] disabled:cursor-not-allowed disabled:opacity-40">+</button>
              </span>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
