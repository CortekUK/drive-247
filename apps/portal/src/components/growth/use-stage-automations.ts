/**
 * Growth > Leads — a column's follow-up steps (feat-035 Part 3).
 * Reads growth_stage_steps for one stage and drives growth_save_steps /
 * growth_set_automation / growth-message-test.
 */
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase, supabaseUntyped } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { throwEdgeError } from "@/lib/edge-error";

export type StepChannel = "email" | "sms";

export interface StageStep {
  position: number;
  wait_minutes: number;
  channel: StepChannel;
  subject: string | null;
  body: string;
  enabled: boolean;
}

export function useStageAutomations(stageId: string | null) {
  const { tenant } = useTenant();
  const qc = useQueryClient();

  const steps = useQuery({
    queryKey: ["growth-steps", tenant?.id, stageId],
    enabled: !!tenant?.id && !!stageId,
    queryFn: async (): Promise<StageStep[]> => {
      const { data, error } = await supabaseUntyped
        .from("growth_stage_steps")
        .select("position, wait_minutes, channel, subject, body, enabled")
        .eq("stage_id", stageId!)
        .order("position");
      if (error) throw error;
      return (data ?? []) as StageStep[];
    },
  });

  const save = useMutation({
    mutationFn: async (next: StageStep[]) => {
      const { error } = await supabaseUntyped.rpc("growth_save_steps", { p_stage: stageId, p_steps: next });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["growth-steps", tenant?.id, stageId] }); toast.success("Saved"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const setAutomation = useMutation({
    mutationFn: async (on: boolean) => {
      const { error } = await supabaseUntyped.rpc("growth_set_automation", { p_stage: stageId, p_on: on });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["growth-board", tenant?.id] });
      qc.invalidateQueries({ queryKey: ["growth-stages", tenant?.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const test = useMutation({
    mutationFn: async (step: { channel: StepChannel; subject: string | null; body: string }) => {
      const { error } = await supabase.functions.invoke("growth-message-test", { body: step });
      if (error) await throwEdgeError(error);
    },
    onSuccess: () => toast.success("Test sent to you"),
    onError: (e: Error) => toast.error(e.message),
  });

  return { steps: steps.data ?? [], loading: steps.isLoading, save, setAutomation, test };
}
