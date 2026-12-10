// feat-024 spec 02 · The one place the rules for a customer's details live.
// Pure: no imports, no Deno, no network. Imported by the portal, the booking
// site, edge functions and the evals.

/** A name must contain at least one letter. At sign-up it may not contain digits. */
export function validName(name: string | null | undefined, opts: { signup?: boolean } = {}): boolean {
  const n = cleanName(name);
  if (!/\p{L}/u.test(n)) return false;
  if (opts.signup && /\d/.test(n)) return false;
  return true;
}

/** Trimmed, with runs of spaces made single. */
export function cleanName(name: string | null | undefined): string {
  return String(name ?? "").trim().replace(/\s+/g, " ");
}

/** A phone number needs at least 7 digits; spaces, brackets, dashes and + are allowed. */
export function validPhone(phone: string | null | undefined): boolean {
  const p = String(phone ?? "");
  if (/[^\d\s()+\-.]/.test(p)) return false;
  return (p.match(/\d/g) ?? []).length >= 7;
}

/** A birth date (YYYY-MM-DD) from 1 Jan 1900 up to and including today. */
export function validBirthDate(date: string | null | undefined, today: string = new Date().toISOString().slice(0, 10)): boolean {
  const d = String(date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) return false;
  return d >= "1900-01-01" && d <= today;
}

/** Rejected needs a reason that is not only spaces. Any other status needs none. */
export function validRejection(status: string | null | undefined, reason: string | null | undefined): boolean {
  if (status !== "Rejected") return true;
  return String(reason ?? "").trim().length > 0;
}

/** The one password rule, everywhere: 12+ characters, an uppercase letter and a number. */
export const PASSWORD_RULE_TEXT = "At least 12 characters, with an uppercase letter and a number.";
export function validPassword(password: string | null | undefined): boolean {
  const p = String(password ?? "");
  return p.length >= 12 && /[A-Z]/.test(p) && /\d/.test(p);
}

/** What a file really is, from its first bytes, whatever its name says. */
export type SniffedType = "pdf" | "jpg" | "png" | "exe" | "unknown";
export function sniffFileType(bytes: Uint8Array): SniffedType {
  const b = (i: number) => bytes[i];
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return "pdf";
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "jpg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "png";
  if (b(0) === 0x4d && b(1) === 0x5a) return "exe";
  return "unknown";
}

/** The document types the list offers, in the US names the screens use. */
export const DOCUMENT_TYPES = [
  "Driver's License",
  "Insurance Certificate",
  "Social Security",
  "Address Proof",
  "ID Card/Passport",
  "Other",
] as const;
