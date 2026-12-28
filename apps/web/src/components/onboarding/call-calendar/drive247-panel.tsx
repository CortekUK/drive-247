import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A copy of the portal's panel (apps/portal/src/components/shared/drive247-panel.tsx);
 * keep the two the same. Only the logo addresses differ.
 *
 * The Drive247 side of a dialog: the logo in its own colours on a soft indigo
 * wash. Bryan's call window and "Add a card" both draw it, so they match.
 *
 * A LIGHT panel (review, 23 Nov): on the deep indigo one the "247" of the
 * logo, itself indigo and violet, did not show. Here the black "Drive" and the
 * coloured "247" both read, and the brand colours live in the soft wash and
 * the glows. In dark mode the panel is near-black, which the "247" still
 * stands out on.
 *
 * On top of the dialog on a phone, down its left side from `md`.
 */
export function Drive247Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <aside
      className={cn(
        "relative isolate flex flex-col overflow-hidden border-b border-[#4f46e5]/10 bg-[linear-gradient(165deg,#eef2ff_0%,#f5f3ff_55%,#ede9fe_100%)] text-[#1e1b4b] md:border-b-0 md:border-r dark:border-white/10 dark:bg-[linear-gradient(165deg,#16142c_0%,#110f22_100%)] dark:text-white",
        className,
      )}
    >
      {/* The 247 glow: indigo and violet light in the wash. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 -z-10 size-72 rounded-full bg-[#6366f1] opacity-20 blur-3xl dark:opacity-25"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-20 -z-10 size-72 rounded-full bg-[#8b5cf6] opacity-20 blur-3xl dark:opacity-25"
      />
      {/* Lines, very faint (Ghulam, 23 Nov): a fine grid that fades out from
          the top right. Decoration only. (Diagonal speed lines in the bottom
          corner were tried and taken out: they did not look good.) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 [--grid:rgba(79,70,229,0.08)] dark:[--grid:rgba(255,255,255,0.05)]"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--grid) 1px, transparent 1px), linear-gradient(to bottom, var(--grid) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
          maskImage: "radial-gradient(130% 75% at 100% 0%, #000 0%, transparent 70%)",
          WebkitMaskImage: "radial-gradient(130% 75% at 100% 0%, #000 0%, transparent 70%)",
        }}
      />

      {/* The logo in its own colours: black "Drive" on the light panel, white
          on the dark one; the "247" is the same in both. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- the Drive247 wordmark from /public */}
      <img src="/logo-light.png" alt="Drive247" className="h-8 w-auto self-start dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element -- the Drive247 wordmark from /public */}
      <img src="/logo-dark.png" alt="Drive247" className="hidden h-8 w-auto self-start dark:block" />

      {children}
    </aside>
  );
}
