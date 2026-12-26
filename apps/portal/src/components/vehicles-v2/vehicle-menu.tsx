"use client";

/** The ⋯ menu at the top of the car page: what is used less often. */

import { ArrowUpRight, Ban, Clock, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui-v2/dropdown-menu";
import type { VehicleWindow } from "./vehicle-view";

export function VehicleMenu({
  siteUrl,
  onSite,
  canRetire,
  openWindow,
}: {
  /** The page of the booking site this car is listed on. */
  siteUrl: string;
  onSite: boolean;
  canRetire: boolean;
  openWindow: (w: VehicleWindow) => void;
}) {
  return (
    // Not modal: its items open windows, and a modal menu closing under a
    // window that is opening leaves the page unclickable.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="shrink-0" aria-label="More actions" data-tour="vehicle-menu">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem onSelect={() => openWindow("activity")}>
          <Clock />
          Activity
        </DropdownMenuItem>
        {onSite ? (
          <DropdownMenuItem asChild>
            <a href={siteUrl} target="_blank" rel="noreferrer">
              <ArrowUpRight />
              View on website
            </a>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem disabled>
            <ArrowUpRight />
            <span className="min-w-0">
              View on website
              <span className="block text-xs font-normal text-muted-foreground">It is not on your website now</span>
            </span>
          </DropdownMenuItem>
        )}
        {canRetire && (
          <>
            <DropdownMenuSeparator />
            {/* Red by hand: the menu paints its own "destructive" items black. */}
            <DropdownMenuItem
              className="text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:!text-destructive"
              onSelect={() => openWindow("retire")}
            >
              <Ban />
              Retire
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
