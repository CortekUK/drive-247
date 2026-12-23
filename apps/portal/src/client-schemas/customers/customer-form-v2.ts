// feat-003 (spec 02.5): the v2 add-customer schema. A fork of customer-form-modal.ts, which the v1 modal
// keeps using unchanged. The difference: a phone is optional, and an email is required only when adding
// (`newCustomerSchemaV2` below), because a new customer is emailed how to sign in.
import { z } from "zod";
import { cleanName, validBirthDate, validName, validPhone, RULE_MESSAGES } from "@/lib/customer-rules";

export const customerFormSchemaV2 = z.object({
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
});

/**
 * A NEW customer needs an email (feat-024 spec 08): it is what they sign in with. Somebody already
 * on the list without one can still be edited, so this rule is only for adding.
 */
export const newCustomerSchemaV2 = customerFormSchemaV2.superRefine((data, ctx) => {
  if (!data.email?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Email is required: they sign in with it", path: ["email"] });
  }
});

export type CustomerFormValuesV2 = z.infer<typeof customerFormSchemaV2>;
