"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Settings as SettingsIcon } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui-v2/sheet";
import {
  NavDashboard,
  NavRentals,
  NavCustomers,
  NavVehicles,
  NavAvailability,
  NavAgreements,
  NavFinances,
  NavInsights,
} from "@/components/icons/nav-icons";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useV2 } from "@/lib/v2-context";

type Item = { name: string; href: string; icon: any; show?: boolean };

/**
 * A way off the full-screen calendar to the rest of the portal.
 *
 * The v2 Rentals calendar (`/rentals?view=calendar`) is full screen with no app
 * sidebar and no top bar (Oct 2 2026), so the board itself has to carry the
 * navigation. "List view" only returns to the rentals list; on the INSTALLED
 * DESKTOP APP there is no browser Back, so without this an operator who opened
 * the calendar had no in-app way to reach Customers, Vehicles, Settings and the
 * rest — they had to close and reopen the app (reported by a Jangram operator,
 * Jan 2027).
 *
 * A slide-over that lists the same top-level sections the sidebar shows, gated
 * the same way: `canAccessRoute` for a manager's grants, and `useV2` for the two
 * area-gated rows, so the menu can never offer a page the sidebar would hide or
 * a route that 404s for this tenant.
 */
export function CalendarNavMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { canAccessRoute } = useManagerPermissions();
  const financesV2 = useV2("finances");
  const insightsV2 = useV2("insights");

  const items: Item[] = (
    [
      { name: "Dashboard", href: "/", icon: NavDashboard },
      { name: "Rentals", href: "/rentals", icon: NavRentals },
      { name: "Customers", href: "/customers", icon: NavCustomers },
      { name: "Vehicles", href: "/vehicles", icon: NavVehicles },
      // `/blocked-dates` is the route; "Availability" is what the page is for.
      { name: "Availability", href: "/blocked-dates", icon: NavAvailability },
      { name: "Agreements", href: "/agreements", icon: NavAgreements },
      { name: "Finances", href: "/finances", icon: NavFinances, show: financesV2 },
      { name: "Insights", href: "/insights", icon: NavInsights, show: insightsV2 },
      { name: "Settings", href: "/settings", icon: SettingsIcon },
    ] as Item[]
  ).filter((i) => i.show !== false && canAccessRoute(i.href));

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : !!pathname?.startsWith(href);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Open navigation menu">
          <Menu size={14} />
          Menu
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 p-0">
        <SheetHeader className="px-4 pt-4 pb-2">
          <SheetTitle>Go to</SheetTitle>
        </SheetHeader>
        <nav className="px-2 pb-6">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] font-medium transition-colors ${
                isActive(item.href)
                  ? "bg-primary/10 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]"
                  : "text-foreground hover:bg-muted"
              }`}
            >
              <item.icon className="size-[18px] shrink-0" />
              <span className="truncate">{item.name}</span>
            </Link>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
