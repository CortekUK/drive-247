/** The car's stored values and the words staff read for them. Each list is a check on the `vehicles` table. */

type Option = { value: string; label: string };

/** Stored as Petrol, shown as Gas, the same as the Add Vehicle form. */
export const FUEL_TYPES: Option[] = [
  { value: "Petrol", label: "Gas" },
  { value: "Diesel", label: "Diesel" },
  { value: "Hybrid", label: "Hybrid" },
  { value: "Electric", label: "Electric" },
];

export const CATEGORIES: Option[] = [
  { value: "economy", label: "Economy" },
  { value: "sedan", label: "Sedan" },
  { value: "suv", label: "SUV" },
  { value: "luxury", label: "Luxury" },
  { value: "van", label: "Van" },
  { value: "electric", label: "Electric" },
];

export const SPARE_KEY_HOLDERS: Option[] = [
  { value: "Company", label: "The company" },
  { value: "Customer", label: "The customer" },
];

export const wordFor = (options: Option[], value: string | null | undefined) =>
  options.find((o) => o.value === value)?.label ?? value ?? "";
