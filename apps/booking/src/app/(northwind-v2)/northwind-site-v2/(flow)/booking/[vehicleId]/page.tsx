import type { Metadata } from "next";
import { Suspense } from "react";

import { BookingFlowPage, BookingFlowSkeleton } from "@nw/site-v2/book/booking-flow-page";
import { SimpleBookingPage } from "@nw/site-v2/book-simple/simple-booking-page";
import { isSimpleBookingTenant } from "@nw/site-v2/book-simple/tenants";
import { getTenantSlug, loadSiteContact, loadVehicleSeo, resolveTenant } from "@nw/lib/cms/server";
import { vehicleSeoDefaults } from "@nw/lib/seo-text";

/**
 * /booking/<vehicleId> — v2. A thin server component because `params` is a
 * Promise and a client component cannot await it; the page itself is a live
 * client form: the same step-by-step booking as /booking, with this car
 * already picked.
 *
 * feat-013 (Bryan's document, item 2): each car's page carries its own search fields — the ones the
 * operator wrote in the portal (Listing → Search), or the automatic ones built from make, model,
 * year, city and price — and structured data describing the car and its daily price.
 */

function currencySymbol(code: string | null): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code || "USD" })
      .formatToParts(0).find((p) => p.type === "currency")?.value ?? "$";
  } catch {
    return "$";
  }
}

async function seoFor(vehicleId: string) {
  const [vehicle, tenant, contact] = await Promise.all([loadVehicleSeo(vehicleId), resolveTenant(), loadSiteContact()]);
  if (!vehicle) return null;
  const company = tenant?.company_name ?? tenant?.app_name ?? null;
  const city = [contact.city, contact.state].map((s) => s.trim()).filter(Boolean).join(", ") || null;
  const auto = vehicleSeoDefaults({
    make: vehicle.make, model: vehicle.model, year: vehicle.year, city,
    daily: vehicle.daily_rent, currencySymbol: currencySymbol(tenant?.currency_code ?? null), company,
  });
  return {
    vehicle, tenant, company,
    title: vehicle.seo_title?.trim() || auto.title,
    description: vehicle.seo_description?.trim() || auto.description,
    keywords: (vehicle.seo_keywords?.trim() || auto.keywords).split(",").map((k) => k.trim()).filter(Boolean),
  };
}

export async function generateMetadata({ params }: { params: Promise<{ vehicleId: string }> }): Promise<Metadata> {
  const { vehicleId } = await params;
  const seo = await seoFor(vehicleId);
  if (!seo) {
    return {
      title: "Book a vehicle",
      description: "Choose your dates, add what you need, and see the full price before you pay.",
    };
  }
  return {
    title: { absolute: seo.title },
    description: seo.description,
    keywords: seo.keywords,
    openGraph: { title: seo.title, description: seo.description, ...(seo.vehicle.photo_url ? { images: [seo.vehicle.photo_url] } : {}) },
  };
}

export default async function VehicleBookingRouteV2({
  params,
}: {
  params: Promise<{ vehicleId: string }>;
}) {
  const { vehicleId } = await params;
  const [seo, slug] = await Promise.all([seoFor(vehicleId), getTenantSlug()]);
  const jsonLd = seo
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: [seo.vehicle.year, seo.vehicle.make, seo.vehicle.model].filter(Boolean).join(" "),
        description: seo.description,
        ...(seo.vehicle.photo_url ? { image: seo.vehicle.photo_url } : {}),
        ...(seo.vehicle.make ? { brand: { "@type": "Brand", name: seo.vehicle.make } } : {}),
        ...(seo.vehicle.daily_rent && seo.vehicle.daily_rent > 0
          ? {
              offers: {
                "@type": "Offer",
                price: seo.vehicle.daily_rent,
                priceCurrency: seo.tenant?.currency_code || "USD",
                availability: "https://schema.org/InStock",
                ...(seo.company ? { seller: { "@type": "AutoRental", name: seo.company } } : {}),
              },
            }
          : {}),
      }
    : null;
  return (
    <>
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      )}
      <Suspense fallback={<BookingFlowSkeleton />}>
        {isSimpleBookingTenant(slug) ? <SimpleBookingPage presetVehicleId={vehicleId} /> : <BookingFlowPage presetVehicleId={vehicleId} />}
      </Suspense>
    </>
  );
}
