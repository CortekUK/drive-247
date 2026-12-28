"use client";

/**
 * What the customer page reads: the whole assembled record, the write path, the
 * permission, and the two outputs that can fall behind their inputs.
 */

import { useMemo } from "react";
import { useTenant } from "@/contexts/TenantContext";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { summaryDrift, verificationDrift } from "./derive";
import { useCustomerRecord } from "./use-customer-record";
import { useCustomerDraft } from "./use-customer-draft";

export function useCustomerDetailV2(id: string) {
  const { tenant } = useTenant();
  const { canEdit } = useManagerPermissions();
  const { record, isLoading, notFound, error } = useCustomerRecord(id);
  const { set, saving } = useCustomerDraft(id);

  /**
   * The two things on this screen that can be out of date, computed once here
   * because the page hands them to its windows and tabs.
   * Two computations of one fact is how they drift.
   */
  const verifyDrift = useMemo(() => (record ? verificationDrift(record) : []), [record]);
  const reviewDrift = useMemo(() => (record ? summaryDrift(record) : []), [record]);

  return {
    record,
    isLoading,
    notFound,
    error,
    set,
    saving,
    verifyDrift,
    reviewDrift,
    canEdit: canEdit("customers"),
    currency: tenant?.currency_code || "USD",
  };
}
