"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/growth/leads", label: "Board" },
  { href: "/growth/leads/sources", label: "Sources" },
] as const;

/**
 * The Growth > Leads group: the title and the Board / Sources switch, shared by
 * both routes (spec 01.4). The switch is a segmented pill in the v2 style.
 */
export function GrowthLeadsChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const onSources = pathname?.startsWith("/growth/leads/sources") ?? false;
  const isActive = (href: string) => (href === "/growth/leads/sources" ? onSources : !onSources);

  return (
    <div className="w-full space-y-5 px-1 md:pt-[23.25px]">
      <h1 className="text-3xl font-semibold leading-tight tracking-tight">Leads</h1>
      <div className="inline-flex items-center gap-1 rounded-full bg-muted p-1">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
              isActive(t.href) ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {children}
    </div>
  );
}
