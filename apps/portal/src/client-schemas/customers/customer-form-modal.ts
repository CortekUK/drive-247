import { z } from "zod";
import { cleanName, validBirthDate, validName, validPhone, RULE_MESSAGES } from "@/lib/customer-rules";

export const customerFormModalSchema = z.object({
  // Individual (default) or Company. For a Company, `name` is the contact person
  // and the business details live in the company_* fields below.
  customer_type: z.enum(['Individual', 'Company']).optional(),
  company_name: z.string().optional(),
  company_registration: z.string().optional(),
  name: z.string()
    .min(1, "Name is required")
    .refine((val) => validName(val), RULE_MESSAGES.name)
    .refine((val) => !/\d/.test(val), "Name cannot contain numbers")
    .transform((val) => cleanName(val)),
  email: z.string().email("Invalid email format").optional().or(z.literal("")),
  phone: z.string()
    .optional()
    .refine((val) => !val || /^[0-9\s\-\(\)\+]+$/.test(val), "Phone number can only contain numbers and formatting characters")
    .refine((val) => !val || validPhone(val), RULE_MESSAGES.phone),
  date_of_birth: z.string()
    .optional()
    .refine((val) => !val || validBirthDate(val), RULE_MESSAGES.birthDate),
  license_number: z.string().optional(),
  id_number: z.string().optional(),
  is_gig_driver: z.boolean(),
  status: z.enum(['Active', 'Inactive']),
  notes: z.string().optional(),
  nok_full_name: z.string()
    .optional()
    .refine((val) => !val || !/\d/.test(val), "Name cannot contain numbers"),
  nok_relationship: z.string()
    .optional()
    .refine((val) => !val || /^[a-zA-Z\s]+$/.test(val), "Relationship can only contain letters"),
  nok_phone: z.string()
    .optional()
    .refine((val) => !val || /^[0-9\s\-\(\)\+]+$/.test(val), "Phone number can only contain numbers and formatting characters"),
  nok_email: z.string().email("Invalid email format").optional().or(z.literal("")),
  nok_address: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.customer_type === 'Company' && !data.company_name?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Company name is required",
      path: ["company_name"],
    });
  }
  if (!data.email && !data.phone) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Either email or phone is required",
      path: ["email"],
    });
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Either email or phone is required",
      path: ["phone"],
    });
  }
});

export type CustomerFormModalFormValues = z.infer<typeof customerFormModalSchema>;
