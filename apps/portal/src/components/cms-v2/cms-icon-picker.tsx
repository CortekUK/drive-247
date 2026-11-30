"use client";

/**
 * The picker behind every clickable icon on the live preview. The site posts
 * the icon's CMS address; this dialog reports the chosen icon name and the
 * editor writes it as a draft, like any other edit.
 *
 * The names match CMS_ICONS in the booking site
 * (apps/booking/src/northwind-site/lib/cms/cms-icon.tsx); keep the two in step.
 */

import { useMemo, useState } from "react";
import {
  Award, Baby, BadgeCheck, Banknote, Building2, Bus, Calendar, CalendarCheck, CalendarClock, CalendarDays, Car,
  CarFront, CarTaxiFront, Caravan, Check, CircleCheck, Clock, CreditCard, Fuel, Gauge, Gift, Handshake, Heart,
  Hotel, House, IdCard, Key, KeyRound, Leaf, Luggage, Mail, MapPin, MapPinned, MessageCircle, Mountain, Navigation,
  Percent, Phone, Plane, PlaneLanding, Receipt, Route, Search, ShieldCheck, Signpost, Smartphone, Smile, Snowflake,
  Sparkles, Star, Sun, Tag, ThumbsUp, Timer, TrainFront, Truck, Umbrella, Users, Wallet, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { Input } from "@/components/ui-v2/input";
import { cn } from "@/lib/utils";

/** Grouped, with a few plain search words for each icon. */
const GROUPS: { label: string; icons: [string, LucideIcon, string][] }[] = [
  {
    label: "Places",
    icons: [
      ["MapPin", MapPin, "location pin place address"],
      ["MapPinned", MapPinned, "map location"],
      ["Navigation", Navigation, "arrow direction gps"],
      ["Route", Route, "road trip way"],
      ["Signpost", Signpost, "sign direction"],
      ["Plane", Plane, "airport flight"],
      ["PlaneLanding", PlaneLanding, "airport arrival landing"],
      ["Building2", Building2, "office city building"],
      ["House", House, "home address"],
      ["Hotel", Hotel, "hotel stay"],
      ["TrainFront", TrainFront, "train station"],
      ["Bus", Bus, "bus station"],
    ],
  },
  {
    label: "Cars",
    icons: [
      ["Car", Car, "car vehicle"],
      ["CarFront", CarFront, "car vehicle front"],
      ["CarTaxiFront", CarTaxiFront, "taxi cab"],
      ["Truck", Truck, "van truck"],
      ["Caravan", Caravan, "camper caravan"],
      ["Key", Key, "key keys"],
      ["KeyRound", KeyRound, "key keys"],
      ["Fuel", Fuel, "fuel petrol gas"],
      ["Gauge", Gauge, "speed mileage"],
      ["Zap", Zap, "electric charge fast"],
      ["Wrench", Wrench, "service repair"],
    ],
  },
  {
    label: "Dates and time",
    icons: [
      ["CalendarDays", CalendarDays, "calendar date day"],
      ["Calendar", Calendar, "calendar date"],
      ["CalendarCheck", CalendarCheck, "calendar booked date"],
      ["CalendarClock", CalendarClock, "calendar time"],
      ["Clock", Clock, "clock time hours"],
      ["Timer", Timer, "timer quick"],
    ],
  },
  {
    label: "Money and papers",
    icons: [
      ["IdCard", IdCard, "id licence license card"],
      ["CreditCard", CreditCard, "card payment pay"],
      ["Wallet", Wallet, "wallet money"],
      ["Banknote", Banknote, "cash money"],
      ["Receipt", Receipt, "receipt bill invoice"],
      ["Percent", Percent, "discount percent"],
      ["Tag", Tag, "price tag"],
      ["Gift", Gift, "gift offer"],
    ],
  },
  {
    label: "Trust",
    icons: [
      ["ShieldCheck", ShieldCheck, "safe insurance shield"],
      ["BadgeCheck", BadgeCheck, "verified badge"],
      ["Check", Check, "tick check"],
      ["CircleCheck", CircleCheck, "tick check done"],
      ["Award", Award, "award prize"],
      ["Star", Star, "star rating"],
      ["Heart", Heart, "heart love"],
      ["ThumbsUp", ThumbsUp, "like good"],
      ["Smile", Smile, "happy smile"],
      ["Handshake", Handshake, "deal handshake"],
    ],
  },
  {
    label: "Other",
    icons: [
      ["Phone", Phone, "phone call"],
      ["Mail", Mail, "email mail"],
      ["MessageCircle", MessageCircle, "chat message"],
      ["Smartphone", Smartphone, "phone mobile app"],
      ["Luggage", Luggage, "luggage bags"],
      ["Baby", Baby, "child seat baby"],
      ["Users", Users, "people seats passengers"],
      ["Snowflake", Snowflake, "air con cold winter"],
      ["Sun", Sun, "sun summer"],
      ["Umbrella", Umbrella, "rain umbrella"],
      ["Mountain", Mountain, "mountain trip"],
      ["Leaf", Leaf, "eco green"],
      ["Sparkles", Sparkles, "clean new"],
    ],
  },
];

/** Splits "CalendarDays" into "Calendar days" for the tooltip and screen readers. */
const nice = (name: string) =>
  name.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).replace(/ (\w)/g, (m) => m.toLowerCase());

export type IconTarget = {
  path: string;
  /** What is stored now ("" when the design's own icon shows). */
  value: string;
  /** The design's own icon. */
  fallback: string;
};

export function CmsIconPicker({
  target,
  onClose,
  onPick,
}: {
  target: IconTarget | null;
  onClose: () => void;
  /** "" means back to the design's own icon. */
  onPick: (name: string) => void;
}) {
  const [query, setQuery] = useState("");
  const shown = target ? target.value || target.fallback : "";

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GROUPS;
    return GROUPS.map((g) => ({
      ...g,
      icons: g.icons.filter(([name, , words]) => name.toLowerCase().includes(q) || words.includes(q)),
    })).filter((g) => g.icons.length > 0);
  }, [query]);

  const choose = (name: string) => {
    onPick(name === target?.fallback ? "" : name);
    setQuery("");
    onClose();
  };

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) {
          setQuery("");
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Change this icon</DialogTitle>
          <DialogDescription>Pick an icon. It shows on your website once you publish.</DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search, for example car, airport or key"
            className="pl-9"
            autoFocus
          />
        </div>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {groups.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No icon matches “{query.trim()}”.</p>
          ) : (
            groups.map((group) => (
              <div key={group.label} className="mt-3 first:mt-1">
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">{group.label}</p>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                  {group.icons.map(([name, Icon]) => {
                    const active = name === shown;
                    return (
                      <button
                        key={name}
                        type="button"
                        title={nice(name)}
                        aria-label={nice(name)}
                        aria-pressed={active}
                        onClick={() => choose(name)}
                        className={cn(
                          "flex aspect-square items-center justify-center rounded-lg border transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-transparent text-foreground hover:border-border hover:bg-muted"
                        )}
                      >
                        <Icon className="size-5" strokeWidth={1.75} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {target?.value ? (
          <div className="flex justify-end border-t pt-3">
            <Button variant="ghost" size="sm" onClick={() => choose(target.fallback)}>
              Use the original icon
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
