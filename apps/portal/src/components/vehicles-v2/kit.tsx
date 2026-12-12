"use client";

/**
 * The vehicle screen's own vocabulary.
 *
 * Ported from the design sandbox at `app/playground/vehicle-detail-fake`, which
 * is where this screen was argued out against fake data. The playground keeps
 * its copies; this file is the production one, and the two are deliberately
 * separate — the sandbox is free to keep moving without touching a screen that
 * 32 operators' data flows through.
 *
 * The grammar is northwind's, not an invention. It comes from
 * `components/ui-v2/*` and `components/dashboard-v2/*`, which is what the
 * canary actually renders, and it is specific enough to get subtly wrong:
 *
 *   surfaces   rounded-4xl wearing `ring-1 ring-foreground/5` + `shadow-md` —
 *              a RING and a shadow, never `border border-border`, never flat
 *   controls   inputs rounded-3xl on `bg-input/50` with a transparent border
 *   type       `font-heading` (Manrope) on titles
 *   icons      `size-N`, not `h-N w-N`
 *
 * `border border-border` + `rounded-xl` + no shadow is the v1 portal's design
 * system. It reads as a tidy, plausible app and looks nothing like the canary.
 */

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui-v2/button";
import { Badge } from "@/components/ui-v2/badge";
import {
  formatCurrency,
  getCurrencySymbol,
  getDistanceUnitShort,
  type DistanceUnit,
} from "@/lib/format-utils";

/* ══════════════════════════════════════════════════════════════════════════
 * Formatting — tenant-aware, and read from context rather than drilled
 *
 * Currency and distance unit are per-tenant (`tenants.currency_code`,
 * `tenants.distance_unit`). Nine tab files each taking two props to render a
 * number is nine chances to forget one and hardcode a dollar sign, so they
 * come from one provider mounted by the shell.
 * ═════════════════════════════════════════════════════════════════════════ */

type Fmt = {
  /** Whole units. Rates and totals are never shown to the cent here. */
  money: (n: number | null | undefined) => string;
  /** Cents-significant — an excess rate of $0.35 is not $0. */
  moneyExact: (n: number | null | undefined) => string;
  /** `12,340 mi` / `12,340 km`, in the tenant's unit. */
  dist: (n: number | null | undefined) => string;
  distUnit: string;
  currencySymbol: string;
};

const FmtContext = createContext<Fmt | null>(null);

export function FormatProvider({
  currencyCode,
  distanceUnit,
  children,
}: {
  currencyCode: string;
  distanceUnit: DistanceUnit;
  children: React.ReactNode;
}) {
  const unit = getDistanceUnitShort(distanceUnit);
  const value: Fmt = {
    // BOTH bounds, not just the max. `formatCurrency` defaults
    // `minimumFractionDigits` to 2, so passing max=0 alone makes min > max,
    // which is a RangeError inside Intl — and that helper swallows it and
    // returns its `USD 421.00` fallback. Every whole-dollar figure on the
    // screen printed as an ISO code with cents.
    //
    // Whole amounts stay whole ($50), but an amount with cents shows them: the
    // car's Money figures (a 47.35 service, an 18,754.94 contract) were rounded
    // to the dollar, which hid real cents from the operator.
    money: (n) => {
      const v = Number(n) || 0;
      const whole = Math.round(v * 100) % 100 === 0;
      return formatCurrency(v, currencyCode, {
        minimumFractionDigits: whole ? 0 : 2,
        maximumFractionDigits: whole ? 0 : 2,
      });
    },
    moneyExact: (n) => formatCurrency(Number(n) || 0, currencyCode),
    dist: (n) => `${(Number(n) || 0).toLocaleString("en-US")} ${unit}`,
    distUnit: unit,
    currencySymbol: getCurrencySymbol(currencyCode),
  };
  return <FmtContext.Provider value={value}>{children}</FmtContext.Provider>;
}

/** Falls back to plain USD/miles rather than throwing, so a stray subtree renders. */
export function useFmt(): Fmt {
  return (
    useContext(FmtContext) ?? {
      money: (n) => {
        const v = Number(n) || 0;
        const whole = Math.round(v * 100) % 100 === 0;
        return formatCurrency(v, "USD", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
      },
      moneyExact: (n) => formatCurrency(Number(n) || 0, "USD"),
      dist: (n) => `${(Number(n) || 0).toLocaleString("en-US")} mi`,
      distUnit: "mi",
      currencySymbol: "$",
    }
  );
}

/* ── dates ──────────────────────────────────────────────────────────────── */

/**
 * A bare `YYYY-MM-DD` from Postgres, rendered without a timezone shift.
 *
 * `new Date('2026-09-04')` is parsed as UTC midnight and then printed in local
 * time, which moves the date back a day for anyone west of Greenwich — the
 * whole US customer base. Appending the time forces local parsing.
 */
export const fmtDate = (iso: string | null | undefined) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

/**
 * The year is shown only when it is not this one.
 *
 * The activity rail runs back years, and "27 Aug" three rows under "15 Feb"
 * reads as a list that has lost its order rather than one that has crossed a
 * new year — while putting 2026 on every row from the last fortnight is noise
 * on the rows people actually read.
 */
export const fmtDateTime = (value: string | Date | null | undefined) => {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
};

/** Today as `YYYY-MM-DD` in the browser's own timezone, never UTC. */
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Signed whole days from today. Negative is in the past. */
export const daysUntil = (iso: string | null | undefined) => {
  if (!iso) return 0;
  const target = new Date(`${String(iso).slice(0, 10)}T00:00:00`).getTime();
  const now = new Date(`${todayISO()}T00:00:00`).getTime();
  return Math.round((target - now) / 86_400_000);
};

export const daysBetween = (from: string | null | undefined, to: string | null | undefined) => {
  if (!from || !to) return 0;
  const a = new Date(`${String(from).slice(0, 10)}T00:00:00`).getTime();
  const b = new Date(`${String(to).slice(0, 10)}T00:00:00`).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
};

/**
 * Tolerant parse. An operator mid-keystroke — "0.", "$12", "" — is not an
 * error, so anything unparseable reads as 0 rather than NaN, which would
 * propagate into every total on the screen as "NaN".
 */
export const num = (v: string | number | null | undefined) => {
  const n = Number(String(v ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/* ══════════════════════════════════════════════════════════════════════════
 * Surfaces
 * ═════════════════════════════════════════════════════════════════════════ */

export const cardCls =
  "rounded-4xl bg-card text-card-foreground shadow-md ring-1 ring-foreground/5 dark:ring-foreground/10";

export const inputCls =
  "flex h-9 w-full rounded-3xl border border-transparent bg-input/50 px-3.5 py-1 text-sm outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

export const textareaCls =
  "flex min-h-16 max-sm:min-h-20 w-full resize-none rounded-2xl border border-transparent bg-input/50 px-3.5 py-3 text-sm outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * A tab's frame: fixed head, scrolling body.
 *
 * The screen is a fixed frame — nothing scrolls the page itself. Each column is
 * its own viewport-height column and only the CONTENT inside one moves, so the
 * tab's title stays put while the list under it runs.
 */
export function Panel({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 w-full max-w-3xl flex-col">
      <div className="flex shrink-0 items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 data-tour="vehicle-panel" className="font-heading text-2xl font-medium tracking-tight">{title}</h2>
          {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>

      {/* `min-h-0` is load-bearing: without it a flex child refuses to shrink
          below its content and the column grows the page instead of scrolling. */}
      <div className="mt-7 min-h-0 flex-1 space-y-6 overflow-y-auto no-scrollbar pb-8 md:pr-1">{children}</div>
    </div>
  );
}

export function Surface({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn(cardCls, "p-6", className)}>{children}</div>;
}

/** A section without its own `tourId` is marked from its title: "Blocked periods" is `vsec-blocked-periods`. */
const sectionTourId = (title?: string) =>
  title ? `vsec-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` : undefined;

export function Section({
  title,
  hint,
  action,
  children,
  className,
  tourId,
}: {
  title?: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /**
   * Marks this section for the Vehicles tab tour (`lib/tab-tours/vehicles.ts`).
   *
   * Inert markup: one `data-tour` attribute, no styling and no behaviour, and
   * nothing renders differently for a caller that omits it.
   *
   * It lands on the HEADING ROW rather than on the card, which is deliberate.
   * The tour's spotlight degrades to a centred wash once the element it
   * highlights passes roughly two thirds of the viewport, and a Section holding
   * a photo grid or a long list goes past that on a laptop — the step would
   * still "work" while pointing at nothing in particular. The heading row is
   * small, carries the title, the hint and the status pill, and cannot render
   * without the section it belongs to.
   */
  tourId?: string;
}) {
  return (
    <div className={cn(cardCls, "p-6 max-sm:p-4", className)}>
      {(title || action) && (
        <div data-tour={tourId ?? sectionTourId(title)} className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {title && <h3 className="font-heading text-sm font-semibold tracking-tight">{title}</h3>}
            {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
          </div>
          {action && <div className="max-sm:shrink-0 max-sm:whitespace-nowrap">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

/** The bordered list every record is reported back in. */
export function List({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "divide-y divide-foreground/5 overflow-hidden rounded-3xl bg-muted/40 ring-1 ring-foreground/5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A key/value line inside a `List`. Reporting, not editing. */
export function DataRow({
  label,
  sub,
  right,
  stackRight,
}: {
  label: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  /** Phones: `right` takes its own line under the text, so neither is squeezed. */
  stackRight?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-4 px-5 py-3.5 max-sm:px-4", stackRight && "max-sm:flex-wrap max-sm:gap-2")}>
      <div className={cn("min-w-0 flex-1", stackRight && "max-sm:basis-full")}>
        <div className="truncate text-sm font-medium max-sm:overflow-visible max-sm:whitespace-normal">{label}</div>
        {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
      </div>
      {stackRight ? <div className="max-sm:w-full">{right}</div> : right}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground/80">{label}</p>
      <p className="mt-1.5 truncate font-heading text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground max-sm:overflow-visible max-sm:whitespace-normal">{hint}</p>}
    </div>
  );
}

export function StatDivider() {
  // Phones and tablets stack the stats (see tab-money), so the rule turns horizontal.
  return <div className="w-px shrink-0 bg-foreground/10 max-lg:h-px max-lg:w-full" />;
}

export function EmptyHint({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-4xl bg-muted/40 px-6 py-8 text-center ring-1 ring-foreground/5">
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

/**
 * The strip under a `Section` title when something needs saying but is not the
 * tab's headline. Quieter than a banner on purpose.
 */
export function Aside({
  tone = "muted",
  children,
}: {
  tone?: "muted" | "warning" | "primary";
  children: React.ReactNode;
}) {
  const tones = {
    muted: "bg-muted/40 text-muted-foreground ring-foreground/5",
    warning: "bg-warning-light/60 text-foreground ring-warning/30",
    primary: "bg-primary-light/50 text-foreground ring-primary/20",
  } as const;
  return <div className={cn("rounded-3xl px-5 py-3.5 text-xs ring-1", tones[tone])}>{children}</div>;
}

/** The one loud surface on the screen. Amber, never red. */
export function WarningBanner({
  title,
  children,
  icon = true,
}: {
  title: string;
  children?: React.ReactNode;
  icon?: boolean;
}) {
  return (
    <div className="rounded-4xl bg-warning-light/70 p-6 shadow-md ring-1 ring-warning/30">
      <div className="flex items-start gap-3">
        {icon && <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />}
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-semibold">{title}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * Controls
 *
 * Everything here writes THROUGH — there is no Save button on this screen. A
 * form that asks you to confirm you meant it is a form that does not trust its
 * own record. What that costs is one request per keystroke, so the text inputs
 * below own their string locally and publish it upward on a timer; see
 * `use-vehicle-record.ts`, which does the coalescing.
 * ═════════════════════════════════════════════════════════════════════════ */

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  /** Shown in place of the hint, in red, when the value was refused. */
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label className="mb-2 block text-sm font-medium">{label}</label>
      {children}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

/** Text/number/date input with an optional unit affix. */
export function AffixInput({
  value,
  onChange,
  prefix,
  suffix,
  placeholder,
  type = "text",
  className,
  disabled,
  onBlur,
}: {
  value: string | number;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  type?: "text" | "number" | "date";
  className?: string;
  disabled?: boolean;
  onBlur?: () => void;
}) {
  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          {prefix}
        </span>
      )}
      <input
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        // 80px is reserved for the longest unit ("/month"). On a phone a short
        // one ("km", "mi") keeps 44px, or "Unlimited" read "Unlimite".
        className={cn(inputCls, prefix && "pl-7", suffix && "pr-20 max-sm:pr-14", suffix && suffix.length <= 3 && "max-sm:pr-11", type === "date" && "max-sm:px-2.5", className)}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          {suffix}
        </span>
      )}
    </div>
  );
}

/**
 * A text input that owns the string it is shown while it has focus.
 *
 * Round-tripping every keystroke through the record and back would fight the
 * cursor: an async write that lands mid-word re-renders with the older server
 * value and the caret jumps. So the raw string is local, the record is written
 * on a timer, and the local copy is only re-seeded from the record when this
 * input is NOT the one being typed in — which is what lets an edit made
 * elsewhere (or a failed write rolling back) still show up here.
 */
export function TextInput({
  value,
  onChange,
  ...rest
}: {
  value: string | null | undefined;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  type?: "text" | "date";
  className?: string;
  disabled?: boolean;
  /** Applied to each keystroke before it is shown and saved, e.g. capitals for a plate. */
  transform?: (v: string) => string;
}) {
  const { transform, ...affixProps } = rest;
  const [raw, setRaw] = useState(value ?? "");
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setRaw(value ?? "");
  }, [value]);

  return (
    <span
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        setRaw(value ?? "");
      }}
    >
      <AffixInput
        {...affixProps}
        value={raw}
        onChange={(input) => {
          const v = transform ? transform(input) : input;
          setRaw(v);
          onChange(v);
        }}
      />
    </span>
  );
}

/**
 * Numeric input that owns the raw string it is shown.
 *
 * Parsing every keystroke eats the half-typed states: "0." parses to 0,
 * re-renders as "0", and a decimal rate becomes impossible to type. So the
 * string is local and only the parsed value is published upward.
 */
export function NumberInput({
  value,
  onChange,
  prefix,
  suffix,
  placeholder,
  disabled,
  min = 0,
  max = 9_999_999,
  integer = false,
  onProblem,
}: {
  value: number | null | undefined;
  onChange: (n: number) => void;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  disabled?: boolean;
  /** The lowest value accepted. Every amount, distance and count on the car is 0 or more. */
  min?: number;
  /** Whole numbers only, for a value stored as a whole number (miles, months, an odometer). */
  integer?: boolean;
  /** The highest value accepted. Above it the database overflows, or it is a typo. */
  max?: number;
  /** Told whenever a refusal shows or clears, so a form can hold its submit button while one is on screen. */
  onProblem?: (problem: string | null) => void;
}) {
  const [raw, setRaw] = useState(value == null ? "" : String(value));
  const [problem, setProblemState] = useState<string | null>(null);
  const setProblem = (p: string | null) => {
    setProblemState(p);
    onProblem?.(p);
  };
  const focused = useRef(false);
  /** The saved value when typing began: a refused keystroke puts it back. */
  const atFocus = useRef<number | null | undefined>(value);
  const published = useRef(false);
  /** Refuse with a reason. Digits typed before the bad key (the "12" of
   *  "12.5") were already published, so undo them back to the starting value. */
  const refuse = (reason: string) => {
    setProblem(reason);
    if (published.current && atFocus.current != null) {
      onChange(atFocus.current);
      published.current = false;
    }
  };

  useEffect(() => {
    if (!focused.current) setRaw(value == null ? "" : String(value));
  }, [value]);

  return (
    <span
      className="block"
      onFocus={() => {
        if (!focused.current) {
          atFocus.current = value;
          published.current = false;
        }
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        setRaw(value == null ? "" : String(value));
        // The refusal stays on screen after the box is left. Clearing it here
        // made a refused "-20" look as if it had been quietly put back.
      }}
    >
      <AffixInput
        value={raw}
        prefix={prefix}
        suffix={suffix}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(v) => {
          setRaw(v);
          // A typed value that isn't a plain number, or is below the minimum,
          // is shown with a reason and never published. It used to be read as
          // 0 (letters) or saved as typed (a minus sign).
          const t = v.trim().replace(/,/g, "");
          if (t !== "" && !/^-?\d*\.?\d*$/.test(t)) {
            refuse("Numbers only, so this wasn't saved.");
            return;
          }
          // A minus sign is refused the moment it is typed: below 0 is never
          // valid here, and "-" on its own must not be read as 0 and saved.
          if (min >= 0 && t.startsWith("-")) {
            refuse(`Can't be less than ${min}, so this wasn't saved.`);
            return;
          }
          // Half-typed ("." or "-.") is not a number yet: wait for the next key.
          if (t !== "" && /^-?\.?$/.test(t)) {
            setProblem(null);
            return;
          }
          if (integer && t.includes(".")) {
            refuse("Whole numbers only, so this wasn't saved.");
            return;
          }
          // Money is kept to the cent: "59.999" was rounded by the database without a word.
          if (/\.\d{3,}$/.test(t)) {
            refuse("Up to 2 decimal places, so this wasn't saved.");
            return;
          }
          const n = num(v);
          if (t !== "" && n < min) {
            refuse(`Can't be less than ${min}, so this wasn't saved.`);
            return;
          }
          if (t !== "" && n > max) {
            refuse(`Can't be more than ${max.toLocaleString("en-US")}, so this wasn't saved.`);
            return;
          }
          setProblem(null);
          published.current = true;
          onChange(n);
        }}
      />
      {problem && (
        <span role="alert" className="mt-1.5 block text-xs text-destructive">
          {problem}
        </span>
      )}
    </span>
  );
}

/** Native select in the input grammar — `appearance-none` plus our own chevron. */
export function Select({
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  value: string | null | undefined;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string }[] | readonly string[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const opts = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <div className="relative">
      <select
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(inputCls, "cursor-pointer appearance-none pr-9")}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

/** Just the track and knob, for use inside another control. */
export function Switch({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors",
        checked ? "bg-primary" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-4 rounded-full bg-card transition-all",
          checked ? "left-[1.125rem]" : "left-0.5",
        )}
      />
    </span>
  );
}

/** A compact on/off row for a `List` — a boolean that is one fact among many. */
export function SwitchRow({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group/switchrow flex w-full cursor-pointer items-center gap-4 px-5 py-3.5 max-sm:px-4 text-left transition-colors hover:bg-primary/5 dark:hover:bg-[hsl(var(--v2-hover,var(--muted)))] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium max-sm:overflow-visible max-sm:whitespace-normal">{label}</span>
        {/* Muted text is 4.36:1 on the light hover tint, so while this row is
            hovered the hint reads --v2-muted-on-tint (v2 only; dark and v1 keep
            the muted token). */}
        {hint && <span className="mt-0.5 block truncate text-xs text-muted-foreground group-hover/switchrow:text-[hsl(var(--v2-muted-on-tint,var(--muted-foreground)))] max-sm:overflow-visible max-sm:whitespace-normal">{hint}</span>}
      </span>
      <Switch checked={checked} />
    </button>
  );
}

export function IconButton({
  onClick,
  title,
  children,
  tone = "muted",
  disabled,
}: {
  onClick: () => void;
  title: string;
  children: React.ReactNode;
  tone?: "muted" | "primary" | "destructive";
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className={cn(
        "shrink-0",
        tone === "primary" && "text-primary hover:bg-primary-light hover:text-primary dark:text-[hsl(var(--v2-link,var(--primary)))] dark:hover:text-[hsl(var(--v2-link,var(--primary)))]",
        tone === "destructive" && "text-destructive hover:bg-destructive/10 hover:text-destructive",
        tone === "muted" && "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Button>
  );
}

/** One action button call-site shape for the whole screen. */
export function ActionButton({
  children,
  onClick,
  variant = "primary",
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  variant?: "primary" | "outline";
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant={variant === "primary" ? "default" : "outline"}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </Button>
  );
}

/** A selectable tile — pickup locations, handover methods. */
export function OptionCard({
  selected,
  onClick,
  title,
  subtitle,
  right,
  disabled = false,
}: {
  selected: boolean;
  onClick: () => void;
  /** Shown but not choosable: a read-only user, or an option that can't be picked. */
  disabled?: boolean;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full cursor-pointer items-center disabled:cursor-not-allowed disabled:opacity-60 gap-3 rounded-4xl px-5 py-4 text-left transition-all max-sm:flex-wrap max-sm:gap-y-2 max-sm:px-4 max-sm:py-3",
        selected
          ? "bg-primary-light ring-2 ring-primary/40"
          : "bg-card shadow-md ring-1 ring-foreground/5 hover:ring-primary/30 dark:ring-foreground/10",
      )}
    >
      {/* Phones: the name and address get the full width; fee and tick go under. */}
      <span className="min-w-0 flex-1 max-sm:basis-full">
        <span className="block truncate font-heading text-sm font-medium max-sm:overflow-visible max-sm:whitespace-normal">{title}</span>
        {subtitle && (
          <span className="mt-0.5 block truncate text-xs text-muted-foreground max-sm:overflow-visible max-sm:whitespace-normal">{subtitle}</span>
        )}
      </span>
      {right}
      {selected && (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary max-sm:ml-auto">
          <Check className="size-3 text-primary-foreground" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * Badges
 * ═════════════════════════════════════════════════════════════════════════ */

export type Tone = "neutral" | "primary" | "success" | "warning";

/** Inside a card. Solid, low-contrast. */
export function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const tones = {
    neutral: "bg-muted text-muted-foreground",
    primary: "bg-primary-light text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]",
    success: "bg-success-light text-success",
    warning: "bg-warning-light text-warning",
  } as const;
  return <Badge className={cn("gap-1.5", tones[tone])}>{children}</Badge>;
}

/**
 * The page-hero chip, copied from `dashboard-v2/dashboard-v2.tsx`.
 *
 * Deliberately NOT the ui-v2 `Badge`: northwind's hero uses a bordered
 * `rounded-full` chip with a 1.5 dot at 11px — a lighter thing than the solid
 * badges used inside cards. A Badge up here reads as a card component that
 * escaped onto the page title.
 */
export function HeroChip({
  tone = "muted",
  dot = true,
  children,
}: {
  tone?: "muted" | "success" | "warning" | "primary";
  dot?: boolean;
  children: React.ReactNode;
}) {
  const tones = {
    muted: { chip: "border-border bg-muted/60 text-muted-foreground", dot: "bg-muted-foreground/40" },
    success: { chip: "border-success/30 bg-success/10 text-success", dot: "bg-success" },
    warning: { chip: "border-warning/40 bg-warning/10 text-warning", dot: "bg-warning" },
    primary: { chip: "border-primary/30 bg-primary/10 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]", dot: "bg-primary" },
  } as const;
  const t = tones[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        t.chip,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", t.dot)} />}
      {children}
    </span>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * The left rail — REMOVED, and where it went
 *
 * `RailHeader`, `RailGroup` and `NavItem` lived here and drew this screen's own
 * left column. They are gone because the column is: the APP SIDEBAR becomes the
 * vehicle's section rail while a car is open (`shared/layout/app-sidebar-v2.tsx`,
 * `isVehicleDetailPage`), the same way it already becomes the Settings rail and
 * the rental stage rail. Drawing one here as well stacked two sidebars side by
 * side inside `(dashboard)/layout.tsx`.
 *
 * Deleted rather than left exported. This screen's v1 predecessor accumulated
 * six status chips, a compliance panel and an events hook that nothing rendered;
 * an unused rail kit is how that pile starts. The section list now lives in
 * `sections.ts`, which both the sidebar and the screen import.
 * ═════════════════════════════════════════════════════════════════════════ */


/**
 * Whether a file's first bytes are a real JPEG, PNG, WebP, GIF or HEIC image.
 *
 * `File.type` is guessed from the file's name, so a text file renamed
 * `car.jpg` reports `image/jpeg` and used to be uploaded as a broken photo.
 */
export async function looksLikeImage(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true; // JPEG
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return true; // PNG
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return true; // WebP
  if (ascii(0, 4) === "GIF8") return true; // GIF
  // HEIC / AVIF. "ftyp" alone would also pass an MP4 video, so check the brand.
  if (ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "mif1", "msf1", "avif"].includes(ascii(8, 12))) return true;
  return false;
}
