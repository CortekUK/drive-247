"use client";

import { useEffect } from "react";

import { useTenant } from "@nw/contexts/TenantContext";
import { useCustomer } from "@nw/hooks/use-customer";
import { useTrackVisits } from "@nw/lib/analytics/use-track-visits";
import { cn } from "@nw/lib/utils";
import { brandHslVars } from "@nw/portal-v2/brand";

/**
 * The booking screens' frame: the whole window and nothing else, like the
 * Drive247 signup. The same tokens, font and brand colour as the site shell
 * (site-shell.tsx), without its header and footer, over the signup's wash.
 */
export function BookingFlowShell({ fontClass, brandColor = null, v1Look = false, children }: {
  fontClass: string;
  /** The server's `tenants.primary_color`, so the first HTML is already in the company's colour. */
  brandColor?: string | null;
  /** The server's `v1_look`: this is a v1 company's v2 link. */
  v1Look?: boolean;
  children: React.ReactNode;
}) {
  const { tenant } = useTenant();
  const brandVars = brandHslVars(tenant?.primary_color ?? brandColor, tenant?.v1_look ?? v1Look);
  const { status: customerStatus } = useCustomer();
  useTrackVisits(customerStatus === "loading" ? null : customerStatus === "authenticated", false);

  // Dialogs and menus portal to <body>, outside `.pv2`: give it the same tokens.
  useEffect(() => {
    const body = document.body;
    const classes = ["pv2-tokens", ...fontClass.split(" ").filter(Boolean)];
    body.classList.add(...classes);
    const entries = Object.entries(brandVars ?? {});
    for (const [name, value] of entries) body.style.setProperty(name, value);
    return () => {
      body.classList.remove(...classes);
      for (const [name] of entries) body.style.removeProperty(name);
    };
  }, [fontClass, brandVars?.["--brand-h"], brandVars?.["--brand-s"], brandVars?.["--brand-l"], brandVars?.["--brand-fg"]]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={cn("pv2 relative min-h-dvh overflow-x-clip", fontClass)} style={(brandVars ?? undefined) as React.CSSProperties | undefined}>
      <FlowWash />
      <div className="relative">{children}</div>
    </div>
  );
}

/** The signup's page wash in the tenant's own colour, fixed so long screens scroll over it. */
function FlowWash() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden bg-pv-bg">
      <div className="absolute inset-0 bg-[radial-gradient(70rem_50rem_at_105%_-10%,color-mix(in_oklab,var(--pv-primary)_20%,transparent),transparent_55%),radial-gradient(60rem_48rem_at_-8%_-6%,color-mix(in_oklab,var(--pv-primary)_14%,transparent),transparent_52%),radial-gradient(55rem_45rem_at_50%_115%,color-mix(in_oklab,var(--pv-primary)_11%,transparent),transparent_55%),linear-gradient(180deg,color-mix(in_oklab,var(--pv-primary)_6%,transparent)_0%,transparent_45%)]" />
      <div className="absolute -right-48 -top-48 size-[44rem] rounded-full bg-pv-primary/[0.07] blur-[130px] motion-reduce:hidden" />
      <div className="absolute -bottom-48 -left-48 size-[44rem] rounded-full bg-pv-primary/[0.06] blur-[130px] motion-reduce:hidden" />
    </div>
  );
}
