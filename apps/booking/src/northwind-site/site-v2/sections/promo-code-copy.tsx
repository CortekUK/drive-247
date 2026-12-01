'use client';

import { Check, Copy } from 'lucide-react-nw';
import { useState } from 'react';

import { cn } from '@nw/lib/utils';

/** The code itself, with a button that copies it for checkout. */
export function PromoCodeCopy({ code, copyLabel, copiedLabel }: { code: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-dashed border-pv-primary/40 bg-pv-tint/50 p-1.5 pl-4">
      <span className="min-w-0 flex-1 truncate font-mono text-[17px] font-bold tracking-[0.06em] text-pv-fg">{code}</span>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(code).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          });
        }}
        className={cn(
          'inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-pv-card px-3 text-[13px] font-semibold text-pv-fg',
          'border border-pv-border transition-colors duration-200 ease-out hover:border-pv-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/30',
        )}
        aria-label={copied ? copiedLabel : `${copyLabel} ${code}`}
      >
        {copied ? <Check aria-hidden className="size-4 text-pv-success" /> : <Copy aria-hidden className="size-4" />}
        {copied ? copiedLabel : copyLabel}
      </button>
    </div>
  );
}
