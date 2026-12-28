import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/TenantContext";
import { formatCurrency } from "@/lib/format-utils";
import { calculateTotalMileageAllowance, getMileageTier, isUnlimitedMileage } from "@/lib/mileage-utils";
import { parseLocalDate } from "@/lib/date-utils";

export interface SuperchargerSummary {
  chargeCount: number;
  pendingCount: number;
  totalAmount: number;
  isSyncing: boolean;
}

export interface MileageSummary {
  pickupMileage: number;
  returnMileage: number;
  milesDriven: number;
  allowedMileage: number | null; // null = unlimited
  excessMiles: number;
  excessRate: number | null;
  chargeAmount: number | null;
  tier: string;
  isUnlimited: boolean;
  /** Tesla Supercharger data — only present when vehicle has tesla_fleet_enabled */
  supercharger?: SuperchargerSummary | null;
}

export type HandoverType = "giving" | "receiving";

export interface HandoverPhoto {
  id: string;
  handover_id: string;
  file_path: string;
  file_url: string;
  file_name: string;
  caption: string | null;
  uploaded_at: string;
}

export interface KeyHandover {
  id: string;
  rental_id: string;
  handover_type: HandoverType;
  notes: string | null;
  mileage: number | null;
  handed_at: string | null;
  handed_by: string | null;
  created_at: string;
  photos: HandoverPhoto[];
}

/** The signed-in staff member's app_users.id, or null. */
async function currentAppUserId(): Promise<string | null> {
  try {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user?.id) return null;
    const { data } = await supabase.from("app_users").select("id").eq("auth_user_id", auth.user.id).maybeSingle();
    return (data as any)?.id ?? null;
  } catch {
    return null;
  }
}

export function useKeyHandover(rentalId: string | undefined) {
  const { toast } = useToast();
  const { tenant } = useTenant();
  const queryClient = useQueryClient();

  // Fetch handovers for this rental
  const { data: handovers, isLoading } = useQuery({
    queryKey: ["key-handovers", rentalId],
    queryFn: async () => {
      if (!rentalId) return [];

      const { data, error } = await supabase
        .from("rental_key_handovers")
        .select(`
          *,
          photos:rental_handover_photos(*)
        `)
        .eq("rental_id", rentalId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data as KeyHandover[];
    },
    enabled: !!rentalId,
  });

  // Get specific handover (giving or receiving)
  const getHandover = (type: HandoverType): KeyHandover | undefined => {
    return handovers?.find((h) => h.handover_type === type);
  };

  // Create or get handover record
  const ensureHandover = useMutation({
    mutationFn: async (type: HandoverType) => {
      if (!rentalId) throw new Error("Rental ID required");

      // Check if handover already exists
      const { data: existing } = await supabase
        .from("rental_key_handovers")
        .select("id")
        .eq("rental_id", rentalId)
        .eq("handover_type", type)
        .maybeSingle();

      if (existing) return existing;

      // Create new handover record (upsert to avoid conflict on race conditions)
      const { data, error } = await supabase
        .from("rental_key_handovers")
        .upsert({
          rental_id: rentalId,
          handover_type: type,
          tenant_id: tenant?.id,
        }, { onConflict: 'rental_id,handover_type' })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["key-handovers", rentalId] });
    },
  });

  // Upload photo
  const uploadPhoto = useMutation({
    mutationFn: async ({
      type,
      file,
      caption,
    }: {
      type: HandoverType;
      file: File;
      caption?: string;
    }) => {
      if (!rentalId) throw new Error("Rental ID required");

      // Ensure handover record exists
      const handover = await ensureHandover.mutateAsync(type);

      // Generate unique file name
      const fileExt = file.name.split(".").pop();
      const fileName = `${rentalId}/${type}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

      // Upload to storage
      const { error: uploadError } = await supabase.storage
        .from("rental-handover-photos")
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from("rental-handover-photos")
        .getPublicUrl(fileName);

      // Save photo record
      const { data, error } = await supabase
        .from("rental_handover_photos")
        .insert({
          handover_id: handover.id,
          file_path: fileName,
          file_url: urlData.publicUrl,
          file_name: file.name,
          caption: caption || null,
          tenant_id: tenant?.id,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["key-handovers", rentalId] });
      toast({
        title: "Photo Uploaded",
        description: "Car condition photo has been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Upload Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete photo
  const deletePhoto = useMutation({
    mutationFn: async (photo: HandoverPhoto) => {
      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from("rental-handover-photos")
        .remove([photo.file_path]);

      if (storageError) console.warn("Storage delete error:", storageError);

      // Delete from database
      let deleteQuery = supabase
        .from("rental_handover_photos")
        .delete()
        .eq("id", photo.id);

      if (tenant?.id) {
        deleteQuery = deleteQuery.eq("tenant_id", tenant.id);
      }

      const { error } = await deleteQuery;

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["key-handovers", rentalId] });
      toast({
        title: "Photo Deleted",
        description: "Photo has been removed.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Delete Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Mark key as handed (updates rental status to Active only if approved)
  const markKeyHanded = useMutation({
    // `at` is when the keys really changed hands, for a handover recorded
    // after the fact (RevTek, 22 Dec 2026). Left out, it is now.
    mutationFn: async (input: HandoverType | { type: HandoverType; at?: string }) => {
      const type: HandoverType = typeof input === "string" ? input : input.type;
      const handedAt = (typeof input === "string" ? undefined : input.at) ?? new Date().toISOString();
      // Whether release-deposit-hold actually released something. It answers
      // 200 { skipped: true } when there is no authorisation — every charged-
      // deposit rental — and the closing toast must not claim otherwise.
      let depositHoldWasReleased = false;
      if (!rentalId) throw new Error("Rental ID required");

      // Ensure handover record exists first
      let handover = getHandover(type);
      if (!handover) {
        // Create the handover record if it doesn't exist
        const { data: existing } = await supabase
          .from("rental_key_handovers")
          .select("id")
          .eq("rental_id", rentalId)
          .eq("handover_type", type)
          .maybeSingle();

        if (existing) {
          handover = existing as any;
        } else {
          const { data: newHandover, error: createError } = await supabase
            .from("rental_key_handovers")
            .upsert({
              rental_id: rentalId,
              handover_type: type,
              tenant_id: tenant?.id,
            }, { onConflict: 'rental_id,handover_type' })
            .select()
            .single();

          if (createError) throw createError;
          handover = newHandover as any;
        }
      }

      // Update handover record with handed_at timestamp
      if (handover) {
        const { data: saved, error: saveError } = await supabase
          .from("rental_key_handovers")
          // QA R13.1: say WHO handed the keys over. handed_by (FK app_users.id) was
          // never written, so the rental's Activity showed every handover nameless.
          .update({ handed_at: handedAt, ...(await currentAppUserId().then((id) => (id ? { handed_by: id } : {}))) })
          .eq("id", handover.id)
          .select("id");
        // Not saved: stop here, before the rental's status, the deposit and the emails
        // (feat-046, 03.4). A refused write comes back as no rows, not as an error.
        if (saveError || !saved?.length) {
          console.error("Handover time not saved:", saveError);
          throw new Error("We could not save the handover, so nothing was changed. Please try again.");
        }
      }

      // If giving key, check if rental is approved before setting to Active
      if (type === "giving") {
        // First, get the rental with customer and vehicle info for notifications
        let rentalQuery = supabase
          .from("rentals")
          .select(`
            id,
            rental_number,
            approval_status,
            payment_status,
            start_date,
            end_date,
            customer:customers(
              id,
              name,
              email,
              phone
            ),
            vehicle:vehicles(
              id,
              make,
              model,
              reg,
              color
            )
          `)
          .eq("id", rentalId);

        // Add tenant filter if available
        if (tenant?.id) {
          rentalQuery = rentalQuery.eq("tenant_id", tenant.id);
        }

        const { data: rental, error: rentalError } = await rentalQuery.single();

        if (rentalError) {
          console.error('Error fetching rental for key handover:', rentalError.message || rentalError);
        }
        console.log('Key handover - rental data:', {
          approval_status: rental?.approval_status,
          payment_status: rental?.payment_status,
          hasCustomer: !!rental?.customer,
          hasVehicle: !!rental?.vehicle
        });

        // Only set to Active if rental is approved AND payment is fulfilled
        if (rental?.approval_status === 'approved' && rental?.payment_status === 'fulfilled') {
          const { error } = await supabase
            .from("rentals")
            .update({ status: "Active" })
            .eq("id", rentalId);

          if (error) throw error;

          // Send rental started notification to customer
          try {
            const customer = rental.customer as { name: string; email: string; phone: string } | null;
            const vehicle = rental.vehicle as { make: string; model: string; reg: string; color: string } | null;

            console.log('Rental started - preparing notification:', {
              customerEmail: customer?.email,
              vehicleMake: vehicle?.make,
              tenantId: tenant?.id
            });

            if (customer?.email && vehicle) {
              // QA R13: the function prints the plate, colour and both dates; without
              // them the notice read "Toyota Camry (undefined), due back undefined".
              const day = (d?: string | null) =>
                d ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";
              const notifyPayload = {
                rentalId: rentalId,
                customerName: customer.name,
                customerEmail: customer.email,
                customerPhone: customer.phone,
                vehicleName: `${vehicle.make} ${vehicle.model}`,
                vehicleReg: vehicle.reg,
                vehicleColor: vehicle.color,
                startDate: day(rental.start_date),
                endDate: day(rental.end_date),
                bookingRef: (rental as any).rental_number || rentalId,
                tenantId: tenant?.id,
              };
              console.log('Invoking notify-rental-started with payload:', notifyPayload);

              const { data: notifyResult, error: notifyError } = await supabase.functions.invoke('notify-rental-started', {
                body: notifyPayload,
              });

              if (notifyError) {
                console.error('Rental started notification error:', notifyError);
              } else {
                console.log('Rental started notification result:', notifyResult);
              }
            } else {
              console.warn('Missing customer email or vehicle data for notification');
            }
          } catch (notifyError) {
            console.error('Failed to send rental started notification:', notifyError);
            // Don't throw - notification failure shouldn't block the handover
          }

          // Place deposit hold on customer's saved card
          let depositHoldResult: any = null;
          try {
            const { data: holdData, error: holdError } = await supabase.functions.invoke('place-deposit-hold', {
              body: { rentalId, tenantId: tenant?.id },
            });
            if (holdError) {
              console.warn('[KEY-HANDOVER] Deposit hold failed:', holdError);
            } else {
              depositHoldResult = holdData;
              console.log('[KEY-HANDOVER] Deposit hold result:', holdData);
            }
          } catch (holdErr) {
            console.warn('[KEY-HANDOVER] Deposit hold error (non-blocking):', holdErr);
          }

          return {
            type,
            becameActive: true,
            depositRefunded: false,
            depositAmount: depositHoldResult?.amount || 0,
            depositHoldPlaced: depositHoldResult?.success && !depositHoldResult?.skipped && !depositHoldResult?.alreadyHeld,
          };
        }

        return { type, becameActive: false, depositRefunded: false, depositAmount: 0 };
      }

      // If receiving key, update rental status to Closed, vehicle to Available
      if (type === "receiving") {
        // Get the rental details including vehicle_id and tenant_id
        const { data: rental } = await supabase
          .from("rentals")
          .select("vehicle_id, tenant_id, customer_id, rental_number, start_date, end_date, customer:customers(name, email, phone), vehicle:vehicles(make, model, reg)")
          .eq("id", rentalId)
          .maybeSingle();

        // Update rental status to Closed
        const { error } = await supabase
          .from("rentals")
          .update({ status: "Closed" })
          .eq("id", rentalId);

        if (error) throw error;

        // The car's own status is the database's job (update_vehicle_status_on_rental_change):
        // it frees the car only when no other Active rental still has it. Writing
        // "Available" here overwrote that and offered a car another customer had.

        // Release deposit hold (if one exists)
        try {
          const { data: releaseData, error: releaseError } = await supabase.functions.invoke('release-deposit-hold', {
            body: { rentalId, tenantId: rental?.tenant_id || tenant?.id },
          });
          // release-deposit-hold answers 200 { skipped: true } when there is no
          // authorisation to release — which is EVERY charged-deposit rental,
          // since place-deposit-hold refuses those tenants so no intent is ever
          // created. Without this the closing toast claimed a release that never
          // happened, on the guaranteed path rather than an edge case.
          if (!releaseError && (releaseData as any)?.skipped !== true) {
            depositHoldWasReleased = true;
          }
          if (releaseError) {
            console.warn('[KEY-HANDOVER] Deposit hold release failed:', releaseError);
            // Stay non-blocking — keys are already back and the rental is closed —
            // but do NOT fail silently. release-deposit-hold now returns 409 when
            // it cannot prove the authorization is free (unanchored hold during
            // the UK<->UAE window). Without a visible signal the operator walks
            // away believing the renter's deposit was released when it may still
            // be ring-fenced on the card.
            toast({
              title: "Deposit hold not released",
              description:
                "Keys were recorded, but the deposit hold could not be confirmed as released. Check the rental's hold status before closing out.",
              variant: "destructive",
            });
          } else {
            console.log('[KEY-HANDOVER] Deposit hold release result:', releaseData);
          }
        } catch (releaseErr) {
          console.warn('[KEY-HANDOVER] Deposit hold release error (non-blocking):', releaseErr);
        }

        // Send rental completed notification
        try {
          await supabase.functions.invoke('notify-rental-completed', {
            // QA R13: the function prints the customer and the car; sent without them
            // the notice read "Rental 90CAE6D2 for undefined (undefined) has been completed".
            body: (() => {
              const r = rental as any;
              const day = (d?: string | null) =>
                d ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";
              return {
                rentalId: rentalId,
                tenantId: rental?.tenant_id || tenant?.id,
                bookingRef: r?.rental_number || rentalId.substring(0, 8).toUpperCase(),
                customerName: r?.customer?.name,
                customerEmail: r?.customer?.email,
                customerPhone: r?.customer?.phone,
                vehicleName: r?.vehicle ? `${r.vehicle.make ?? ""} ${r.vehicle.model ?? ""}`.trim() : undefined,
                vehicleReg: r?.vehicle?.reg,
                startDate: day(r?.start_date),
                endDate: day(r?.end_date),
              };
            })()
          });
        } catch (notifyErr) {
          console.warn('[KEY-HANDOVER] Failed to send rental completed notification:', notifyErr);
        }

        return { type, becameActive: false, depositRefunded: false, depositAmount: 0, depositHoldWasReleased };
      }

      return { type, becameActive: false, depositRefunded: false, depositAmount: 0, depositHoldWasReleased };
    },
    onSuccess: ({ type, becameActive, depositRefunded, depositAmount, depositHoldPlaced, depositHoldWasReleased }: any) => {
      queryClient.invalidateQueries({ queryKey: ["key-handovers", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["key-handover-status", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["key-return-status", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["rental", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["rentals-list"] });
      queryClient.invalidateQueries({ queryKey: ["enhanced-rentals"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles-list"] });
      // Also invalidate payment/invoice data for refund updates
      queryClient.invalidateQueries({ queryKey: ["rental-totals"] });
      queryClient.invalidateQueries({ queryKey: ["rental-invoice"] });
      queryClient.invalidateQueries({ queryKey: ["rental-payments"] });
      queryClient.invalidateQueries({ queryKey: ["payments-data"] });
      queryClient.invalidateQueries({ queryKey: ["rental-charges"] });
      queryClient.invalidateQueries({ queryKey: ["key-handovers-mileage", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["excess-mileage-charge", rentalId] });

      if (type === "giving") {
        const depositMsg = depositHoldPlaced ? ` Deposit hold of $${depositAmount} placed on card.` : '';
        toast({
          title: "Key Handed Over",
          description: becameActive
            ? `Rental is now active.${depositMsg}`
            : "Key handover recorded. Rental will become active once approved.",
        });
      } else {
        toast({
          title: "Key Received",
          description: depositHoldWasReleased
            ? "Rental is now closed. Deposit hold released."
            // Nothing was released, so do not claim it was. A charged-deposit
            // rental never has an authorisation to release; the deposit is real
            // money the operator still holds and must refund from the rental page.
            : "Rental is now closed.",
        });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Undo key handed (toggle off)
  const unmarkKeyHanded = useMutation({
    mutationFn: async (type: HandoverType) => {
      if (!rentalId) throw new Error("Rental ID required");

      // Find the handover record
      let handover = getHandover(type);
      if (!handover) {
        // Try to fetch from database
        const { data: existing } = await supabase
          .from("rental_key_handovers")
          .select("id")
          .eq("rental_id", rentalId)
          .eq("handover_type", type)
          .maybeSingle();

        if (existing) {
          handover = existing as any;
        }
      }

      // Update handover record to clear handed_at timestamp
      if (handover) {
        const { data: undone, error: undoError } = await supabase
          .from("rental_key_handovers")
          .update({ handed_at: null })
          .eq("id", handover.id)
          .select("id");
        // Same rule as recording one (feat-046, 03.4).
        if (undoError || !undone?.length) {
          console.error("Handover not undone:", undoError);
          throw new Error("We could not undo the handover, so nothing was changed. Please try again.");
        }
      }

      // If undoing giving key, revert rental status from Active to Pending
      if (type === "giving") {
        // Check current status - only revert if it was Active
        const { data: rental } = await supabase
          .from("rentals")
          .select("status")
          .eq("id", rentalId)
          .single();

        if (rental?.status === 'Active') {
          const { error } = await supabase
            .from("rentals")
            .update({ status: "Pending" })
            .eq("id", rentalId);

          if (error) throw error;
        }
      }

      return { type };
    },
    onSuccess: ({ type }) => {
      queryClient.invalidateQueries({ queryKey: ["key-handovers", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["key-handover-status", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["key-return-status", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["rental", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["rentals-list"] });
      queryClient.invalidateQueries({ queryKey: ["enhanced-rentals"] });

      toast({
        title: type === "giving" ? "Key Handover Undone" : "Key Receipt Undone",
        description: type === "giving"
          ? "Vehicle collection has been unmarked."
          : "Vehicle return has been unmarked.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update notes
  const updateNotes = useMutation({
    mutationFn: async ({ type, notes }: { type: HandoverType; notes: string }) => {
      if (!rentalId) throw new Error("Rental ID required");

      const handover = await ensureHandover.mutateAsync(type);

      const { error } = await supabase
        .from("rental_key_handovers")
        .update({ notes })
        .eq("id", handover.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["key-handovers", rentalId] });
    },
  });

  // Update mileage
  const updateMileage = useMutation({
    mutationFn: async ({ type, mileage }: { type: HandoverType; mileage: number | null }) => {
      if (!rentalId) throw new Error("Rental ID required");

      const handover = await ensureHandover.mutateAsync(type);

      const { error } = await supabase
        .from("rental_key_handovers")
        .update({ mileage })
        .eq("id", handover.id);

      if (error) throw error;

      // Update the vehicle's current_mileage on both giving and receiving handovers.
      //
      // GUARD: explicit `>= 0`, not a truthiness test and not a bare null check.
      //   - `if (mileage)` drops a literal 0, which is a legitimate reading on a
      //     brand-new vehicle, and silently skipped the excess-mileage call below.
      //   - a negative is worse than useless: `rental_key_handovers` carries
      //     CHECK (mileage IS NULL OR mileage >= 0) and vehicle_odometer_readings
      //     CHECK (reading >= 0), so -1 does not get ignored — it raises 23514 and
      //     aborts the entire key handover with a raw Postgres string.
      //
      // NO CLIENT WRITE to vehicles.current_mileage. That row is maintained by the
      // DB trigger on rental_key_handovers (handover_to_odometer_reading ->
      // vehicle_odometer_apply), which applies GREATEST() so a reading can never
      // move the odometer backwards. The unconditional overwrite that used to live
      // here is exactly what let readings regress.
      if (mileage !== null && mileage !== undefined && mileage >= 0) {
        // Auto-calculate excess mileage charge on return
        if (type === "receiving") {
          try {
            const { error: calcError } = await supabase.functions.invoke('calculate-excess-mileage', {
              body: { rentalId, tenantId: tenant?.id },
            });
            if (calcError) {
              console.error('[MILEAGE] Excess mileage calculation error:', calcError);
            }
          } catch (calcErr) {
            console.error('[MILEAGE] Error calling calculate-excess-mileage:', calcErr);
          }
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["key-handovers", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["key-handovers-mileage", rentalId] });
      queryClient.invalidateQueries({ queryKey: ["vehicles-list"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-mileage"] });
      queryClient.invalidateQueries({ queryKey: ["rental-charges"] });
      queryClient.invalidateQueries({ queryKey: ["rental-totals"] });
      queryClient.invalidateQueries({ queryKey: ["rental-invoice"] });
      queryClient.invalidateQueries({ queryKey: ["excess-mileage-charge", rentalId] });
      // A return reading can add or remove a charge: Paid / owed must follow at once.
      queryClient.invalidateQueries({ queryKey: ["rental-payments-ledger-v2", rentalId], refetchType: "all" });
      toast({
        title: "Mileage Updated",
        description: "Odometer reading has been recorded.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Update Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Fetch mileage summary after return — used to show the excess mileage popup
  const fetchMileageSummary = async (): Promise<MileageSummary | null> => {
    if (!rentalId) return null;

    // Fetch both handovers
    const { data: ho } = await supabase
      .from("rental_key_handovers")
      .select("handover_type, mileage")
      .eq("rental_id", rentalId);

    const pickupMileage = ho?.find((h) => h.handover_type === "giving")?.mileage;
    const returnMileage = ho?.find((h) => h.handover_type === "receiving")?.mileage;

    // Explicit null check, not truthiness: a pickup reading of 0 is legitimate on a
    // brand-new vehicle, and `!pickupMileage` would discard the whole summary — so
    // the excess-mileage popup never appears and the charge is silently never raised.
    if (pickupMileage == null || returnMileage == null) return null;

    // Fetch rental dates + mileage overrides
    const { data: rental } = await supabase
      .from("rentals")
      .select("vehicle_id, start_date, end_date, daily_mileage_override, weekly_mileage_override, monthly_mileage_override, excess_mileage_rate_override")
      .eq("id", rentalId)
      .single();

    if (!rental?.vehicle_id) return null;

    // Fetch vehicle mileage config + Tesla Fleet status
    const { data: vehicle } = await supabase
      .from("vehicles")
      .select("daily_mileage, weekly_mileage, monthly_mileage, excess_mileage_rate, tesla_fleet_enabled, tesla_fleet_vehicle_id")
      .eq("id", rental.vehicle_id)
      .single();

    if (!vehicle) return null;

    const effectiveVehicle = {
      daily_mileage: rental.daily_mileage_override ?? vehicle.daily_mileage,
      weekly_mileage: rental.weekly_mileage_override ?? vehicle.weekly_mileage,
      monthly_mileage: rental.monthly_mileage_override ?? vehicle.monthly_mileage,
    };
    const effectiveExcessRate = rental.excess_mileage_rate_override ?? vehicle.excess_mileage_rate;

    let rentalDays = 1;
    if (rental.start_date && rental.end_date) {
      rentalDays = Math.max(1, Math.ceil(
        (parseLocalDate(rental.end_date).getTime() - parseLocalDate(rental.start_date).getTime()) / (1000 * 60 * 60 * 24)
      ));
    }

    const monthlyTierDays = tenant?.monthly_tier_days ?? 30;
    const unlimited = isUnlimitedMileage(effectiveVehicle);
    const allowedMileage = calculateTotalMileageAllowance(effectiveVehicle, rentalDays, monthlyTierDays);
    const tier = getMileageTier(rentalDays, monthlyTierDays);
    const milesDriven = returnMileage - pickupMileage;
    const excessMiles = allowedMileage !== null ? Math.max(0, milesDriven - allowedMileage) : 0;
    const chargeAmount = excessMiles > 0 && effectiveExcessRate
      ? Math.round(excessMiles * effectiveExcessRate * 100) / 100
      : null;

    // Tesla Supercharger: sync + fetch if vehicle is Tesla Fleet enabled
    let supercharger: SuperchargerSummary | null = null;
    if (vehicle.tesla_fleet_enabled) {
      try {
        // Trigger fresh sync from Tesla API
        await supabase.functions.invoke('sync-tesla-charges', {
          body: { rentalId, vehicleId: rental.vehicle_id },
        });

        // Fetch charges for this rental
        const { data: charges } = await supabase
          .from('tesla_supercharger_charges')
          .select('amount, status')
          .eq('rental_id', rentalId);

        const allCharges = charges || [];
        supercharger = {
          chargeCount: allCharges.length,
          pendingCount: allCharges.filter(c => c.status === 'pending').length,
          totalAmount: allCharges.reduce((sum, c) => sum + Number(c.amount), 0),
          isSyncing: false,
        };
      } catch (err) {
        console.warn('[KEY-HANDOVER] Tesla sync failed (non-blocking):', err);
        // Still show what we have in DB even if sync failed
        const { data: charges } = await supabase
          .from('tesla_supercharger_charges')
          .select('amount, status')
          .eq('rental_id', rentalId);

        const allCharges = charges || [];
        supercharger = {
          chargeCount: allCharges.length,
          pendingCount: allCharges.filter(c => c.status === 'pending').length,
          totalAmount: allCharges.reduce((sum, c) => sum + Number(c.amount), 0),
          isSyncing: false,
        };
      }
    }

    return {
      pickupMileage,
      returnMileage,
      milesDriven,
      allowedMileage,
      excessMiles,
      excessRate: effectiveExcessRate,
      chargeAmount,
      tier,
      isUnlimited: unlimited,
      supercharger,
    };
  };

  return {
    handovers,
    isLoading,
    getHandover,
    givingHandover: getHandover("giving"),
    receivingHandover: getHandover("receiving"),
    fetchMileageSummary,
    uploadPhoto,
    deletePhoto,
    markKeyHanded,
    unmarkKeyHanded,
    updateNotes,
    updateMileage,
    isUploading: uploadPhoto.isPending,
    isDeleting: deletePhoto.isPending,
    isMarkingHanded: markKeyHanded.isPending,
    isUnmarkingHanded: unmarkKeyHanded.isPending,
    isUpdatingMileage: updateMileage.isPending,
  };
}
