// feat-021 · spec 04 · The booking site on hold, and Publish.
import { describe, expect, it } from "vitest";
import { src } from "./_src";

const MW = src("apps/booking/src/middleware.ts");
const PAGE = src("apps/booking/src/app/(held)/opening-soon/page.tsx");
const MIGRATION = src("supabase/migrations/20261203120000_card_skip.sql");
const HOOK = src("apps/portal/src/hooks/use-card-for-publish.ts");
const EDITOR = src("apps/portal/src/components/cms-v2/cms-visual-editor.tsx");
const PAGE_EDITOR = src("apps/portal/src/components/cms-v2/cms-page-editor.tsx");
const SIDEBAR = src("apps/portal/src/components/shared/layout/app-sidebar-v2.tsx");
const FN = src("supabase/functions/platform-card/index.ts");
const WEBHOOK = src("supabase/functions/subscription-webhook/index.ts");

describe("04 the site on hold, and Publish", () => {
  it("04.1 a held site shows Opening soon on every page, not indexed", () => {
    expect(MW).toMatch(/v2SiteCache\.get\(tenantSlug\)\?\.held && !pathname\.startsWith\(OPENING_SOON_PATH\)/);
    expect(MW).toMatch(/url\.pathname = OPENING_SOON_PATH;[\s\S]{0,80}NextResponse\.rewrite/);
    expect(PAGE).toContain("Opening soon");
    expect(src("apps/booking/src/app/(held)/layout.tsx")).toContain("robots: { index: false, follow: false }");
  });

  it("04.2 the owner's preview token (checked, never readable) and the visual editor see the real site", () => {
    expect(MW).toContain("await previewTokenOk(tenantSlug, token)");
    expect(MW).toContain(".rpc('booking_preview_ok', { p_slug: tenantSlug, p_token: token })");
    expect(MW).toContain("const editing = request.nextUrl.searchParams.get('cms-edit') === '1';");
    expect(MIGRATION).toContain("grant select (booking_site_held) on public.tenants to anon;");
    expect(MIGRATION).not.toMatch(/grant select \([^)]*booking_preview_token/);
  });

  it("04.3 Publish asks for the card first, then publishes in the same click", () => {
    expect(HOOK).toContain('const added = await openAddCard("publish");');
    expect(EDITOR).toMatch(/if \(!\(await ensureCard\(\)\)\) return;\s*if \(!live \|\| pending > 0\) await publish\(\);/);
    expect(EDITOR).toContain('siteHeld ? "Publish your site"');
    expect(PAGE_EDITOR).toMatch(/if \(!page\?\.id \|\| !\(await ensureCard\(\)\)\) return;\s*publishPage\(page\.id\);/);
    expect(SIDEBAR).toContain("ensureCardToPublish().then((ok) => ok && publishPage(item.id))");
  });

  it("04.4 adding the card lifts the hold", () => {
    expect(FN).toContain('await supabase.from("tenants").update({ booking_site_held: false }).eq("id", tenantId);');
  });

  it("04.7 a card added on Stripe's page lifts it too, and only on a live subscription with a card", () => {
    expect(WEBHOOK).toMatch(/if \(\["active", "trialing", "past_due"\]\.includes\(patch\.status\)\) \{(?:(?!\n  \}).)*if \(card\) goLiveUpdate\.booking_site_held = false;/s);
    expect(WEBHOOK).toMatch(/if \(card && \["active", "trialing", "past_due"\]\.includes\(subscription\.status\)\) \{\s*tenantUpdate\.booking_site_held = false;/);
    expect(FN).toMatch(/if \(hasCard\) \{(?:(?!hasCard: true).)*booking_site_held: false/s);
  });

  it("04.7 a card added under Wallet (customer.updated) is listened for and lifts it", () => {
    expect(src("supabase/functions/_shared/subscription-webhook-events.ts")).toContain('"customer.updated"');
    expect(WEBHOOK).toContain("await handleCustomerUpdated(stripe, supabase, event.data.object);");
    expect(WEBHOOK).toMatch(/async function handleCustomerUpdated\([\s\S]*?if \(!card\) return;[\s\S]*?update\(\{ booking_site_held: false \}\)/);
  });

  it("04.5 no hold: Publish exactly as before", () => {
    expect(HOOK).toContain("if (!held) return true;");
  });

  it("04.6 a database without the column keeps the site working", () => {
    expect(MW).toMatch(/if \(error && \/booking_site_held\/\.test\(error\.message \?\? ''\)\) \(\{ data, error \} = await read\(base\)\);/);
  });
});

describe("04.8 the first tour's booking site step", () => {
  const TOUR = src("apps/portal/src/lib/first-rental-tour.ts");
  it("04.8 on hold: ready to set up, and says Opening soon", () => {
    expect(TOUR).toContain("ctx.bookingSiteHeld ? 'Your booking site is ready to set up' : 'Your booking site is already live'");
    expect(TOUR).toContain('Visitors see "Opening soon" until you add a card.');
    expect(TOUR).toContain("ctx.bookingSiteHeld ? SITE_HELD_BODY : SITE_LIVE_BODY");
  });
  it("04.8 the tour is told by the same read that Publish uses", () => {
    expect(src("apps/portal/src/hooks/use-first-rental-tour.ts")).toContain("const { held: bookingSiteHeld } = useBookingSiteHeld();");
  });
});
