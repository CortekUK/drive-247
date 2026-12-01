// monthly-results-run — feat-017 (Bryan's document, item 11): the monthly "your results" email.
//
// pg_cron `monthly-results-run` calls it at 14:00 UTC on the 1st, 2nd and 3rd of every month with the
// service role key (migration 20261201180000); each company is sent the month that just ended once
// (monthly_results_sends), so a missed run is caught up the next day and nobody gets two.
//
// Who: live companies (tenant_type production, status active), not paused. What: bookings made in the
// month, the money that came in, "money you kept" (the Insights receipt's figure, _shared/monthly-results.ts),
// what a marketplace keeping 25% would have taken, and one suggestion. A company with no bookings gets a
// short version offering a call with Bryan instead. From support@drive-247.com, so replies reach Bryan.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { errorResponse, handleCors, jsonResponse } from "../_shared/cors.ts";
import { sendResendEmail } from "../_shared/resend-service.ts";
import { DRIVE247_SENDER, escapeHtml, renderDrive247Email } from "../_shared/drive247-email.ts";
import { bookingLink as onboardingCallLink } from "../_shared/onboarding-call-journey.ts";
import { monthTotals, previousMonth, suggestion, type Adjustment, type Rule } from "../_shared/monthly-results.ts";

const MAX_PER_RUN = 100;
const LOG = "[monthly-results-run]";

function jwtRole(token: string): string | null {
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role ?? null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (bearer !== serviceKey && jwtRole(bearer) !== "service_role") return errorResponse("Forbidden", 403);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, { auth: { persistSession: false } });

  const body = await req.json().catch(() => ({}));
  const month = previousMonth(body?.now ? new Date(body.now) : new Date());
  // A dry run (evals) computes one company's figures and sends nothing.
  const dryTenant: string | null = typeof body?.dryRunTenantId === "string" ? body.dryRunTenantId : null;

  let q = db.from("tenants").select("id, slug, company_name, admin_name, admin_email, contact_email, currency_code, own_stripe_account_id, own_stripe_test_account_id, stripe_onboarding_complete, stripe_account_status, google_review_url")
    .eq("status", "active");
  q = dryTenant ? q.eq("id", dryTenant) : q.eq("tenant_type", "production");
  const { data: tenants } = await q;
  const { data: done } = await db.from("monthly_results_sends").select("tenant_id").eq("month", month.from);
  const already = new Set((done ?? []).map((d) => d.tenant_id));

  const results: unknown[] = [];
  let sent = 0;
  for (const t of (tenants ?? []).filter((x) => dryTenant || !already.has(x.id)).slice(0, MAX_PER_RUN)) {
    try {
      const { data: paused } = await db.rpc("tenant_pause_ends_at", { p_tenant_id: t.id });
      if (paused && !dryTenant) continue;

      const [rentals, entries, refunds, rules, adjustments, cars, photos, pages, local] = await Promise.all([
        db.from("rentals").select("id", { count: "exact", head: true }).eq("tenant_id", t.id).not("status", "in", "(Cancelled,Rejected)")
          .gte("created_at", `${month.from}T00:00:00Z`).lte("created_at", `${month.to}T23:59:59Z`),
        db.from("pnl_entries").select("id, side, category, amount").eq("tenant_id", t.id).gte("entry_date", month.from).lte("entry_date", month.to),
        db.from("payments").select("id, refund_amount").eq("tenant_id", t.id).gt("refund_amount", 0)
          .gte("refund_processed_at", `${month.from}T00:00:00Z`).lte("refund_processed_at", `${month.to}T23:59:59Z`),
        db.from("insights_category_rules").select("side, category, bucket").eq("tenant_id", t.id),
        db.from("insights_entry_adjustments").select("pnl_entry_id, payment_id, excluded, amount").eq("tenant_id", t.id),
        db.from("vehicles").select("id").eq("tenant_id", t.id).eq("is_disposed", false),
        db.from("vehicle_photos").select("vehicle_id").eq("tenant_id", t.id),
        db.from("cms_pages").select("id", { count: "exact", head: true }).eq("tenant_id", t.id).eq("status", "published"),
        db.from("tenant_local_pages").select("id", { count: "exact", head: true }).eq("tenant_id", t.id),
      ]);
      const adj = new Map<string, Adjustment>();
      for (const a of adjustments.data ?? []) {
        const key = a.pnl_entry_id ?? a.payment_id;
        if (key) adj.set(key, { excluded: !!a.excluded, amount: a.amount == null ? null : Number(a.amount) });
      }
      const totals = monthTotals({
        entries: entries.data ?? [], refunds: refunds.data ?? [], adjustments: adj,
        rules: new Map((rules.data ?? []).map((r) => [`${r.side}:${r.category}`, r.bucket as Rule])),
      });
      const withPhotos = new Set((photos.data ?? []).map((p) => p.vehicle_id));
      const tip = suggestion({
        carsWithoutPhotos: (cars.data ?? []).filter((c) => !withPhotos.has(c.id)).length,
        sitePublished: (pages.count ?? 0) > 0,
        stripeConnected: !!t.own_stripe_account_id || !!t.own_stripe_test_account_id || (!!t.stripe_onboarding_complete && t.stripe_account_status === "active"),
        localPages: local.count ?? 0,
        reviewLinkSet: !!t.google_review_url,
      });
      const bookings = rentals.count ?? 0;
      const row = { tenant: t.slug, month: month.label, bookings, ...totals, suggestion: tip?.text ?? null };
      if (dryTenant) { results.push(row); continue; }

      const to = (t.admin_email || t.contact_email || "").trim();
      if (!to) continue;
      const { error: claimErr } = await db.from("monthly_results_sends").insert({ tenant_id: t.id, month: month.from, bookings, kept: totals.kept });
      if (claimErr) continue; // already sent by a parallel run

      const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: t.currency_code || "USD" }).format(n);
      const portal = `https://${t.slug}.portal.drive-247.com`;
      const first = (t.admin_name ?? "").trim().split(/\s+/)[0] || "there";
      const html = bookings > 0
        ? renderDrive247Email({
          preheader: `${bookings} booking${bookings === 1 ? "" : "s"} and ${money(totals.kept)} kept in ${month.label}.`,
          eyebrow: `Your results · ${month.label}`,
          title: `${escapeHtml(first)}, here is your ${month.label}`,
          details: {
            rows: [
              { label: "Bookings", value: String(bookings) },
              { label: "Money that came in", value: escapeHtml(money(totals.tookIn)) },
              { label: "Money you kept", value: `<strong>${escapeHtml(money(totals.kept))}</strong>` },
              { label: "A marketplace taking 25% would have kept", value: escapeHtml(money(totals.marketplaceFees)) },
            ],
          },
          intro: [`With your own booking site, the ${escapeHtml(money(totals.marketplaceFees))} a marketplace would have taken stayed with you.`],
          ...(tip ? { callout: { title: "One thing to try this month", text: escapeHtml(tip.text), link: { label: "Do it now", href: `${portal}${tip.path}` } } } : {}),
          cta: { label: "See the full picture in Insights", href: `${portal}/insights` },
        })
        : renderDrive247Email({
          preheader: `No bookings in ${month.label} yet. Let's change that.`,
          eyebrow: `Your results · ${month.label}`,
          title: `${escapeHtml(first)}, let's get your first bookings`,
          intro: [
            `${escapeHtml(t.company_name || "Your company")} had no bookings in ${escapeHtml(month.label)}.`,
            "Bryan, our onboarding specialist, can look at your setup with you in a free 30-minute call and help you get bookings coming in.",
            ...(tip ? [`One thing you can do today: ${escapeHtml(tip.text)}`] : []),
          ],
          cta: { label: "Book a call with Bryan", href: onboardingCallLink(to) },
          secondaryCta: { label: "Open your portal", href: portal },
        });
      const res = await sendResendEmail({
        to,
        subject: bookings > 0 ? `Your ${month.label}: ${bookings} booking${bookings === 1 ? "" : "s"}, ${money(totals.kept)} kept` : `Your ${month.label} on Drive247`,
        html, ...DRIVE247_SENDER, tenantId: t.id, source: "monthly-results-run",
      });
      if (res?.success) sent++;
      else console.error(LOG, "send failed", t.slug, res?.error);
    } catch (e) {
      console.error(LOG, "tenant failed", t.slug, e);
    }
  }
  return jsonResponse({ ok: true, month: month.label, sent, ...(dryTenant ? { results } : {}) });
});
