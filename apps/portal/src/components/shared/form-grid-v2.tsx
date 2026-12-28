"use client";

/**
 * The v2 form-dialog kit — one field shape for every "add" dialog
 * (Ghulam, Oct 2 2026: the vehicle dialog first, then customers).
 *
 *   CONTROL     one 44px control shape: softly rounded, a firm hairline,
 *               accent on hover and focus, red on error
 *   Cell        label → control → one RESERVED line for a hint or error, so
 *               an error never pushes a row out of line
 *   ToggleTile  a yes/no field drawn in the same 44px shape as an input
 *   StepFooter  the only chrome these dialogs have: Cancel/Back on the left,
 *               the steps in the middle, Next/finish on the right
 *
 * The screens themselves are a fixed 3-column × 4-row grid in each dialog.
 */

import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui-v2/button";
import { Switch } from "@/components/ui-v2/switch";

/** One shape for every control: 44px, softly rounded, a firm hairline. */
export const CONTROL =
  "h-11 w-full rounded-xl border border-foreground/15 bg-background px-3.5 text-sm text-foreground " +
  "shadow-[0_1px_2px_hsl(var(--foreground)/0.04)] outline-none transition-[border-color,box-shadow] duration-200 " +
  "placeholder:text-muted-foreground/70 hover:border-primary/40 focus-visible:border-primary/60 " +
  "focus-visible:ring-3 focus-visible:ring-primary/15 aria-invalid:border-destructive/60 " +
  "disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

/**
 * The accent wash behind an "add" dialog (Ghulam, Oct 7 2026). The same layers
 * as the integrations dialogs' wash (integrations-board.tsx → SCREEN_LED_WASH),
 * which is itself the app's page wash scaled to a dialog: brand-derived only,
 * so it follows the tenant's colour and its dark mode. Pass as `style`.
 */
export const FORM_DIALOG_WASH = {
  backgroundImage: [
    "radial-gradient(40rem 26rem at 105% -10%, hsl(var(--v2-wash) / 0.30), transparent 62%)",
    "radial-gradient(34rem 24rem at -8% -6%, hsl(var(--chart-3) / 0.24), transparent 58%)",
    "radial-gradient(36rem 22rem at 50% 118%, hsl(var(--v2-wash) / 0.20), transparent 62%)",
    "linear-gradient(180deg, hsl(var(--v2-wash) / 0.08) 0%, transparent 45%)",
  ].join(", "),
} as const;

/**
 * The "done" screens' sparkles (`v2-twinkle` in the illustrations): each pops
 * in ONCE, staggered by its own delay, then holds still. Mount in a <style>.
 */
export const TWINKLE_CSS =
  "@keyframes v2-twinkle{0%{opacity:0;transform:scale(.3)}55%{opacity:1;transform:scale(1.15)}100%{opacity:1;transform:scale(1)}}" +
  ".v2-twinkle{animation:v2-twinkle .6s ease-out both;animation-delay:inherit}" +
  "@media (prefers-reduced-motion:reduce){.v2-twinkle{animation:none}}";

/** The grid a screen is laid out on: three columns, rows as tall as their fields, centred. */
export const SCREEN_GRID = "grid grid-cols-3 content-center gap-x-6 gap-y-3";

export function Cell({
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="truncate px-0.5 text-[13px] font-medium text-foreground/80">
        {label}
        {required && <span className="ml-0.5 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]">*</span>}
      </span>
      {children}
      {/* Reserved: an error or a hint never moves the row. */}
      <span className={cn("min-h-[18px] truncate px-0.5 text-[11px] leading-[18px]", error ? "text-destructive" : "text-muted-foreground")}>
        {error ?? hint}
      </span>
    </div>
  );
}

/** A yes/no field drawn as a 44px tile with a switch — same shape as an input. */
export function ToggleTile({
  label,
  checked,
  onChange,
  on = "Yes",
  off = "No",
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  on?: string;
  off?: string;
}) {
  return (
    <label
      className={cn(
        "flex h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 text-sm transition-colors duration-200 motion-reduce:transition-none",
        checked ? "border-primary/40 bg-primary/[0.06] text-foreground" : "border-foreground/15 bg-background text-foreground/80 hover:border-primary/30",
      )}
    >
      <span className="truncate">{checked ? on : off}</span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

/** Two choices in one 44px control — Bought / Financed, Person / Company. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      className="grid h-11 gap-1 rounded-xl border border-foreground/15 bg-muted/40 p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cn(
            "rounded-lg text-sm outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-primary/30 motion-reduce:transition-none",
            value === o.value
              ? "bg-background font-medium text-foreground shadow-[0_1px_2px_hsl(var(--foreground)/0.08)] ring-1 ring-foreground/10"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The foot: Cancel/Back, where you are, Next/finish. Nothing else.
 * On a phone it stacks: the steps, then the main button, then Cancel/Back,
 * one button to a row (Hamza, 28 Dec 2026).
 */
export function StepFooter({
  steps,
  step,
  loading,
  onBack,
  onCancel,
  finishLabel,
  busyLabel,
  compact,
  onNext,
  nextDisabled,
  nextLabel = "Next",
  extra,
  className,
}: {
  steps: readonly string[];
  step: number;
  loading?: boolean;
  onBack: () => void;
  onCancel: () => void;
  finishLabel: string;
  busyLabel: string;
  /** Dots only, no titles — for a narrow dialog with many short screens. */
  compact?: boolean;
  /** For a dialog that is not a form: what Next/finish does. Without it the button submits. */
  onNext?: () => void;
  nextDisabled?: boolean;
  nextLabel?: string;
  /** One more button, between the main one and Back (a draft, say). */
  extra?: React.ReactNode;
  className?: string;
}) {
  const last = step === steps.length - 1;
  return (
    <div className={cn("flex items-center justify-between gap-4 max-sm:shrink-0 max-sm:flex-col max-sm:items-stretch max-sm:gap-2 max-sm:px-4", compact ? "px-8 py-4" : "mt-6 border-t px-10 py-5", className)}>
      <Button
        type="button"
        variant="outline"
        className="h-10 rounded-full px-5 max-sm:order-4 max-sm:w-full"
        onClick={() => (step === 0 ? onCancel() : onBack())}
        disabled={loading}
      >
        {step === 0 ? (
          "Cancel"
        ) : (
          <>
            <ArrowLeft className="size-4" /> Back
          </>
        )}
      </Button>

      {compact ? (
        <ol className="flex items-center gap-1.5 max-sm:order-1 max-sm:justify-center max-sm:pb-1" aria-label={`Step ${step + 1} of ${steps.length}: ${steps[step]}`}>
          {steps.map((title, i) => (
            <li
              key={title}
              title={title}
              className={cn(
                "size-1.5 rounded-full transition-colors duration-200 motion-reduce:transition-none",
                i === step ? "bg-primary dark:bg-[hsl(var(--v2-link,var(--primary)))]" : i < step ? "bg-primary/40" : "bg-foreground/15",
              )}
            />
          ))}
        </ol>
      ) : (
      <ol className="flex items-center gap-2 max-sm:order-1 max-sm:justify-center max-sm:pb-1" aria-label="Steps">
        {steps.map((title, i) => (
          <li key={title} className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-5 items-center justify-center rounded-full text-[10px] font-semibold transition-colors duration-200",
                i < step
                  ? "bg-primary text-primary-foreground"
                  : i === step
                    ? "bg-primary/15 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]"
                    : "bg-muted text-muted-foreground",
              )}
            >
              {i < step ? <Check className="size-3" /> : i + 1}
            </span>
            <span className={cn("hidden text-xs sm:inline", i === step ? "font-medium text-foreground" : "text-muted-foreground")}>{title}</span>
            {i < steps.length - 1 && <span className="hidden h-px w-6 bg-border sm:block" />}
          </li>
        ))}
      </ol>
      )}

      {extra}

      <Button
        type={onNext ? "button" : "submit"}
        onClick={onNext}
        className={cn(
          "h-10 rounded-full px-5 max-sm:order-2 max-sm:w-full",
          // Stacked over Cancel, the way on has to be the one that stands out.
          !last &&
            "max-sm:border-transparent max-sm:bg-primary max-sm:text-primary-foreground max-sm:hover:bg-primary/80 max-sm:hover:text-primary-foreground dark:max-sm:bg-primary",
        )}
        variant={last ? "default" : "outline"}
        disabled={loading || nextDisabled}
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" /> {busyLabel}
          </>
        ) : last ? (
          <>
            <Check className="size-4" /> {finishLabel}
          </>
        ) : (
          <>
            {nextLabel} <ArrowRight className="size-4" />
          </>
        )}
      </Button>
    </div>
  );
}
