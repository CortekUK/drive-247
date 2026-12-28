"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { ChevronDown, MapPin } from "lucide-react-nw";

import { Select, SelectContent, SelectItem } from "@nw/components/ui/select";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { cn } from "@nw/lib/utils";

import type { PlaceOption } from "./choose-screen";

/** The two fields over the cars: the place, and the dates. */
export const BAR_FIELD =
  "relative flex h-[54px] min-w-0 sm:h-[60px] items-center gap-3 rounded-2xl border border-pv-fg/[0.09] bg-pv-card px-4 outline-none transition-colors duration-200 focus-within:border-pv-primary focus-visible:ring-[3px] focus-visible:ring-pv-primary/25";

/** "Deliver to my address": not a place of the company's, so it has an id of its own. */
export const TO_ME = "deliver-to-me";

/** The company's own address has no id, and a list value cannot be empty. */
const OWN_ADDRESS = "own-address";

/**
 * Where the car is collected and returned. The whole field opens the list, and
 * each place says its address and what it adds to the bill.
 */
export function PlacePicker({ places, placeId, onPlace }: {
  places: readonly PlaceOption[];
  placeId: string | null;
  onPlace: (id: string | null) => void;
}) {
  const { formatCurrency } = useTenantBranding();
  const place = places.find((p) => p.id === placeId) ?? places[0];
  const field = (
    <>
      <MapPin aria-hidden className="size-[18px] shrink-0 text-pv-primary" />
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-medium text-pv-muted-fg">{place?.id === TO_ME ? "Delivery and collection" : place?.returnTo ? "Pick up at" : "Pick up and return at"}</span>
        <span className="block truncate text-[15px] font-semibold text-pv-fg" title={place?.address ?? undefined}>
          {place?.label ?? "The company will confirm the address"}
          {place && place.fee > 0 ? <span className="font-normal text-pv-muted-fg"> {place.from ? "from " : "+"}{formatCurrency(place.fee)}</span> : null}
        </span>
      </span>
    </>
  );
  if (places.length < 2) return <div className={BAR_FIELD}>{field}</div>;
  return (
    <Select
      value={placeId ?? OWN_ADDRESS}
      onValueChange={(value) => onPlace(value === OWN_ADDRESS ? null : value)}
    >
      <SelectPrimitive.Trigger
        aria-label={`Pick up and return at ${place?.label ?? ""}`}
        className={cn(BAR_FIELD, "group cursor-pointer text-left data-[state=open]:border-pv-primary")}
      >
        {field}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-pv-muted-fg transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </SelectPrimitive.Trigger>
      <SelectContent
        collisionPadding={12}
        className="w-[var(--radix-select-trigger-width)] rounded-2xl border-pv-fg/[0.09] bg-pv-card text-pv-fg shadow-lg"
      >
        {places.map((p) => (
          <SelectItem
            key={p.id ?? OWN_ADDRESS}
            value={p.id ?? OWN_ADDRESS}
            className="cursor-pointer rounded-xl py-2.5 pl-3 pr-10 focus:bg-pv-primary/[0.06] focus:text-pv-fg data-[state=checked]:bg-pv-primary/[0.08] *:data-[slot=select-item-indicator]:right-3.5 [&_svg]:text-pv-primary *:[span]:last:w-full"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{p.label}</span>
              {p.address && p.address !== p.label ? (
                <span className="block truncate text-[12.5px] text-pv-muted-fg max-sm:whitespace-normal">{p.address}</span>
              ) : null}
              {p.returnTo ? <span className="block truncate text-[12.5px] text-pv-muted-fg">Return it to {p.returnTo}</span> : null}
            </span>
            {p.fee > 0 ? <span className="shrink-0 text-[13px] tabular-nums text-pv-muted-fg">{p.from ? "from " : "+"}{formatCurrency(p.fee)}</span> : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
