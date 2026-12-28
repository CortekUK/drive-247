'use client';

/**
 * The account windows of the customer portal, drawn like the operator's "Check
 * your email" and "Change password" (apps/portal verify-account-dialog-v2.tsx
 * and change-password-dialog-v2.tsx): a plain card, and one centred code step.
 * The email check and the password change both use these, so they cannot differ.
 */

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { OTPInput, REGEXP_ONLY_DIGITS, type SlotProps } from 'input-otp';
import { Loader2, Mail } from 'lucide-react-nw';

import { V2_BUTTON_DEFAULT } from '@portal-v2-shared/button-styles';
import { cn } from '@nw/lib/utils';

import { PvDialogContent } from './dialog';
import './account-window.css';

export const CODE_LENGTH = 6;
/** Supabase sends at most one code a minute to an address. */
export const RESEND_COOLDOWN_SECONDS = 60;

export const WINDOW_TITLE = 'font-heading text-xl font-medium leading-none text-pv-fg';
export const WINDOW_TEXT = 'text-sm text-pv-muted-fg';
/** The two quiet links under the code step's button. */
export const WINDOW_LINK =
  'inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-medium underline-offset-2 outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-pv-primary/30 disabled:cursor-default disabled:text-pv-muted-fg disabled:no-underline';

export type WindowMessage = { tone: 'error' | 'info'; text: string };

/** The window itself. `closable={false}`: no close button, Esc or outside click. */
export function AccountWindow({
  closable = true,
  children,
  ...props
}: React.ComponentProps<typeof PvDialogContent> & { closable?: boolean }) {
  const stay = closable ? undefined : (event: Event) => event.preventDefault();
  return (
    <PvDialogContent
      variant="site"
      showCloseButton={closable}
      className="account-window overflow-y-auto sm:max-w-md sm:p-6"
      onEscapeKeyDown={stay}
      onPointerDownOutside={stay}
      onInteractOutside={stay}
      {...props}
    >
      {children}
    </PvDialogContent>
  );
}

/**
 * A six-digit code, one box per digit. `input-otp` keeps one real <input>
 * underneath, so paste, the "from Messages / Mail" suggestion, backspace and
 * arrows behave natively.
 */
export function CodeInput({
  id,
  value,
  onChange,
  onComplete,
  disabled,
  autoFocus,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <OTPInput
      id={id}
      maxLength={CODE_LENGTH}
      value={value}
      onChange={onChange}
      onComplete={onComplete}
      disabled={disabled}
      autoFocus={autoFocus}
      pattern={REGEXP_ONLY_DIGITS}
      // "634 822" pasted whole: keep the digits, as the operator's does.
      pasteTransformer={(pasted) => pasted.replace(/\D/g, '').slice(0, CODE_LENGTH)}
      inputMode="numeric"
      autoComplete="one-time-code"
      containerClassName={cn('code-boxes', className)}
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
    <div className="code-box" data-filled={char ? '' : undefined} data-active={isActive ? '' : undefined}>
      {char}
      {hasFakeCaret ? <div className="code-box-caret animate-pulse" /> : null}
    </div>
  );
}

/** "Check your email": the code, one button, ask again on the left and `aside` on the right. */
export function CodeStep({
  id,
  email,
  code,
  onCode,
  onSubmit,
  submitLabel,
  checking,
  sending,
  cooldown,
  onResend,
  message,
  aside,
}: {
  id: string;
  email: string;
  code: string;
  onCode: (code: string) => void;
  onSubmit: (code: string) => void;
  submitLabel: string;
  checking: boolean;
  sending: boolean;
  /** Seconds until a new code can be asked for. */
  cooldown: number;
  onResend: () => void;
  message: WindowMessage | null;
  aside: React.ReactNode;
}) {
  return (
    <>
      <div className="flex flex-col items-center gap-2 text-center">
        <span aria-hidden className="mb-1 flex size-12 items-center justify-center rounded-full bg-pv-primary/10 text-pv-primary">
          <Mail className="size-5" />
        </span>
        <DialogPrimitive.Title className={WINDOW_TITLE}>Check your email</DialogPrimitive.Title>
        <DialogPrimitive.Description className={WINDOW_TEXT}>
          Enter the {CODE_LENGTH}-digit code we sent to
          <span className="block font-medium text-pv-fg [overflow-wrap:anywhere]">{email}</span>
        </DialogPrimitive.Description>
      </div>

      <div className="space-y-5">
        <CodeInput id={id} className="mx-auto" value={code} onChange={onCode} onComplete={onSubmit} disabled={checking} autoFocus />

        {message ? (
          <p
            role={message.tone === 'error' ? 'alert' : 'status'}
            className={cn('text-center text-[13px]', message.tone === 'error' ? 'text-pv-danger' : 'text-pv-muted-fg')}
          >
            {message.text}
          </p>
        ) : null}

        <button
          type="button"
          className={cn(V2_BUTTON_DEFAULT, 'h-11 w-full')}
          onClick={() => onSubmit(code)}
          disabled={checking || code.length !== CODE_LENGTH}
        >
          {checking ? <Loader2 aria-hidden className="animate-spin" /> : null}
          {checking ? 'Checking…' : submitLabel}
        </button>

        <div className="account-window-links flex flex-wrap items-center justify-between gap-x-4 text-[13px]">
          <button
            type="button"
            className={cn(WINDOW_LINK, 'tabular-nums text-pv-fg')}
            onClick={onResend}
            disabled={checking || sending || cooldown > 0}
          >
            {sending ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Send a new code'}
          </button>
          {aside}
        </div>
      </div>
    </>
  );
}
