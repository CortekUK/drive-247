// feat-003: who may do what (spec 03.11 to 03.16). Pure, so the portal's copy and Vitest agree.

/**
 * Companies on this module (spec 03.16): the list, plus every company on the v2 portal, which is the same
 * rule the portal's own gate uses (lib/v2.ts). Companies on the v1 portal get Didit through their existing
 * links instead: see legacy.ts.
 */
export const VERIFICATION_TENANTS = ["northwind"];

export function isVerificationEnabled(tenantSlug: string | null | undefined, portalExperience?: string | null): boolean {
  return !!tenantSlug && (portalExperience === "v2" || VERIFICATION_TENANTS.includes(tenantSlug.toLowerCase()));
}

/** Companies that may buy the paid checks. The free licence and selfie check is for everyone. */
export const PREMIUM_TENANTS = ["northwind"];

export function isPremiumEnabled(tenantSlug: string | null | undefined): boolean {
  return !!tenantSlug && PREMIUM_TENANTS.includes(tenantSlug.toLowerCase());
}

export type Role = "head_admin" | "admin" | "manager" | "ops" | "viewer" | string;

/** May this staff member start a check at all? Viewers never; managers only with Customers edit (03.9 to 03.11). */
export function canStart(role: Role, canEditCustomers: boolean, isSuperAdmin = false): boolean {
  if (isSuperAdmin) return true;
  if (role === "head_admin" || role === "admin" || role === "ops") return true;
  return role === "manager" && canEditCustomers;
}

/** May this staff member tick premium checks (spec 03.12, 03.13)? Ops and viewers may not. */
export function canTickPremium(role: Role, canEditCustomers: boolean, isSuperAdmin = false): boolean {
  if (isSuperAdmin) return true;
  if (role === "head_admin" || role === "admin") return true;
  return role === "manager" && canEditCustomers;
}

/** Premium checks need an active or trialing subscription (spec 03.14, Ghulam Q2). */
export function premiumAllowedBySubscription(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing";
}
