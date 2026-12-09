import type { Metadata } from "next";

import { VehicleFinder } from "./finder";

/**
 * /find-a-car — feat-018, the Drive247 vehicle finder, version 1 (Bryan's document, item 3).
 *
 * A renter types a zip code and sees cars from fully operational rental companies nearby (photo, price,
 * distance). "Book" sends them to that car on the company's own booking website, which keeps the
 * customer and the payment. No accounts, payments or reviews on Drive247.
 */

export const metadata: Metadata = {
  alternates: { canonical: "/find-a-car" },
  title: "Find a rental car near you | Drive247",
  description: "Search by zip code and book straight with local car rental companies.",
};

export default function FindACarPage() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-20 pt-28 md:pt-36">
      <div className="mx-auto mb-8 max-w-2xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">Find a rental car near you</h1>
        <p className="mt-3 text-muted-foreground">Local rental companies, booked straight on their own websites.</p>
      </div>
      <VehicleFinder />
    </section>
  );
}
