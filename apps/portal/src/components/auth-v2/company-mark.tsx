"use client";

/**
 * The company's own mark on a sign-in page opened on its v2 link
 * (`v2-<slug>.portal…`, Ghulam, 19 Dec 2026).
 *
 * A company on v2 sees the Drive247 wordmark there. A company still on v1 has
 * always signed in under its own logo, so on its v2 link it still does: the
 * sign-in logo on black, as v1 draws it, else the logo, else its name. A pale
 * logo gets the same dark ground, because this page is light.
 */

import { useEffect, useState } from "react";

import { useTenantBranding } from "@/hooks/use-tenant-branding";
import { analyzeLogo } from "@/lib/appearance/logo";
import { cn } from "@/lib/utils";

export function CompanyMark({ small = false }: { small?: boolean }) {
  const { branding, brandName, hasBrandingData } = useTenantBranding();
  const signInLogo = branding?.auth_logo_url || null;
  const src = signInLogo || branding?.logo_url || null;
  const [pale, setPale] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setPale(false);
    if (!src || signInLogo) return;
    let live = true;
    void analyzeLogo(src).then((logo) => {
      if (live) setPale(!!logo && logo.hasTransparency && logo.luminance > 0.3);
    });
    return () => {
      live = false;
    };
  }, [src, signInLogo]);

  if (!hasBrandingData) return null;
  if (!src || failed) {
    return <span className={cn("block truncate font-semibold tracking-tight", small ? "text-xl" : "text-3xl")}>{brandName}</span>;
  }
  return (
    <span className={cn("inline-flex max-w-full rounded-2xl", (signInLogo || pale) && (small ? "bg-black p-2" : "bg-black p-3"))}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={brandName}
        onError={() => setFailed(true)}
        className={cn("w-auto object-contain", small ? "h-10 max-w-[160px]" : "h-20 max-w-[240px]")}
      />
    </span>
  );
}
