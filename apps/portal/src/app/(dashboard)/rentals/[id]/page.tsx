"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { V2RentalLock } from "@/components/rentals/v2-rental-lock";
import { RentalDetailV2 } from "@/components/rentals-v2/rental-detail/rental-detail-v2";
import { LegacyDetailTimeline } from "@/components/timeline-v2/legacy-detail-timeline";
import { useV2 } from "@/lib/v2-context";

/** v1's page, over 7,000 lines: only a company on v1 downloads it (feat-047, 01.5). */
const RentalDetail = dynamic(() => import("./legacy-rental-detail"));

/** Preserve each tenant's existing detail screen. The shared calendar is
 * available in its context tabs on V2, and an adjacent right rail on legacy. */
export default function RentalDetailPage() {
  const v2 = useV2("rentals");
  const id = useParams().id as string;
  // v1 only: a rental made from the company's v2 link is shown but not changed here (V2RentalLock).
  return v2 ? <RentalDetailV2 /> : <V2RentalLock rentalId={id}><LegacyDetailTimeline kind="rental" id={id}><RentalDetail /></LegacyDetailTimeline></V2RentalLock>;
}
