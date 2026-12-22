"use client";

import { OTPInput, REGEXP_ONLY_DIGITS, type SlotProps } from "input-otp";

import { cn } from "@/lib/utils";

/**
 * A six-digit confirmation code: one box per digit, the v2 field look.
 *
 * Built on `input-otp`, which keeps ONE real <input> underneath — so paste,
 * the iOS / Android "from Messages / Mail" suggestion (`one-time-code`),
 * backspace and arrow keys all behave natively. The boxes are only drawing.
 *
 * `onComplete` fires the moment the last digit lands, so a caller can check
 * the code without a button press.
 */
export function CodeInput({
  value,
  onChange,
  onComplete,
  disabled,
  autoFocus,
  length = 6,
  id,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  length?: number;
  id?: string;
  className?: string;
}) {
  return (
    <OTPInput
      id={id}
      maxLength={length}
      value={value}
      onChange={onChange}
      onComplete={onComplete}
      disabled={disabled}
      autoFocus={autoFocus}
      pattern={REGEXP_ONLY_DIGITS}
      // A code copied as "634 822" or "634-822" was refused whole by the digits
      // pattern, leaving the boxes empty (feat-001 step 6). Keep the digits.
      pasteTransformer={(pasted) => pasted.replace(/\D/g, "").slice(0, length)}
      inputMode="numeric"
      autoComplete="one-time-code"
      // Up to 6 × 52px + gaps (352px), but the boxes shrink to share a narrower
      // space: on a 360px phone a dialog has ~280px inside, and fixed boxes ran
      // past its edge (feat-001 step 5, found at 360 wide).
      containerClassName={cn("flex w-full max-w-[352px] items-center gap-2 max-[400px]:gap-1.5 has-[:disabled]:opacity-50", className)}
      render={({ slots }) => (
        <>
          {slots.map((slot, index) => (
            <CodeSlot key={index} {...slot} />
          ))}
        </>
      )}
    />
  );
}

function CodeSlot({ char, isActive, hasFakeCaret }: SlotProps) {
  return (
    <div
      className={cn(
        // White, outlined boxes that read as boxes to type in; the flat grey
        // ones looked like placeholders (Ghulam, 21 Dec 2026).
        "relative flex h-14 min-w-0 max-w-[52px] flex-1 items-center justify-center rounded-xl border bg-background text-2xl font-semibold tabular-nums text-foreground max-[400px]:h-12 max-[400px]:text-xl",
        "[transition:border-color_200ms_ease-out,box-shadow_200ms_ease-out] motion-reduce:transition-none",
        char ? "border-primary/60" : "border-foreground/20",
        isActive && "border-primary ring-3 ring-primary/20",
      )}
    >
      {char}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-6 w-px animate-pulse bg-foreground motion-reduce:animate-none" />
        </div>
      )}
    </div>
  );
}
