"use client";

import { CalendarDays, Clock } from "lucide-react-nw";
import * as React from "react";

import { formatClockLabel, formatIsoDateLabel, localDateToIso, resolveDatePickerState } from "@nw/components/booking/time-utils";
import { Calendar } from "@nw/components/ui/calendar";
import { Input } from "@nw/components/ui/input";
import { Label } from "@nw/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@nw/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@nw/components/ui/select";
import { cn } from "@nw/lib/utils";
import { PvDayButton } from "@nw/site-v2/booking/field-primitives";

export { CheckboxRow, QuantityStepper } from "@nw/site-v2/booking/field-primitives";

/**
 * The booking screens' fields, drawn like the Drive247 signup (apps/web
 * onboarding/signup-ui.tsx): no box, a bare underline that turns the accent
 * colour on focus, a small muted label with a red star when required.
 * Same props as the shared field primitives, so the steps only swap imports.
 */

const MOTION = "transition-[border-color,box-shadow,color] duration-200 ease-out motion-reduce:transition-none";

/** A bare underline. 17px on phones (16px or more, or iOS zooms in), 18px wider. */
export const FLOW_INPUT = cn(
  "h-12 w-full min-w-0 rounded-none border-0 border-b border-pv-fg/15 bg-transparent px-0 py-0 text-[17px] text-pv-fg shadow-none outline-none sm:text-[18px] md:text-[18px]",
  "caret-pv-primary placeholder:text-pv-fg/30 dark:bg-transparent",
  "focus-visible:border-pv-primary focus-visible:ring-0 focus-visible:shadow-[inset_0_-1px_0_0_var(--pv-primary)]",
  "aria-[invalid=true]:border-pv-danger aria-[invalid=true]:ring-0",
  MOTION,
);

/** The same underline for a dropdown, with its chevron at the right. */
export const FIELD_TRIGGER_CLASS = cn(
  FLOW_INPUT,
  "w-full cursor-pointer justify-between gap-2 border-x-0 border-t-0 data-[size=default]:h-12 data-[placeholder]:text-pv-fg/30",
  "[&_svg:not([class*='text-'])]:text-pv-muted-fg",
);

export const SELECT_CONTENT = "rounded-2xl border-pv-border bg-pv-card p-1 text-pv-fg shadow-lg";
export const SELECT_ITEM_CLASS = "min-h-10 rounded-lg text-[15px] text-pv-fg focus:bg-pv-hover focus:text-pv-fg";

export function RequiredMark() {
  return (
    <>
      <span aria-hidden className="-ml-1 text-pv-danger">
        *
      </span>
      <span className="sr-only"> (required)</span>
    </>
  );
}

export function FieldLabel({
  htmlFor,
  children,
  required,
  optional,
}: {
  htmlFor: string;
  children: React.ReactNode;
  required?: boolean;
  optional?: boolean;
}) {
  return (
    <Label htmlFor={htmlFor} className="gap-1.5 text-[13px] font-medium text-pv-muted-fg">
      {children}
      {required ? <RequiredMark /> : null}
      {optional ? <span className="font-normal text-pv-muted-fg/70">(optional)</span> : null}
    </Label>
  );
}

export function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1.5 text-[12.5px] leading-relaxed text-pv-muted-fg">{children}</p>;
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 text-[13px] leading-snug text-pv-danger">
      {message}
    </p>
  );
}

export function TextField({
  id,
  label,
  value,
  onChange,
  error,
  placeholder,
  type = "text",
  autoComplete,
  inputMode,
  required,
  optional,
  hint,
  className,
  readOnly,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  readOnly?: boolean;
  placeholder?: string;
  type?: "text" | "email" | "tel";
  autoComplete?: string;
  inputMode?: "text" | "email" | "tel";
  required?: boolean;
  optional?: boolean;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <FieldLabel htmlFor={id} required={required} optional={optional}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
        readOnly={readOnly}
        aria-readonly={readOnly || undefined}
        className={cn(FLOW_INPUT, readOnly && "cursor-default text-pv-muted-fg")}
      />
      {hint ? <FieldHint>{hint}</FieldHint> : null}
      <FieldError message={error} />
    </div>
  );
}

/** A date from a calendar, behind an underline that reads like the other fields. */
export function DateField({
  id,
  label,
  value,
  onChange,
  isDisabledDate,
  error,
  placeholder = "Choose a date",
  defaultMonthIso,
  disabled,
  required,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (iso: string) => void;
  isDisabledDate: (date: Date) => boolean;
  error?: string;
  placeholder?: string;
  defaultMonthIso?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const { selected, defaultMonth } = resolveDatePickerState(value, defaultMonthIso);

  return (
    <div className={className}>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-required={required || undefined}
            aria-invalid={error ? true : undefined}
            className={cn(
              FLOW_INPUT,
              "flex cursor-pointer items-center justify-between gap-2 text-left",
              open && "border-pv-primary shadow-[inset_0_-1px_0_0_var(--pv-primary)]",
              selected ? "text-pv-fg" : "text-pv-fg/30",
            )}
          >
            <span className="truncate">{selected ? formatIsoDateLabel(value) : placeholder}</span>
            <CalendarDays aria-hidden className="size-4 shrink-0 text-pv-muted-fg" strokeWidth={1.75} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          collisionPadding={12}
          className="max-h-[var(--radix-popover-content-available-height)] w-auto max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border-pv-border bg-pv-card p-2 text-pv-fg shadow-lg"
        >
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={defaultMonth}
            disabled={isDisabledDate}
            buttonVariant="brand-ghost"
            className="bg-transparent [--cell-size:--spacing(10)] sm:[--cell-size:--spacing(9)]"
            classNames={{
              today: "rounded-[10px]",
              weekday: "flex-1 text-[0.75rem] font-medium text-pv-muted-fg",
              caption_label: "text-sm font-semibold text-pv-fg",
            }}
            components={{ DayButton: PvDayButton }}
            onSelect={(date) => {
              if (!date) return;
              onChange(localDateToIso(date));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <FieldError message={error} />
    </div>
  );
}

/** An underlined dropdown. `options` are value and label pairs. */
export function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  required,
  error,
  className,
  isDisabled,
  ariaLabel,
}: {
  id: string;
  label?: string;
  value: string | null;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  placeholder: string;
  required?: boolean;
  error?: string;
  className?: string;
  isDisabled?: (value: string) => boolean;
  /** For a dropdown that shares a label with its neighbours (date of birth). */
  ariaLabel?: string;
}) {
  // feat-024 R10: Radix Select's own typeahead can call .focus() on an item that is
  // not mounted ("Cannot read properties of null (reading 'focus')" when typing a
  // year). Typing is handled here instead, with every element looked up and guarded.
  const typed = React.useRef({ text: "", at: 0 });
  const onTypeahead = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey || event.key === " ") return;
    event.preventDefault();
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 800 ? typed.current.text : "") + event.key.toLowerCase(), at: now };
    const index = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
    if (index < 0) return;
    const items = event.currentTarget.querySelectorAll<HTMLElement>("[role='option']");
    const item = items.item(index);
    if (item) {
      item.focus();
      item.scrollIntoView({ block: "nearest" });
    }
  };
  return (
    <div className={className}>
      {label ? (
        <FieldLabel htmlFor={id} required={required}>
          {label}
        </FieldLabel>
      ) : null}
      <Select value={value ?? undefined} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          aria-label={ariaLabel}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          className={FIELD_TRIGGER_CLASS}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className={cn(SELECT_CONTENT, "max-h-72")} onKeyDown={onTypeahead}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} disabled={isDisabled?.(option.value)} className={SELECT_ITEM_CLASS}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {label ? <FieldError message={error} /> : null}
    </div>
  );
}

/* ─────────────────────────────── phone ─────────────────────────────── */

/** The signup's country list (apps/web lib/signup-attribution.ts), first one the default. */
interface PhoneCountry {
  iso: string;
  dial: string;
  example: string;
}
const PHONE_COUNTRIES: readonly PhoneCountry[] = [
  { iso: "US", dial: "1", example: "(555) 123-4567" },
  { iso: "CA", dial: "1", example: "(555) 123-4567" },
  { iso: "GB", dial: "44", example: "7400 123456" },
  { iso: "PK", dial: "92", example: "301 2345678" },
  { iso: "AE", dial: "971", example: "50 123 4567" },
  { iso: "IN", dial: "91", example: "81234 56789" },
  { iso: "AU", dial: "61", example: "412 345 678" },
  { iso: "MX", dial: "52", example: "55 1234 5678" },
];

/** "+92 3012345678" to Pakistan and "3012345678". No "+": the first country and the text as typed. */
function splitPhone(raw: string, preferredIso?: string): { country: PhoneCountry; number: string } {
  const typed = (raw ?? "").trim();
  if (/^\+\d/.test(typed)) {
    const matches = PHONE_COUNTRIES.filter((c) => typed.startsWith(`+${c.dial}`)).sort((a, b) => b.dial.length - a.dial.length);
    const best = matches.find((c) => c.iso === preferredIso) ?? matches[0];
    if (best) return { country: best, number: typed.slice(best.dial.length + 1).trim() };
  }
  return { country: PHONE_COUNTRIES.find((c) => c.iso === preferredIso) ?? PHONE_COUNTRIES[0], number: typed };
}

/** Stored as one string, "+1 5551234567". An empty number stays empty, so "required" still works. */
function composePhone(country: PhoneCountry, number: string): string {
  const n = number.trim();
  return n ? `+${country.dial} ${n.replace(/^\+\d{1,3}\s*/, "")}` : "";
}

export function PhoneField({
  id,
  label,
  value,
  onChange,
  error,
  required,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  className?: string;
}) {
  const [iso, setIso] = React.useState(() => splitPhone(value).country.iso);
  const { country, number } = splitPhone(value, iso);

  return (
    <div className={className}>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <div className="flex items-end gap-3">
        <Select
          value={country.iso}
          onValueChange={(next) => {
            const picked = PHONE_COUNTRIES.find((c) => c.iso === next) ?? PHONE_COUNTRIES[0];
            setIso(picked.iso);
            onChange(composePhone(picked, number));
          }}
        >
          <SelectTrigger aria-label="Country code" className={cn(FIELD_TRIGGER_CLASS, "w-[5.75rem] shrink-0")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={cn(SELECT_CONTENT, "max-h-72")}>
            {PHONE_COUNTRIES.map((c) => (
              <SelectItem key={c.iso} value={c.iso} className={SELECT_ITEM_CLASS}>
                {c.iso} +{c.dial}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={number}
          placeholder={country.example}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(composePhone(country, event.target.value))}
          className={cn(FLOW_INPUT, "flex-1")}
        />
      </div>
      <FieldError message={error} />
    </div>
  );
}

/* ─────────────────────────── date of birth ─────────────────────────── */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Month, day and year as three dropdowns, in place of the browser's own
 * mm/dd/yyyy box. Writes "YYYY-MM-DD" once all three are picked, "" until then.
 */
export function BirthDateField({
  id,
  label,
  value,
  onChange,
  error,
  required,
  hint,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string;
  required?: boolean;
  hint?: string;
  className?: string;
}) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const [parts, setParts] = React.useState(() => ({
    year: match ? match[1] : "",
    month: match ? String(Number(match[2])) : "",
    day: match ? String(Number(match[3])) : "",
  }));

  // A value set from outside (a signed-in customer's saved birthday) shows here too.
  React.useEffect(() => {
    if (!match) return;
    setParts({ year: match[1], month: String(Number(match[2])), day: String(Number(match[3])) });
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const thisYear = new Date().getFullYear();
  const years = React.useMemo(() => Array.from({ length: 90 }, (_, i) => String(thisYear - 16 - i)), [thisYear]);
  const daysIn = parts.year && parts.month ? new Date(Number(parts.year), Number(parts.month), 0).getDate() : 31;

  const update = (next: Partial<typeof parts>) => {
    const merged = { ...parts, ...next };
    if (merged.day && Number(merged.day) > (merged.year && merged.month ? new Date(Number(merged.year), Number(merged.month), 0).getDate() : 31)) {
      merged.day = "";
    }
    setParts(merged);
    onChange(merged.year && merged.month && merged.day ? `${merged.year}-${pad(Number(merged.month))}-${pad(Number(merged.day))}` : "");
  };

  return (
    <fieldset className={className} aria-invalid={error ? true : undefined}>
      <legend className="sr-only">{label}</legend>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)_minmax(0,1.1fr)] gap-2.5">
        <SelectField
          id={id}
          ariaLabel="Birth month"
          value={parts.month || null}
          onChange={(month) => update({ month })}
          placeholder="Month"
          options={MONTHS.map((name, i) => ({ value: String(i + 1), label: name }))}
          error={error}
        />
        <SelectField
          id={`${id}-day`}
          ariaLabel="Birth day"
          value={parts.day || null}
          onChange={(day) => update({ day })}
          placeholder="Day"
          options={Array.from({ length: daysIn }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
          error={error}
        />
        <SelectField
          id={`${id}-year`}
          ariaLabel="Birth year"
          value={parts.year || null}
          onChange={(year) => update({ year })}
          placeholder="Year"
          options={years.map((y) => ({ value: y, label: y }))}
          error={error}
        />
      </div>
      {hint && !error ? <FieldHint>{hint}</FieldHint> : null}
      <FieldError message={error} />
    </fieldset>
  );
}

/* ───────────────────────────── choices ───────────────────────────── */

/**
 * One option in a short list (how to collect the car): a calm rounded row with
 * a hairline rim, tinted in the accent when chosen, like the signup's plan
 * and card tabs.
 */
export function ModeCard({
  selected,
  onSelect,
  title,
  badge,
  description,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  badge?: React.ReactNode;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3.5 rounded-2xl border px-4 py-3.5 text-left",
        MOTION,
        "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25",
        selected ? "border-pv-primary bg-pv-primary/[0.05]" : "border-pv-fg/[0.09] bg-pv-card/70 hover:bg-pv-card",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border bg-pv-card",
          MOTION,
          selected ? "border-pv-primary" : "border-pv-fg/20",
        )}
      >
        {selected ? <span className="size-2 rounded-full bg-pv-primary" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[15px] font-semibold text-pv-fg">{title}</span>
          {badge}
        </span>
        {description ? <span className="mt-0.5 block text-[13px] leading-relaxed text-pv-muted-fg">{description}</span> : null}
      </span>
    </button>
  );
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "positive" | "notice" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium leading-4",
        tone === "positive" && "bg-pv-success-light text-pv-success",
        tone === "notice" && "bg-pv-warning-light text-pv-warning",
        tone === "neutral" && "bg-pv-fg/[0.06] text-pv-muted-fg",
      )}
    >
      {children}
    </span>
  );
}

/* ─────────────────────────────── time ─────────────────────────────── */

const PARTS_OF_DAY = [
  { name: "Morning", from: 0, to: 12 },
  { name: "Afternoon", from: 12, to: 17 },
  { name: "Evening", from: 17, to: 24 },
] as const;

const hourOf = (slot: string) => Number(slot.slice(0, 2));
const minuteOf = (slot: string) => slot.slice(3, 5);

function hourLabel(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${hour < 12 ? "AM" : "PM"}`;
}

/**
 * A time in two taps instead of a long list: the hour from a small grid
 * grouped by part of the day, then the minutes from one row. Times the rules
 * do not allow are greyed out. `slots` are "HH:MM".
 */
export function TimePicker({
  id,
  label,
  value,
  slots,
  isOpen,
  onChange,
  className,
}: {
  id: string;
  label: string;
  value: string;
  slots: readonly string[];
  isOpen: (slot: string) => boolean;
  onChange: (slot: string) => void;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [hour, setHour] = React.useState<number | null>(value ? hourOf(value) : null);
  React.useEffect(() => {
    if (value) setHour(hourOf(value));
  }, [value]);

  const byHour = React.useMemo(() => {
    const map = new Map<number, string[]>();
    for (const slot of slots) {
      const h = hourOf(slot);
      map.set(h, [...(map.get(h) ?? []), slot]);
    }
    return map;
  }, [slots]);
  const minutes = React.useMemo(() => [...new Set(slots.map(minuteOf))].sort(), [slots]);
  const hourOpen = (h: number) => (byHour.get(h) ?? []).some(isOpen);

  const pickHour = (h: number) => {
    setHour(h);
    const keep = value ? `${String(h).padStart(2, "0")}:${minuteOf(value)}` : null;
    const next = keep && byHour.get(h)?.includes(keep) && isOpen(keep) ? keep : (byHour.get(h) ?? []).find(isOpen);
    if (next) onChange(next);
  };

  return (
    <div className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            className={cn(
              FLOW_INPUT,
              "flex cursor-pointer items-center justify-between gap-2 text-left",
              open && "border-pv-primary shadow-[inset_0_-1px_0_0_var(--pv-primary)]",
              value ? "text-pv-fg" : "text-pv-fg/30",
            )}
          >
            <span className="truncate">{value ? formatClockLabel(value) : "Choose a time"}</span>
            <Clock aria-hidden className="size-4 shrink-0 text-pv-muted-fg" strokeWidth={1.75} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          collisionPadding={12}
          className="w-[19.5rem] max-w-[calc(100vw-1.5rem)] rounded-2xl border-pv-border bg-pv-card p-4 text-pv-fg shadow-lg"
        >
          <div className="space-y-3">
            {PARTS_OF_DAY.map((part) => {
              const hours = [...byHour.keys()].filter((h) => h >= part.from && h < part.to).sort((a, b) => a - b);
              if (hours.length === 0) return null;
              return (
                <div key={part.name}>
                  <p className="mb-1.5 text-[12px] font-medium text-pv-muted-fg">{part.name}</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {hours.map((h) => {
                      const can = hourOpen(h);
                      const on = hour === h;
                      return (
                        <button
                          key={h}
                          type="button"
                          disabled={!can}
                          aria-pressed={on}
                          onClick={() => pickHour(h)}
                          className={cn(
                            "h-9 cursor-pointer rounded-lg text-[13px] font-medium tabular-nums transition-colors duration-150 motion-reduce:transition-none",
                            "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25",
                            on ? "bg-pv-primary text-pv-primary-fg" : "bg-pv-fg/[0.04] text-pv-fg hover:bg-pv-primary/10",
                            "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-pv-fg/25 disabled:line-through",
                          )}
                        >
                          {hourLabel(h)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {minutes.length > 1 ? (
            <div className="mt-4 border-t border-pv-fg/[0.08] pt-3">
              <p className="mb-1.5 text-[12px] font-medium text-pv-muted-fg">Minutes</p>
              <div className="grid grid-cols-4 gap-1.5">
                {minutes.map((m) => {
                  const slot = hour === null ? null : `${String(hour).padStart(2, "0")}:${m}`;
                  const can = slot !== null && (byHour.get(hour!) ?? []).includes(slot) && isOpen(slot);
                  const on = value !== "" && slot === value;
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={!can}
                      aria-pressed={on}
                      onClick={() => {
                        if (!slot) return;
                        onChange(slot);
                        setOpen(false);
                      }}
                      className={cn(
                        "h-9 cursor-pointer rounded-lg text-[13px] font-medium tabular-nums transition-colors duration-150 motion-reduce:transition-none",
                        "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pv-primary/25",
                        on ? "bg-pv-primary text-pv-primary-fg" : "bg-pv-fg/[0.04] text-pv-fg hover:bg-pv-primary/10",
                        "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-pv-fg/25",
                      )}
                    >
                      :{m}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
    </div>
  );
}
