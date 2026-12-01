import { AlertTriangle } from 'lucide-react-nw';

/** Same words the older website shows when the owner switched the notice on but left the message empty. */
const DEFAULT_NOTICE = 'We are currently performing scheduled maintenance. Some features may be temporarily unavailable.';

/** The owner's visitor notice (Site settings › Optional parts), as a strip across the top of every page. */
export function VisitorNotice({ enabled, message }: { enabled: boolean | null | undefined; message: string | null | undefined }) {
  if (!enabled) return null;
  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-amber-800">
      <p className="mx-auto flex max-w-6xl items-start justify-center gap-2 text-center text-[14px] leading-snug">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{message?.trim() || DEFAULT_NOTICE}</span>
      </p>
    </div>
  );
}
