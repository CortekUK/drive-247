/**
 * feat-021 · "Opening soon": what the public sees on a booking site that is on
 * hold until the company adds a card (Haris, 3 Dec 2026). The company's name
 * and logo, and nothing to book. The owner previews the real site with their
 * private link; adding the card in the portal takes this away within a minute.
 */
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hviqoaokxvlancmftwuo.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";

async function readCompany(slug: string | null): Promise<{ name: string; logo: string | null; color: string | null }> {
  const fallback = { name: "This booking site", logo: null, color: null };
  if (!slug || !SUPABASE_ANON_KEY) return fallback;
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data } = await supabase
      .from("tenants")
      .select("company_name, app_name, logo_url, primary_color")
      .eq("slug", slug)
      .maybeSingle();
    const row = data as { company_name?: string; app_name?: string; logo_url?: string | null; primary_color?: string | null } | null;
    return {
      name: row?.app_name || row?.company_name || fallback.name,
      logo: row?.logo_url || null,
      color: row?.primary_color || null,
    };
  } catch {
    return fallback;
  }
}

export default async function OpeningSoonPage() {
  const slug = (await headers()).get("x-tenant-slug");
  const company = await readCompany(slug);
  const accent = company.color && /^#[0-9a-f]{3,8}$/i.test(company.color) ? company.color : "#4f46e5";

  return (
    <main
      data-testid="opening-soon"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        background: "#f7f7fb",
        color: "#0b0b1a",
      }}
    >
      <div style={{ maxWidth: 440, textAlign: "center" }}>
        {company.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={company.logo} alt={company.name} style={{ maxHeight: 64, maxWidth: 220, margin: "0 auto 24px", display: "block" }} />
        ) : null}
        <h1 style={{ fontSize: 28, lineHeight: 1.2, margin: "0 0 12px" }}>{company.name}</h1>
        <p style={{ fontSize: 13, letterSpacing: ".12em", textTransform: "uppercase", color: accent, fontWeight: 600, margin: "0 0 12px" }}>
          Opening soon
        </p>
        <p style={{ fontSize: 16, lineHeight: 1.6, color: "#4a4a5c", margin: 0 }}>
          Our online booking is being set up. Please check back soon.
        </p>
      </div>
    </main>
  );
}
