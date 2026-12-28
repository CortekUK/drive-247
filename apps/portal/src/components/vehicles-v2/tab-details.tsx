"use client";

/** The Details tab: photos, price, the car and pickup as plain text, then what is used less, folded away. */

import { useRef, useState, type ReactNode } from "react";
import { Loader2, Plus, Star, X } from "lucide-react";
import { Fold, InfoCard, InfoRow } from "@/components/customers-v2/customer-detail/customer-parts";
import { Button } from "@/components/ui-v2/button";
import type { PickupLocation } from "@/hooks/use-pickup-locations";
import { cn } from "@/lib/utils";
import { EmptyHint, IconButton, useFmt } from "./kit";
import type { VehiclePhoto, VehicleRecord } from "./use-vehicle-record";
import { canRemovePhoto, LAST_PHOTO_TEXT } from "./vehicle-rules";
import type { EditKind, VehicleFold } from "./vehicle-view";
import { CATEGORIES, FUEL_TYPES, wordFor } from "./words";

export function TabDetails({
  vehicle,
  canEdit,
  canEditPrices,
  onEdit,
  fold,
  photos,
  deposit,
  hidePlate,
  locations,
  lockboxEnabled,
  extras,
  service,
  google,
}: {
  vehicle: VehicleRecord;
  canEdit: boolean;
  canEditPrices: boolean;
  onEdit: (kind: EditKind) => void;
  fold: VehicleFold | null;
  photos: PhotosProps;
  deposit: number;
  /** The company keeps plates out of titles, so the plate is a row here instead. */
  hidePlate: boolean;
  locations: PickupLocation[];
  lockboxEnabled: boolean;
  extras: ReactNode;
  service: ReactNode;
  google: ReactNode;
}) {
  const fmt = useFmt();
  const place = locations.find((l) => l.id === vehicle.pickup_location_id);
  const lockboxOn = vehicle.lockbox_code != null || vehicle.lockbox_instructions != null;
  const price = (on: boolean, amount: number | null) =>
    !on ? <span className="text-muted-foreground">Not offered</span> : Number(amount) > 0 ? fmt.money(amount) : null;

  return (
    <div className="space-y-4">
      {/* Two columns that each stack on their own, so a short card leaves no hole
          under it. On a phone the wrappers go and the four cards run in order. */}
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className="contents md:grid md:gap-4">
          <div className="min-w-0 max-md:order-1">
            <Photos {...photos} canEdit={canEdit} />
          </div>
          <div className="min-w-0 max-md:order-4">
            <InfoCard title="Pickup" tour="vehicle-pickup" onEdit={canEdit ? () => onEdit("pickup") : undefined}>
              <dl>
                <InfoRow label="Place">{place?.name ?? "Your usual pickup places"}</InfoRow>
                {vehicle.garaging_state && <InfoRow label="Garaged in">{vehicle.garaging_state}</InfoRow>}
                {(lockboxEnabled || lockboxOn) && (
                  <InfoRow label="Lockbox">
                    {!lockboxOn ? (
                      <span className="text-muted-foreground">Not used</span>
                    ) : (
                      <>
                        {vehicle.lockbox_code ? `Code ${vehicle.lockbox_code}` : <span className="text-warning">No code yet</span>}
                        {vehicle.lockbox_instructions && (
                          <span className="block text-muted-foreground">{vehicle.lockbox_instructions}</span>
                        )}
                      </>
                    )}
                  </InfoRow>
                )}
              </dl>
            </InfoCard>
          </div>
        </div>

        <div className="contents md:grid md:gap-4">
          <div className="min-w-0 max-md:order-2">
            <InfoCard title="Price" tour="vehicle-price" onEdit={canEditPrices ? () => onEdit("price") : undefined}>
              <dl>
                <InfoRow label="Day">{price(vehicle.available_daily, vehicle.daily_rent)}</InfoRow>
                <InfoRow label="Week">{price(vehicle.available_weekly, vehicle.weekly_rent)}</InfoRow>
                <InfoRow label="Month">{price(vehicle.available_monthly, vehicle.monthly_rent)}</InfoRow>
                <InfoRow label="Deposit">{deposit > 0 ? fmt.money(deposit) : <span className="text-muted-foreground">None</span>}</InfoRow>
                <InfoRow label="Included">
                  <Included vehicle={vehicle} />
                </InfoRow>
              </dl>
              {canEdit && !canEditPrices && (
                <p className="mt-1 text-xs text-muted-foreground">Only an admin can change prices.</p>
              )}
            </InfoCard>
          </div>
          <div className="min-w-0 max-md:order-3">
            <InfoCard title="The car" tour="vehicle-car" onEdit={canEdit ? () => onEdit("car") : undefined}>
              <dl>
                {hidePlate && <InfoRow label="Plate">{vehicle.reg}</InfoRow>}
                <InfoRow label="Color">{vehicle.colour}</InfoRow>
                <InfoRow label="Fuel">{wordFor(FUEL_TYPES, vehicle.fuel_type)}</InfoRow>
                <InfoRow label="Class">{wordFor(CATEGORIES, vehicle.category)}</InfoRow>
                <InfoRow label="VIN">{vehicle.vin}</InfoRow>
                <InfoRow label="Description">
                  {vehicle.description && <span className="line-clamp-3 whitespace-pre-line">{vehicle.description}</span>}
                </InfoRow>
              </dl>
            </InfoCard>
          </div>
        </div>
      </div>

      <Fold title="Extras, weekend and holiday prices" tour="vehicle-extras" openWhen={fold === "extras"}>
        {extras}
      </Fold>
      <Fold title="Service, papers and keys" tour="vehicle-service" openWhen={fold === "service"}>
        {service}
      </Fold>
      <Fold title="Google text" tour="vehicle-google" openWhen={fold === "google"}>
        {google}
      </Fold>
    </div>
  );
}

/** The day's miles and the price past them, the way the booking site says it. */
function Included({ vehicle }: { vehicle: VehicleRecord }) {
  const fmt = useFmt();
  const daily = Number(vehicle.daily_mileage) || 0;
  const over = Number(vehicle.excess_mileage_rate) || 0;
  return (
    <>
      {daily ? `${fmt.dist(daily)} a day` : "No limit set"}
      {daily > 0 && over > 0 && `, then ${fmt.moneyExact(over)} a ${fmt.distUnit === "mi" ? "mile" : "km"}`}
      {vehicle.unlimited_mileage_available && (
        <span className="block text-muted-foreground">Unlimited can be bought</span>
      )}
    </>
  );
}

export type PhotosProps = {
  photos: VehiclePhoto[];
  onUpload: (files: File[]) => void;
  onRemove: (id: string) => void;
  onMakeCover: (id: string) => void;
  isUploading: boolean;
};

/** The cover and this many more show; the rest wait behind a button. */
const SHOWN = 3;

function Photos({ photos, onUpload, onRemove, onMakeCover, isUploading, canEdit }: PhotosProps & { canEdit: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [all, setAll] = useState(false);
  const shown = all ? photos : photos.slice(0, SHOWN);

  return (
    <InfoCard
      title="Photos"
      tour="vehicle-photos"
      right={
        canEdit && (
          <Button variant="outline" size="sm" className="v2-phone-hit" disabled={isUploading} onClick={() => fileRef.current?.click()}>
            {isUploading ? <Loader2 className="animate-spin" /> : <Plus />}
            {isUploading ? "Adding" : "Add"}
          </Button>
        )
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onUpload(files);
          // Clear it, or picking the same file twice in a row does nothing.
          e.target.value = "";
        }}
      />
      {photos.length === 0 ? (
        <EmptyHint>No photos yet.</EmptyHint>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {shown.map((p, i) => {
            const cover = i === 0;
            return (
              <div key={p.id} className={cn("relative min-w-0", cover && "col-span-2")}>
                {/* A plain <img>: next/image throws on a host it was not told about. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.photo_url} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-3xl bg-muted object-cover" />
                {cover && (
                  <span className="absolute top-3 left-3 rounded-full bg-card/90 px-2.5 py-1 text-xs font-medium">Cover</span>
                )}
                {canEdit && canRemovePhoto(photos.length) && (
                  <span className="absolute top-2 right-2 rounded-full bg-card/90">
                    <IconButton title="Remove photo" onClick={() => onRemove(p.id)}>
                      <X className="size-3.5" />
                    </IconButton>
                  </span>
                )}
                {canEdit && !cover && (
                  <Button variant="ghost" size="xs" className="mt-1 text-muted-foreground" onClick={() => onMakeCover(p.id)}>
                    <Star />
                    Make cover
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {canEdit && photos.length === 1 && <p className="mt-3 text-xs text-muted-foreground">{LAST_PHOTO_TEXT}</p>}
      {photos.length > SHOWN && (
        <Button variant="ghost" size="sm" className="mt-3 w-full" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${photos.length} photos`}
        </Button>
      )}
    </InfoCard>
  );
}
