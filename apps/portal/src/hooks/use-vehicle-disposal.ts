import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface DisposalData {
  disposal_date: string;
  sale_proceeds: number;
  disposal_buyer?: string;
  disposal_notes?: string;
}

export function useVehicleDisposal(vehicleId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const disposeMutation = useMutation({
    mutationFn: async (disposalData: DisposalData) => {
      const { data, error } = await supabase.rpc('dispose_vehicle', {
        p_vehicle_id: vehicleId,
        p_disposal_date: disposalData.disposal_date,
        p_sale_proceeds: disposalData.sale_proceeds,
        p_buyer: disposalData.disposal_buyer || null,
        p_notes: disposalData.disposal_notes || null,
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicle', vehicleId] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['vehicleEvents', vehicleId] });
      queryClient.invalidateQueries({ queryKey: ['pnlEntries'] });

      toast({
        title: "Car retired",
        description: "It has left your fleet and your website. You can undo this on the car's page.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "The car wasn't retired. Please try again.",
        variant: "destructive",
      });
      console.error('Disposal error:', error);
    },
  });

  const undoDisposalMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('undo_vehicle_disposal', {
        p_vehicle_id: vehicleId,
      });

      if (error) throw error;
      return data;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['vehicle', vehicleId] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      // The list page keys on ["vehicles-list", tenant?.id]; the bare
      // ['vehicles'] above never matches it, so the list would stay stale.
      queryClient.invalidateQueries({ queryKey: ['vehicles-list'] });
      queryClient.invalidateQueries({ queryKey: ['vehicleEvents', vehicleId] });
      queryClient.invalidateQueries({ queryKey: ['pnlEntries'] });

      // The RPC un-disposes the vehicle even when it cannot put back the
      // maintenance jobs / blocked dates / reminders that disposal removed
      // (e.g. a newly-added block now overlaps one being restored). Saying
      // "Car is back" in that case would be a lie, and the operator would
      // never know to retry — the journal is deliberately kept so a second
      // Undo replays it once the conflict is cleared.
      if (data?.restore_failed) {
        toast({
          title: "Car is back, but not everything with it",
          description:
            "Its maintenance jobs, blocked dates or reminders could not be put back. Clear any blocked dates that clash, then press Undo again.",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Car is back",
        description: "It is in your fleet again.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "The car wasn't brought back. Please try again.",
        variant: "destructive",
      });
      console.error('Undo disposal error:', error);
    },
  });

  const calculateBookCostMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('calculate_vehicle_book_cost', {
        p_vehicle_id: vehicleId,
      });

      if (error) throw error;
      return data;
    },
  });

  return {
    disposeVehicle: disposeMutation.mutateAsync,
    undoDisposal: undoDisposalMutation.mutateAsync,
    calculateBookCost: calculateBookCostMutation.mutateAsync,
    isDisposing: disposeMutation.isPending,
    isUndoing: undoDisposalMutation.isPending,
    isCalculatingBookCost: calculateBookCostMutation.isPending,
  };
}