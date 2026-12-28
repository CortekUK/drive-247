"use client";

/**
 * The controls and small shapes of the car page: inputs, switches, list rows.
 *
 * Cards, text rows and folds are the customer page's own (customer-parts.tsx),
 * so the two pages look the same.
 */

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Calendar, Check, ChevronDown } from "lucide-react";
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
  "flex h-9 w-full rounded-3xl border border-transparent bg-input/50 px-3.5 py-1 text-base outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60 md:text-sm";

export const textareaCls =
  "flex min-h-16 max-sm:min-h-20 w-full resize-none rounded-2xl border border-transparent bg-input/50 px-3.5 py-3 text-base outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60 md:text-sm";

/** A part of a card, a fold or a window: its heading, then its content. It draws no card of its own. */
export function Section({
  title,
  hint,
  action,
  children,
  tourId,
}: {
  title?: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  /** The tour points at the heading, which is always small enough to stay on screen. */
  tourId?: string;
}) {
  return (
    <section className="min-w-0">
      {(title || action) && (
        <div data-tour={tourId} className="mb-3 flex min-h-8 items-center justify-between gap-4">
          <div className="min-w-0">
            {title && <h3 className="font-heading text-sm font-semibold">{title}</h3>}
            {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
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

/* ══════════════════════════════════════════════════════════════════════════
 * Controls
 *
 * They sit in Edit windows, which hold what is typed until Save. A box with a
 * refused value tells its window through `useHoldSave`, and Save waits.
 * ═════════════════════════════════════════════════════════════════════════ */

const FormProblems = createContext<((id: string, problem: string | null) => void) | null>(null);
export const FormProblemsProvider = FormProblems.Provider;

/** Holds the window's Save while `problem` is set. */
export function useHoldSave(problem: string | null) {
  const id = useId();
  const report = useContext(FormProblems);
  useEffect(() => {
    report?.(id, problem);
    return () => report?.(id, null);
  }, [id, problem, report]);
}

/** Ties a Field's label to the box inside it. */
const FieldId = createContext<string | undefined>(undefined);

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
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>
      <FieldId.Provider value={id}>{children}</FieldId.Provider>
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

/**
 * `block` puts the browser's calendar icon at the right edge. An iPhone draws a date box at its own
 * width, over the form's edge, and without an icon: there we draw ours.
 */
const DATE_BOX =
  "block max-sm:appearance-none [&::-webkit-date-and-time-value]:text-left max-sm:[&::-webkit-calendar-picker-indicator]:opacity-0";

/**
 * An iPhone shows an empty date box as a blank box. On a phone the box's own text is hidden while it
 * is empty and ours shows instead. Typing with a keyboard in a narrow window still shows the digits.
 */
const DATE_EMPTY = "peer max-sm:text-transparent [@media(hover:hover)]:focus:text-foreground";

/**
 * A text box as tall as its words: an invisible copy of the text sets the height. Plain CSS sizing
 * (field-sizing) is missing on older iPhones. The copy is a little narrower than the box, because an
 * iPhone wraps a text box slightly earlier than normal text.
 */
export function GrowingTextarea({
  value,
  onChange,
  placeholder,
  maxLength,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
}) {
  const id = useContext(FieldId);
  return (
    <div className="grid grid-cols-1">
      <div aria-hidden className={cn(textareaCls, "invisible col-start-1 row-start-1 block pr-5 break-words whitespace-pre-wrap")}>
        {(value || placeholder || "") + " "}
      </div>
      <textarea
        id={id}
        rows={1}
        className={cn(textareaCls, "col-start-1 row-start-1 h-full overflow-hidden break-words")}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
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
  const id = useContext(FieldId);
  const emptyDate = type === "date" && !value;
  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          {prefix}
        </span>
      )}
      <input
        id={id}
        type={type}
        autoComplete="off"
        value={value ?? ""}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        // 80px is reserved for the longest unit ("/month"). On a phone a short
        // one ("km", "mi") keeps 44px, or "Unlimited" read "Unlimite".
        className={cn(inputCls, prefix && "pl-7", suffix && "pr-20 max-sm:pr-14", suffix && suffix.length <= 3 && "max-sm:pr-11", type === "date" && DATE_BOX, emptyDate && DATE_EMPTY, className)}
      />
      {emptyDate && (
        <span
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-base text-muted-foreground sm:hidden [@media(hover:hover)]:peer-focus:hidden"
          aria-hidden
        >
          {placeholder ?? "Choose a date"}
        </span>
      )}
      {type === "date" && (
        <Calendar
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground sm:hidden"
          aria-hidden
        />
      )}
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
}) {
  const [raw, setRaw] = useState(value == null ? "" : String(value));
  const [problem, setProblem] = useState<string | null>(null);
  useHoldSave(problem);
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
        // A refused value stays, with its reason, so it can be put right.
        if (!problem) setRaw(value == null ? "" : String(value));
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
            refuse("Numbers only.");
            return;
          }
          // A minus sign is refused the moment it is typed: below 0 is never
          // valid here, and "-" on its own must not be read as 0 and saved.
          if (min >= 0 && t.startsWith("-")) {
            refuse(`Can't be less than ${min}.`);
            return;
          }
          // Half-typed ("." or "-.") is not a number yet: wait for the next key.
          if (t !== "" && /^-?\.?$/.test(t)) {
            setProblem(null);
            return;
          }
          if (integer && t.includes(".")) {
            refuse("Whole numbers only.");
            return;
          }
          // Money is kept to the cent: "59.999" was rounded by the database without a word.
          if (/\.\d{3,}$/.test(t)) {
            refuse("Up to 2 decimal places.");
            return;
          }
          const n = num(v);
          if (t !== "" && n < min) {
            refuse(`Can't be less than ${min}.`);
            return;
          }
          if (t !== "" && n > max) {
            refuse(`Can't be more than ${max.toLocaleString("en-US")}.`);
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
  const id = useContext(FieldId);
  const opts = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <div className="relative">
      <select
        id={id}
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
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  variant?: "primary" | "outline";
  disabled?: boolean;
  /** Said aloud when the button is only an icon. */
  label?: string;
}) {
  return (
    <Button
      type="button"
      variant={variant === "primary" ? "default" : "outline"}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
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
