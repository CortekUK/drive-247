/**
 * feat-024: the portal's door to the shared customer rules. Nothing is defined
 * here: every rule lives once in supabase/functions/_shared/ and is re-exported
 * so screens import from "@/lib/customer-rules".
 */
export {
  validName,
  cleanName,
  validPhone,
  validBirthDate,
  validRejection,
  validPassword,
  PASSWORD_RULE_TEXT,
  sniffFileType,
  DOCUMENT_TYPES,
} from "../../../../supabase/functions/_shared/customer-rules";
export type { SniffedType } from "../../../../supabase/functions/_shared/customer-rules";
export { toCents, owedCents, receivedCents, moneyArrived, formatCents } from "../../../../supabase/functions/_shared/customer-money-rules";
import { toCents, owedCents } from "../../../../supabase/functions/_shared/customer-money-rules";

/** Spec 04.2: what a customer owes, in cents, from their ledger rows (only `Charge` rows count). */
export function owedFromLedgerCents(rows: { type?: string | null; remaining_amount?: number | string | null }[]): number {
  return owedCents(rows.filter((r) => r.type === "Charge").map((r) => toCents(r.remaining_amount)));
}

/** Messages shown when a rule refuses a value. One wording everywhere. */
export const RULE_MESSAGES = {
  name: "Enter a name with at least one letter.",
  phone: "Enter a phone number with at least 7 digits.",
  birthDate: "Enter a real date of birth between 1900 and today.",
  rejection: "Give a reason when rejecting a customer.",
  fileType: "This file is not a real PDF, JPG or PNG. Upload a PDF, JPG or PNG file.",
} as const;
