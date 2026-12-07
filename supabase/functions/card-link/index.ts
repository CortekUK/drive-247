/**
 * card-link · feat-021: the "Add card" button in the reminder emails.
 *
 * GET ?t=<token>. The token (hashed in card_add_links, good until the trial
 * ends) names the company and the person. A fresh one-time Supabase sign-in
 * link is made on every press, because those expire within a day and these
 * emails are read days later, and the browser is sent to it. It lands on the
 * portal's /login, which signs them in and goes on to `/?addCard=1&src=email_dayN`,
 * where the card form opens.
 *
 * An unknown or expired token, or a company whose trial is over, goes to the
 * portal's sign-in page instead: never an error page, never a way in for
 * anyone else.
 *
 * Neema, 7 Dec: the prepaid-card emails' "Change card" uses the same links
 * (source prepaid_email / prepaid_trial_ending) and lands on Billing
 * (/subscription), where the card is changed.
 *
 * verify_jwt = false (it is opened from an email).
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { readSignupMeta } from "../_shared/signup-state.ts";

const LOG = "[card-link]";

Deno.serve(async (req) => {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const fallback = "https://drive-247.com/";

  try {
    if (!/^[A-Za-z0-9_-]{30,80}$/.test(token)) return redirect(fallback);
    const { data: link } = await supabase
      .from("card_add_links")
      .select("token_hash, tenant_id, auth_user_id, source, expires_at, tenants(slug)")
      .eq("token_hash", await sha256Hex(token))
      .maybeSingle();
    if (!link) return redirect(fallback);

    const { data: owner } = await supabase.auth.admin.getUserById(link.auth_user_id);
    const meta = readSignupMeta(owner?.user);
    const slug = (link as any).tenants?.slug ?? meta?.slug ?? "";
    const portalUrl = (meta?.portalUrl ?? (slug ? `https://${slug}.portal.drive-247.com` : "")).replace(/\/+$/, "");
    if (!portalUrl) return redirect(fallback);
    const signIn = `${portalUrl}/login`;

    if (Date.parse(link.expires_at) < Date.now() || !owner?.user?.email) return redirect(signIn);

    const next = String(link.source).startsWith("prepaid_")
      ? "/subscription"
      : `/?addCard=1&src=${encodeURIComponent(link.source)}`;
    const { data: gen, error } = await supabase.auth.admin.generateLink({
      type: "magiclink",
      email: owner.user.email,
      options: { redirectTo: `${signIn}?from=${encodeURIComponent(next)}` },
    });
    await supabase.from("card_add_links").update({ last_used_at: new Date().toISOString() }).eq("token_hash", link.token_hash);
    const actionLink = (gen as any)?.properties?.action_link;
    if (error || !actionLink) {
      console.warn(`${LOG} could not make a sign-in link for ${slug}; sending to /login`, error);
      return redirect(`${signIn}?email=${encodeURIComponent(owner.user.email)}&from=${encodeURIComponent(next)}`);
    }
    return redirect(actionLink);
  } catch (e) {
    console.error(`${LOG} failed:`, e);
    return redirect(fallback);
  }
});

function redirect(to: string): Response {
  return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
