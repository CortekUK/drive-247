import { z } from "zod";
import { startOfDay } from "date-fns";

// Helper to get today at midnight for date comparisons
const getToday = () => startOfDay(new Date());

/**
 * A bought car needs its price, a financed one its contract total.
 *
 * Only the older one-page form asks for these. The three-step form leaves them
 * to the car's own page.
 */
function acquisitionCostIssue(data: {
  acquisition_type?: "Purchase" | "Finance";
  purchase_price?: number | null;
  contract_total?: number | null;
}): { field: "purchase_price" | "contract_total"; message: string } | null {
  if (data.acquisition_type === "Purchase" && (data.purchase_price === undefined || data.purchase_price === null || !(data.purchase_price > 0))) {
    return { field: "purchase_price", message: "Purchase price is required for purchased vehicles" };
  }
  if (data.acquisition_type === "Finance" && (data.contract_total === undefined || data.contract_total === null || !(data.contract_total > 0))) {
    return { field: "contract_total", message: "Contract total is required for financed vehicles" };
  }
  return null;
}

// Money is whole cents: a figure like 1000.555 is refused, not quietly rounded.
const cents = (v: number) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6;
const CENTS_MSG = "Use at most 2 decimal places";

const addVehicleFields = z.object({
  // Trimmed first: a plate or name of only spaces is empty, not filled in.
  reg: z.string().trim().min(1, "License plate is required"),
  // A modern VIN is exactly 17 letters and digits, never I, O or Q. Blank is allowed.
  vin: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[A-HJ-NPR-Z0-9]{17}$/i.test(v), "A VIN is 17 letters and digits (no I, O or Q)"),
  make: z.string().trim().min(1, "Make is required"),
  model: z.string().trim().min(1, "Model is required"),
  year: z.number({ required_error: "Year is required", invalid_type_error: "Year must be a number" }).min(1900, "Year must be after 1900").max(new Date().getFullYear() + 1, "Year cannot be in the future"),
  colour: z.string().trim().min(1, "Color is required"),
  fuel_type: z.enum(['Petrol', 'Diesel', 'Hybrid', 'Electric']),
  purchase_price: z.union([z.number().min(0, "Price can't be negative").max(10_000_000, "Price is over $10,000,000. Check the figure.").refine(cents, CENTS_MSG), z.undefined(), z.null()]).optional(),
  contract_total: z.union([z.number().min(0, "Contract total must be positive").refine(cents, CENTS_MSG), z.undefined(), z.null()]).optional(),
  daily_rent: z.number({ required_error: "Daily rent is required", invalid_type_error: "Daily rent must be a number" }).min(0, "Daily rent can't be negative").max(100_000, "Daily rent is over $100,000. Check the figure.").refine(cents, CENTS_MSG),
  weekly_rent: z.number({ required_error: "Weekly rent is required", invalid_type_error: "Weekly rent must be a number" }).min(0, "Weekly rent can't be negative").max(100_000, "Weekly rent is over $100,000. Check the figure.").refine(cents, CENTS_MSG),
  monthly_rent: z.number({ required_error: "Monthly rent is required", invalid_type_error: "Monthly rent must be a number" }).min(0, "Monthly rent can't be negative").max(1_000_000, "Monthly rent is over $1,000,000. Check the figure.").refine(cents, CENTS_MSG),
  security_deposit: z.union([z.number().min(0, "Pre-authorization amount must be positive").refine(cents, CENTS_MSG), z.undefined(), z.null()]).optional(),
  daily_mileage: z.union([z.number().int().min(1, "Mileage must be at least 1"), z.undefined(), z.null()]).optional(),
  weekly_mileage: z.union([z.number().int().min(1, "Mileage must be at least 1"), z.undefined(), z.null()]).optional(),
  monthly_mileage: z.union([z.number().int().min(1, "Mileage must be at least 1"), z.undefined(), z.null()]).optional(),
  excess_mileage_rate: z.union([z.number().min(0.01, "Rate must be at least 0.01").refine(cents, CENTS_MSG), z.undefined(), z.null()]).optional(),
  // Acquisition date: cannot be in the future (you can't acquire a vehicle you don't have yet)
  acquisition_date: z.date().refine(
    (date) => startOfDay(date) <= getToday(),
    "Acquisition date cannot be in the future"
  ),
  acquisition_type: z.enum(['Purchase', 'Finance']),
  // Inspection and registration dates may be in the past, as on the car page:
  // an expired one is a real state (the car is kept off the booking site until
  // it is renewed). The add form used to refuse what the edit page accepts.
  mot_due_date: z.date().optional(),
  tax_due_date: z.date().optional(),
  warranty_start_date: z.date().optional(),
  warranty_end_date: z.date().optional(),
  has_logbook: z.boolean().default(false),
  has_service_plan: z.boolean().default(false),
  has_spare_key: z.boolean().default(false),
  spare_key_holder: z.enum(["Company", "Customer"]).optional(),
  spare_key_notes: z.string().optional(),
  has_tracker: z.boolean().default(false),
  has_remote_immobiliser: z.boolean().default(false),
  security_notes: z.string().optional(),
  available_daily: z.boolean().default(true),
  available_weekly: z.boolean().default(true),
  available_monthly: z.boolean().default(true),
  // Optional pickup location assignment ("" / undefined = available from any location)
  pickup_location_id: z.string().optional(),
  description: z.string().optional(),
  photo_file: z.instanceof(File).optional(),
});

type Rates = {
  available_daily?: boolean;
  available_weekly?: boolean;
  available_monthly?: boolean;
  daily_rent: number;
  weekly_rent: number;
  monthly_rent: number;
};

/** What a car's hire lengths and prices must obey, whichever form they came from. */
function checkRates(data: Rates, ctx: z.RefinementCtx) {
  // A car with no hire length switched on can never be booked.
  if (!data.available_daily && !data.available_weekly && !data.available_monthly) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Switch on at least one of day, week or month, or the car can't be booked",
      path: ["available_daily"],
    });
  }
  // Every hire length that is on needs a real price, or the site sells it for $0.
  const rates: Array<[boolean | undefined, number | undefined, "daily_rent" | "weekly_rent" | "monthly_rent", string]> = [
    [data.available_daily, data.daily_rent, "daily_rent", "Daily"],
    [data.available_weekly, data.weekly_rent, "weekly_rent", "Weekly"],
    [data.available_monthly, data.monthly_rent, "monthly_rent", "Monthly"],
  ];
  for (const [on, rate, path, label] of rates) {
    if (on && !(Number(rate) > 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label} hire is on, so it needs a price above $0`, path: [path] });
    }
  }
  // A longer hire cheaper than a shorter one is a typo customers would be charged.
  // Compared only when both are offered: a switched-off length is never charged.
  const dayOn = data.available_daily !== false;
  const weekOn = data.available_weekly !== false;
  const monthOn = data.available_monthly !== false;
  if (dayOn && weekOn && data.daily_rent > 0 && data.weekly_rent > 0 && data.weekly_rent < data.daily_rent) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A week can't cost less than one day", path: ["weekly_rent"] });
  }
  if (weekOn && monthOn && data.weekly_rent > 0 && data.monthly_rent > 0 && data.monthly_rent < data.weekly_rent) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A month can't cost less than one week", path: ["monthly_rent"] });
  }
}

/**
 * The three-step form (feat-022 spec 07): only what a car needs to be rented.
 * Everything else is added on the car's own page.
 */
export const addVehicleShortSchema = addVehicleFields
  .pick({
    reg: true,
    make: true,
    model: true,
    year: true,
    colour: true,
    fuel_type: true,
    daily_rent: true,
    weekly_rent: true,
    monthly_rent: true,
    security_deposit: true,
    available_daily: true,
    available_weekly: true,
    available_monthly: true,
  })
  .superRefine(checkRates);

export type AddVehicleShortValues = z.infer<typeof addVehicleShortSchema>;

export const addVehicleDialogSchema = addVehicleFields.superRefine((data, ctx) => {
  checkRates(data, ctx);
  const costIssue = acquisitionCostIssue(data);
  if (costIssue) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: costIssue.message,
      path: [costIssue.field],
    });
  }

  /*
   * A model year is allowed to run AHEAD of the year the car was bought.
   *
   * Manufacturers put the next model year on sale from around the middle of the
   * preceding year, so a 2025 car acquired in 2024 is the ordinary case and not
   * a typo. This used to reject it outright, and an operator could not add a
   * 2025 Civic they had bought in 2024 — a real vehicle, refused by the form.
   *
   * One year of lead is the real-world limit: a 2026 model cannot be bought in
   * 2024. So that is what this allows, and no more — the check still catches
   * the typo it was written for (1025, 2205, a year transposed by a digit).
   *
   * The field rule on `year` above already permits `currentYear + 1`. Before
   * this the two disagreed, and the cross-field rule silently won.
   */
  if (data.year && data.acquisition_date) {
    const acquisitionYear = data.acquisition_date.getFullYear();
    if (data.year > acquisitionYear + 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Vehicle year (${data.year}) is more than one year ahead of the acquisition year (${acquisitionYear})`,
        path: ["year"],
      });
    }
  }

  // Warranty end date requires warranty start date
  if (data.warranty_end_date && !data.warranty_start_date) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Warranty start date is required when end date is set",
      path: ["warranty_start_date"],
    });
  }

  // Warranty end date must be after warranty start date
  if (data.warranty_start_date && data.warranty_end_date) {
    if (data.warranty_end_date <= data.warranty_start_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Warranty end date must be after start date",
        path: ["warranty_end_date"],
      });
    }
  }
}).refine((data) => {
  if (data.has_spare_key) {
    return data.spare_key_holder !== undefined;
  }
  return true;
}, {
  message: "Spare key holder is required when spare key exists",
  path: ["spare_key_holder"],
});

export type AddVehicleDialogFormValues = z.infer<typeof addVehicleDialogSchema>;
