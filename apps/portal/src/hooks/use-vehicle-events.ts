import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface VehicleEvent {
  id: string;
  vehicle_id: string;
  event_type: string;
  event_date: string;
  summary: string;
  reference_id?: string;
  reference_table?: string;
  created_at: string;
}

/** A car's activity, newest first. Read again each time `open` turns true, so it always has the last change. */
export function useVehicleEvents(vehicleId: string, open: boolean) {
  const { tenant } = useTenant();

  // Fetch events for a vehicle
  const { data: events = [], isLoading } = useQuery({
    queryKey: ['vehicleEvents', tenant?.id, vehicleId],
    queryFn: async () => {
      if (!tenant) throw new Error("No tenant context available");

      const { data, error } = await supabase
        .from('vehicle_events')
        .select('*')
        .eq('tenant_id', tenant.id)
        .eq('vehicle_id', vehicleId)
        // When it happened. `event_date` is midnight UTC for a sale, which put it below that day's
        // other events and, in the US, on the evening before.
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as VehicleEvent[];
    },
    enabled: !!tenant && !!vehicleId && open,
    staleTime: 0,
  });

  return {
    events,
    isLoading,
  };
}