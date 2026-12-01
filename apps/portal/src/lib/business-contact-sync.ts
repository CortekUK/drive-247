import { supabase } from "@/integrations/supabase/client";

/**
 * Keeps the two copies of the business's email, phone and address in step:
 * Settings › Company details (`tenants` columns) and the website's Business
 * details (`site-settings / contact`). Saving either one updates the other.
 *
 * A blank website field means "use the company's", so it never blanks the
 * company record. An address goes across as one line, because that is how
 * Company details stores it.
 */

const sb = supabase as any;

type SiteContact = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The website's address parts as the one line Company details keeps. */
export function siteAddressLine(c: SiteContact): string {
  const cityLine = [str(c.city), [str(c.state), str(c.zip)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const parts = [str(c.address_line1), str(c.address_line2), cityLine].filter(Boolean);
  if (parts.length && str(c.country)) parts.push(str(c.country));
  return parts.join(", ");
}

/** Website → company. Only fields the website has filled are copied. */
export async function pushSiteToCompany(tenantId: string, contact: SiteContact): Promise<boolean> {
  const patch: Record<string, string> = {};
  const email = str(contact.email);
  // One phone field now; `phone_display` is only read for sites saved before.
  const phone = str(contact.phone) || str(contact.phone_display);
  const address = siteAddressLine(contact);
  if (email) patch.contact_email = email;
  if (phone) {
    patch.contact_phone = phone;
    patch.phone = phone;
  }
  if (address) patch.address = address;
  if (!Object.keys(patch).length) return false;

  const { data: current } = await sb.from("tenants").select("contact_email, contact_phone, address").eq("id", tenantId).maybeSingle();
  const changed = Object.entries(patch).some(([k, v]) => k !== "phone" && (current?.[k] ?? "") !== v);
  if (!changed) return false;
  const { error } = await sb.from("tenants").update(patch).eq("id", tenantId);
  if (error) throw error;
  return true;
}

/** Company → website. Writes the live details and any unpublished edit, so Publish does not bring the old ones back. */
export async function pushCompanyToSite(
  tenantId: string,
  changes: { email?: string; phone?: string; address?: string }
): Promise<void> {
  const patch: SiteContact = {};
  if (changes.email !== undefined) patch.email = changes.email.trim();
  if (changes.phone !== undefined) {
    patch.phone = changes.phone.trim();
    patch.phone_display = changes.phone.trim();
  }
  if (changes.address !== undefined) {
    // One line in, so the parts it replaces are cleared.
    Object.assign(patch, { address_line1: changes.address.trim(), address_line2: "", city: "", state: "", zip: "", country: "" });
  }
  if (!Object.keys(patch).length) return;

  const { data: page } = await sb.from("cms_pages").select("id").eq("slug", "site-settings").eq("tenant_id", tenantId).maybeSingle();
  if (!page?.id) return; // nothing stored: the website already shows the company's details
  const { data: row } = await sb
    .from("cms_page_sections")
    .select("id, content, draft_content")
    .eq("page_id", page.id)
    .eq("section_key", "contact")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!row?.id) return;

  const update: Record<string, unknown> = { content: { ...(row.content ?? {}), ...patch } };
  if (row.draft_content) update.draft_content = { ...row.draft_content, ...patch };
  const { error } = await sb.from("cms_page_sections").update(update).eq("id", row.id).eq("tenant_id", tenantId);
  if (error) throw error;
}
