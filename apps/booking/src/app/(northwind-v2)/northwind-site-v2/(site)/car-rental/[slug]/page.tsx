import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { loadFleetSeed } from "@nw/components/fleet/fleet-seed";
import { getTenantSlug, loadLocalPage, loadSiteContact, resolveTenant } from "@nw/lib/cms/server";
import { CARD, PageIntro, Section } from "@nw/site-v2/kit";

/**
 * /car-rental/<slug> — feat-013 (Bryan's document, item 2): a local page the operator made in the
 * portal (Website → Local pages) for a city, zip code or airport they serve. Its own title,
 * description and keywords, the operator's own text, their cars, and structured data. Unpublished
 * or unknown slugs are a 404.
 */

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await loadLocalPage(slug);
  if (!page) return {};
  const title = page.meta_title?.trim() || `Car rental in ${page.name}`;
  const description = page.meta_description?.trim() || page.body.split("\n")[0]?.slice(0, 160) || undefined;
  return {
    title: { absolute: title },
    ...(description ? { description } : {}),
    ...(page.meta_keywords ? { keywords: page.meta_keywords.split(",").map((k) => k.trim()).filter(Boolean) } : {}),
    openGraph: { title, ...(description ? { description } : {}) },
  };
}

export default async function LocalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await loadLocalPage(slug);
  if (!page) notFound();
  const [tenant, contact, tenantSlug] = await Promise.all([resolveTenant(), loadSiteContact(), getTenantSlug()]);
  const fleet = tenantSlug ? await loadFleetSeed(tenantSlug) : null;
  const cars = (fleet?.vehicles ?? []).slice(0, 9);
  const company = tenant?.company_name ?? tenant?.app_name ?? "";
  const heading = page.meta_title?.trim()?.split("|")[0]?.trim() || `Car rental in ${page.name}`;
  const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: tenant?.currency_code || "USD", maximumFractionDigits: 0 }).format(n);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AutoRental",
    name: company,
    areaServed: page.name,
    ...(tenant?.logo_url ? { logo: tenant.logo_url } : {}),
    ...(contact.phone.trim() ? { telephone: contact.phone.trim() } : {}),
    ...(contact.city.trim()
      ? { address: { "@type": "PostalAddress", streetAddress: contact.address_line1.trim() || undefined, addressLocality: contact.city.trim(), addressRegion: contact.state.trim() || undefined, postalCode: contact.zip.trim() || undefined, addressCountry: contact.country.trim() || undefined } }
      : {}),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageIntro eyebrow={company} title={heading} />
      <Section className="pt-6 md:pt-8">
        <div className="max-w-3xl space-y-4 text-[15px] leading-relaxed text-pv-fg">
          {page.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
        </div>
        <div className="mt-6">
          <Link href="/booking" className="inline-flex rounded-xl bg-pv-fg px-5 py-3 text-sm font-medium text-pv-bg">See prices and book</Link>
        </div>
      </Section>
      {cars.length > 0 && (
        <Section>
          <h2 className="text-xl font-semibold tracking-tight text-pv-fg">Cars available in {page.name}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cars.map((car) => (
              <li key={car.id}>
                <Link href={`/booking/${car.id}`} className={`${CARD} block p-4 transition-colors hover:border-pv-fg/30`}>
                  <p className="font-medium text-pv-fg">{car.name}</p>
                  {car.dailyRent ? <p className="text-sm text-pv-muted-fg">From {money(car.dailyRent)} a day</p> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
