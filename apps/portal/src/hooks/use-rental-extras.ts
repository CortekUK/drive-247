import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useManagerPermissions } from '@/hooks/use-manager-permissions';
import { toast } from '@/hooks/use-toast';
import { useV2 } from '@/lib/v2-context';

/** v2: the update reached the extra but not its per-vehicle prices. */
/**
 * True when a delete failed because the extra is on bookings: the
 * `rental_extras_selections_extra_id_fkey` foreign key (Postgres 23503) keeps
 * every booking's selection, so trying again can never succeed.
 */
export function isExtraInUseError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return !!e && (e.code === '23503' || /rental_extras_selections_extra_id_fkey/.test(e.message ?? ''));
}

export const VEHICLE_PRICES_NOT_SAVED ="The extra was saved, but its vehicle prices couldn't be updated. Try saving again.";

export interface VehiclePricing {
  id: string;
  vehicle_id: string;
  price: number;
  vehicle_reg?: string;
  vehicle_make?: string;
  vehicle_model?: string;
}

export interface RentalExtra {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  price: number;
  pricing_type: 'global' | 'per_vehicle';
  /** 'per_trip' (flat) or 'per_day' (× rental days). */
  billing_type: 'per_trip' | 'per_day';
  image_urls: string[];
  is_active: boolean;
  max_quantity: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  /** Computed: total quantity booked across all rentals */
  booked_quantity: number;
  /** Computed: remaining stock (max_quantity - booked). null for toggle extras */
  remaining_stock: number | null;
  /** Computed: per-vehicle pricing rows (only for per_vehicle extras) */
  vehicle_pricing: VehiclePricing[];
  /** True when the bookings read failed, so `remaining_stock` is not real. */
  stock_unknown?: boolean;
  /** True when the vehicle-price read failed, so `vehicle_pricing` is not real. */
  vehicle_pricing_unknown?: boolean;
}

export interface CreateRentalExtraInput {
  name: string;
  description?: string | null;
  price: number;
  pricing_type?: 'global' | 'per_vehicle';
  billing_type?: 'per_trip' | 'per_day';
  vehicle_pricing?: { vehicle_id: string; price: number }[];
  image_urls?: string[];
  is_active?: boolean;
  max_quantity?: number | null;
  sort_order?: number;
}

export interface UpdateRentalExtraInput {
  id: string;
  name?: string;
  description?: string | null;
  price?: number;
  pricing_type?: 'global' | 'per_vehicle';
  billing_type?: 'per_trip' | 'per_day';
  vehicle_pricing?: { vehicle_id: string; price: number }[];
  image_urls?: string[];
  is_active?: boolean;
  max_quantity?: number | null;
  sort_order?: number;
}

export const useRentalExtras = () => {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  // v2 (northwind): a failed vehicle-price write is reported, not logged away.
  const strictVehiclePricing = useV2('chrome');
  const { isOps } = useManagerPermissions();

  const {
    data: extras,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['rental-extras', tenant?.id],
    queryFn: async (): Promise<RentalExtra[]> => {
      if (!tenant?.id) return [];

      // Fetch extras
      const { data, error } = await supabase
        .from('rental_extras')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('sort_order', { ascending: true });

      if (error) {
        console.error('[RentalExtras] Error fetching extras:', error);
        throw error;
      }

      // Fetch booked quantities for quantity-based extras
      const quantityExtras = (data || []).filter((e: any) => e.max_quantity !== null);
      let bookedMap: Record<string, number> = {};
      let stockUnknown = false;
      let vehiclePricingUnknown = false;

      if (quantityExtras.length > 0) {
        const { data: selections, error: selectionsError } = await supabase
          .from('rental_extras_selections')
          .select('extra_id, quantity')
          .in('extra_id', quantityExtras.map((e: any) => e.id));

        if (selectionsError) stockUnknown = true;
        if (selections) {
          for (const sel of selections) {
            bookedMap[sel.extra_id] = (bookedMap[sel.extra_id] || 0) + sel.quantity;
          }
        }
      }

      // Fetch vehicle pricing for per_vehicle extras
      const perVehicleExtras = (data || []).filter((e: any) => e.pricing_type === 'per_vehicle');
      let vehiclePricingMap: Record<string, VehiclePricing[]> = {};

      if (perVehicleExtras.length > 0) {
        const { data: pricingRows, error: pricingError } = await supabase
          .from('rental_extras_vehicle_pricing')
          .select('id, extra_id, vehicle_id, price, vehicles(reg, make, model)')
          .in('extra_id', perVehicleExtras.map((e: any) => e.id));

        if (pricingError) vehiclePricingUnknown = true;
        if (pricingRows) {
          for (const row of pricingRows as any[]) {
            if (!vehiclePricingMap[row.extra_id]) {
              vehiclePricingMap[row.extra_id] = [];
            }
            vehiclePricingMap[row.extra_id].push({
              id: row.id,
              vehicle_id: row.vehicle_id,
              price: Number(row.price),
              vehicle_reg: row.vehicles?.reg,
              vehicle_make: row.vehicles?.make,
              vehicle_model: row.vehicles?.model,
            });
          }
        }
      }

      return (data || []).map((extra: any) => ({
        ...extra,
        image_urls: extra.image_urls || [],
        booked_quantity: bookedMap[extra.id] || 0,
        remaining_stock: extra.max_quantity !== null
          ? Math.max(0, extra.max_quantity - (bookedMap[extra.id] || 0))
          : null,
        vehicle_pricing: vehiclePricingMap[extra.id] || [],
        stock_unknown: stockUnknown && extra.max_quantity !== null,
        vehicle_pricing_unknown: vehiclePricingUnknown && extra.pricing_type === 'per_vehicle',
      })) as RentalExtra[];
    },
    enabled: !!tenant?.id,
    staleTime: 30 * 1000,
  });

  const createExtraMutation = useMutation({
    mutationFn: async (input: CreateRentalExtraInput): Promise<RentalExtra> => {
      if (!tenant?.id) throw new Error('No tenant ID available');
      if (isOps && input.pricing_type === 'per_vehicle') {
        throw new Error("Only an admin can set an extra's price on a car. Nothing was saved.");
      }

      const { data, error } = await supabase
        .from('rental_extras')
        .insert({
          tenant_id: tenant.id,
          name: input.name,
          description: input.description ?? null,
          price: input.price,
          pricing_type: input.pricing_type ?? 'global',
          billing_type: input.billing_type ?? 'per_trip',
          image_urls: input.image_urls ?? [],
          is_active: input.is_active ?? true,
          max_quantity: input.max_quantity ?? null,
          sort_order: input.sort_order ?? (extras?.length || 0),
        })
        .select()
        .single();

      if (error) {
        console.error('[RentalExtras] Create error:', error);
        throw error;
      }

      // Insert vehicle pricing rows if per_vehicle
      if (input.pricing_type === 'per_vehicle' && input.vehicle_pricing?.length) {
        const { error: vpError } = await supabase
          .from('rental_extras_vehicle_pricing')
          .insert(
            input.vehicle_pricing.map((vp) => ({
              extra_id: data.id,
              vehicle_id: vp.vehicle_id,
              price: vp.price,
            }))
          );
        if (vpError) {
          console.error('[RentalExtras] Vehicle pricing insert error:', vpError);
          if (strictVehiclePricing) {
            toast({
              title: 'Vehicle prices not saved',
              description: "The extra was added, but its per-vehicle prices couldn't be saved. Edit the extra to add them again.",
              variant: 'destructive',
            });
          }
        }
      }

      return data as RentalExtra;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rental-extras', tenant?.id] });
      toast({
        title: 'Extra Added',
        description: 'New rental extra has been added successfully.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message.includes('unique')
          ? 'An extra with this name already exists.'
          : `Failed to add extra: ${error.message}`,
        variant: 'destructive',
      });
    },
  });

  const updateExtraMutation = useMutation({
    mutationFn: async (input: UpdateRentalExtraInput): Promise<RentalExtra> => {
      const { id, vehicle_pricing: wantedPricing, ...updates } = input;
      let vehicle_pricing = wantedPricing;

      // Ops can't set prices on a car and the database refuses them. Unchanged prices are
      // left alone, so they can still edit the rest of the extra.
      if (isOps && wantedPricing) {
        const key = (rows: { vehicle_id: string; price: number }[]) =>
          rows.map((r) => `${r.vehicle_id}:${Number(r.price)}`).sort().join();
        const saved = extras?.find((e) => e.id === id)?.vehicle_pricing ?? [];
        if (updates.pricing_type === 'per_vehicle' && key(wantedPricing) !== key(saved)) {
          throw new Error("Only an admin can change an extra's price on a car. Nothing was saved.");
        }
        vehicle_pricing = undefined;
      }

      const { data, error } = await supabase
        .from('rental_extras')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('[RentalExtras] Update error:', error);
        throw error;
      }

      // If vehicle_pricing is provided, replace all rows
      if (vehicle_pricing !== undefined) {
        // Delete existing rows
        const { error: vpDeleteError } = await supabase
          .from('rental_extras_vehicle_pricing')
          .delete()
          .eq('extra_id', id);
        if (vpDeleteError && strictVehiclePricing) {
          queryClient.invalidateQueries({ queryKey: ['rental-extras', tenant?.id] });
          throw new Error(VEHICLE_PRICES_NOT_SAVED);
        }

        // Insert new rows if per_vehicle
        if (updates.pricing_type === 'per_vehicle' && vehicle_pricing.length > 0) {
          const { error: vpError } = await supabase
            .from('rental_extras_vehicle_pricing')
            .insert(
              vehicle_pricing.map((vp) => ({
                extra_id: id,
                vehicle_id: vp.vehicle_id,
                price: vp.price,
              }))
            );
          if (vpError) {
            console.error('[RentalExtras] Vehicle pricing update error:', vpError);
            if (strictVehiclePricing) {
              queryClient.invalidateQueries({ queryKey: ['rental-extras', tenant?.id] });
              throw new Error(VEHICLE_PRICES_NOT_SAVED);
            }
          }
        }
      }

      return data as RentalExtra;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rental-extras', tenant?.id] });
      toast({
        title: 'Extra Updated',
        description: 'Rental extra has been updated successfully.',
      });
    },
    onError: (error: Error) => {
      if (error.message === VEHICLE_PRICES_NOT_SAVED) {
        toast({ title: 'Vehicle prices not saved', description: error.message, variant: 'destructive' });
        return;
      }
      toast({
        title: 'Error',
        description: error.message.includes('unique')
          ? 'An extra with this name already exists.'
          : `Failed to update extra: ${error.message}`,
        variant: 'destructive',
      });
    },
  });

  const deleteExtraMutation = useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const { error } = await supabase
        .from('rental_extras')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('[RentalExtras] Delete error:', error);
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rental-extras', tenant?.id] });
      toast({
        title: 'Extra Deleted',
        description: 'Rental extra has been removed.',
      });
    },
    onError: (error: Error) => {
      // v2: an extra that is on bookings cannot be deleted (the database keeps
      // their selections). The delete dialog says so in words and offers to
      // deactivate it, so no raw constraint message here.
      if (strictVehiclePricing && isExtraInUseError(error)) return;
      toast({
        title: 'Error',
        description: `Failed to delete extra: ${error.message}`,
        variant: 'destructive',
      });
    },
  });

  return {
    extras: extras || [],
    activeExtras: (extras || []).filter((e) => e.is_active),
    isLoading,
    error,
    refetch,
    isFetching,
    /** False until the extras read has returned rows (or an empty list) once. */
    hasLoaded: extras !== undefined,
    createExtra: createExtraMutation.mutateAsync,
    isCreating: createExtraMutation.isPending,
    updateExtra: updateExtraMutation.mutateAsync,
    isUpdating: updateExtraMutation.isPending,
    deleteExtra: deleteExtraMutation.mutateAsync,
    isDeleting: deleteExtraMutation.isPending,
  };
};
