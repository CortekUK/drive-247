"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { StartDraftRental } from "@/components/rentals-v2/rental-drafts";
import { useStaffFlow } from "@/components/rentals-v2/new-rental/staff-flow";
import StaffNewRental from "@/components/rentals-v2/new-rental/staff-new-rental";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useV2 } from "@/lib/v2-context";

/** v1's form, 6,000 lines: only a company on v1 downloads it (feat-047, 01.5). */
const LegacyNewRental = dynamic(() => import("./legacy-new-rental"));

export default function NewRentalPage() {
  return useV2("rentals") ? <NewRentalV2 /> : <LegacyNewRental />;
}

function NewRentalV2() {
  const staffFlow = useStaffFlow();
  const router = useRouter();
  const { canEdit, isLoading } = useManagerPermissions();
  // Nobody who may not change rentals can make one, as in v1. Waits for a manager's
  // permissions, so one who does have it is not sent away while they load.
  const mayCreate = canEdit("rentals");
  useEffect(() => {
    if (!isLoading && !mayCreate) router.replace("/rentals");
  }, [isLoading, mayCreate, router]);
  if (!mayCreate) return null;
  return staffFlow ? <StaffNewRental /> : <StartDraftRental />;
}
