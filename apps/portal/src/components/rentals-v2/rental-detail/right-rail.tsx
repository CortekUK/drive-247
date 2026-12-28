"use client";

import type { ReactNode } from "react";
import type { RentalDetailV2 } from "./use-rental-detail-v2";
import { RailMessages } from "./rail-messages";
import { RailActivity } from "./rail-activity";
import { RailTrax } from "./rail-trax";
import { RailNotifications } from "./rail-notifications";
import { Bell, History, MessagesSquare, ReceiptText, Sparkles } from "lucide-react";
import { ContextTabs, type ContextTab } from "@/components/timeline-v2/context-rail";
import { RailManagement } from "./rail-management";

/**
 * On a phone these three open as a white page of loose text. This gives them
 * a line under the title and a tinted ground for their cards to sit on
 * (Hamza, 28 Dec 2026). It reaches over the sheet's own padding, so the ground
 * meets the screen's edges. From md up it is not a box at all.
 */
function PhoneGround({ children }: { children: ReactNode }) {
  return (
    <div className="md:contents max-md:-mx-4 max-md:-mb-[calc(env(safe-area-inset-bottom,0px)+1rem)] max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col max-md:border-t max-md:border-foreground/10 max-md:bg-primary/[0.05] max-md:px-4 max-md:pb-[env(safe-area-inset-bottom,0px)] max-md:pt-4">
      {children}
    </div>
  );
}

/**
 * This rental's context views, as data.
 *
 * The desktop column renders them as a tab strip; on a phone the dock renders
 * one icon per entry, each opening that view directly. Both read this, so a
 * view cannot exist in one place and not the other.
 */
export function rentalRailTabs(detail: RentalDetailV2): ContextTab[] {
  return [
    { id: "management", label: "Management", icon: ReceiptText, showLabel: true, scroll: false, content: <RailManagement detail={detail} /> },
    // Opening Messages joins the realtime room and marks messages read. Do not pre-mount it.
    { id: "messages", label: "Messages", icon: MessagesSquare, scroll: false, content: <RailMessages detail={detail} /> },
    { id: "notifications", label: "Notifications", icon: Bell, scroll: false, content: <PhoneGround><RailNotifications detail={detail} /></PhoneGround> },
    { id: "activity", label: "Activity", icon: History, scroll: false, content: <PhoneGround><RailActivity detail={detail} /></PhoneGround> },
    // Last, outline — the Trax glyph (the sparkle inside the Trax mark), unfilled.
    // Trax keeps its thread across tab switches, and only wakes on first view (see rail-trax.tsx).
    { id: "trax", label: "Trax", icon: Sparkles, keepMounted: true, scroll: false, padded: false, content: <PhoneGround><RailTrax detail={detail} /></PhoneGround> },
  ];
}

export function RightRail({ detail }: { detail: RentalDetailV2; refetch: () => void }) {
  return <div className="flex h-full min-h-0 flex-col" data-tour="rental-right-rail">
    <ContextTabs label="Rental context" defaultValue="management" tabs={rentalRailTabs(detail)} iconsOnly />
  </div>;
}

export default RightRail;
