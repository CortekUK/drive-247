'use client';

import { useTenantBranding } from '@nw/hooks/use-tenant-branding';
import { cn } from '@nw/lib/utils';

/** One booking's money as a single bar: what has been paid of what it costs. */
export function PaidBar({ paid, total }: { paid: number; total: number }) {
  const { formatCurrency } = useTenantBranding();
  const percent = total > 0 ? Math.min(100, Math.max(0, Math.round((paid / total) * 100))) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Paid"
        className="h-2 w-full overflow-hidden rounded-full bg-pv-tint"
      >
        <div className={cn('h-full rounded-full', percent >= 100 ? 'bg-pv-success' : 'bg-pv-primary')} style={{ width: `${percent}%` }} />
      </div>
      <p className="flex justify-between text-[12px] tabular-nums text-pv-muted-fg">
        <span>
          <span className="font-medium text-pv-fg">{formatCurrency(paid)}</span> paid
        </span>
        <span>of {formatCurrency(total)}</span>
      </p>
    </div>
  );
}
