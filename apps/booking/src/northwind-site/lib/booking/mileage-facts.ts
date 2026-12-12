import type { Vehicle } from "@nw/lib/vehicles/types";

/** The miles lines of a car's details. Nothing saved, nothing shown. */
export function mileageFacts(
  vehicle: Pick<Vehicle, "mileageIsUnlimited" | "dailyMileage" | "excessMileageRate">,
  distanceUnit: string | null,
  formatCurrency: (amount: number) => string,
): { label: string; value: string }[] {
  const unit = distanceUnit === "km" ? "km" : "miles";
  const label = unit === "km" ? "Distance included" : "Miles included";
  if (vehicle.mileageIsUnlimited) return [{ label, value: "Unlimited" }];
  const facts: { label: string; value: string }[] = [];
  if (vehicle.dailyMileage && vehicle.dailyMileage > 0) facts.push({ label, value: `${vehicle.dailyMileage.toLocaleString()} ${unit} a day` });
  if (vehicle.excessMileageRate && vehicle.excessMileageRate > 0) {
    facts.push({ label: unit === "km" ? "Extra distance" : "Extra miles", value: `${formatCurrency(vehicle.excessMileageRate)} per ${unit === "km" ? "km" : "mile"}` });
  }
  return facts;
}
