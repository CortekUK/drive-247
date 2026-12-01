"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { bookingHref, carsNear, DEFAULT_RADIUS_MILES, normaliseZip, type Centroids, type FinderCar } from "@/lib/vehicle-finder";

let centroidsCache: Centroids | null = null;
async function loadCentroids(): Promise<Centroids> {
  if (!centroidsCache) centroidsCache = (await (await fetch("/data/us-zip-centroids.json")).json()) as Centroids;
  return centroidsCache;
}

type Result = FinderCar & { miles: number };

export function VehicleFinder() {
  const [zip, setZip] = useState("");
  const [searched, setSearched] = useState<string | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const z = normaliseZip(zip);
    if (!z) {
      setProblem("Type a 5-digit US zip code.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const [centroids, { data, error }] = await Promise.all([loadCentroids(), getBrowserSupabase().rpc("vehicle_finder_cars")]);
      if (error) throw error;
      const near = carsNear(z, (data ?? []) as FinderCar[], centroids);
      if (near === null) {
        setProblem("We don't know that zip code. Check it and try again.");
        setResults(null);
      } else {
        setResults(near);
        setSearched(z);
      }
    } catch {
      setProblem("The search isn't working right now. Please try again in a minute.");
    } finally {
      setBusy(false);
    }
  };

  const book = (car: Result) => {
    // Counted for the company ("how many renters we sent you"); the link opens either way.
    void getBrowserSupabase().rpc("record_finder_click", { p_vehicle_id: car.vehicle_id, p_zip: searched });
  };

  const money = (n: number, cur: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD", maximumFractionDigits: 0 }).format(n);

  return (
    <div className="space-y-8">
      <form onSubmit={search} className="mx-auto flex max-w-md gap-2">
        <Input inputMode="numeric" autoComplete="postal-code" placeholder="Zip code, for example 33602" value={zip} onChange={(e) => setZip(e.target.value)} aria-label="Zip code" />
        <Button type="submit" disabled={busy}>{busy ? "Searching…" : "Find cars"}</Button>
      </form>
      {problem && <p role="alert" className="text-center text-sm text-destructive">{problem}</p>}

      {results && (
        results.length === 0 ? (
          <p className="text-center text-muted-foreground">No cars within {DEFAULT_RADIUS_MILES} miles of {searched} yet. We are adding rental companies every week.</p>
        ) : (
          <>
            <p className="text-center text-sm text-muted-foreground">{results.length} car{results.length === 1 ? "" : "s"} within {DEFAULT_RADIUS_MILES} miles of {searched}</p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((car) => (
                <li key={car.vehicle_id} className="overflow-hidden rounded-2xl border bg-card">
                  <div className="aspect-[16/10] bg-muted">
                    {car.photo_url ? <img src={car.photo_url} alt={car.vehicle_name} className="h-full w-full object-cover" loading="lazy" /> : null}
                  </div>
                  <div className="space-y-1 p-4">
                    <p className="font-semibold">{car.vehicle_name}</p>
                    <p className="text-sm text-muted-foreground">{car.company_name} · {car.miles === 0 ? "in your area" : `${car.miles} miles away`}</p>
                    <div className="flex items-center justify-between pt-2">
                      <p className="font-medium">{money(car.daily_rent, car.currency_code)} <span className="text-sm font-normal text-muted-foreground">a day</span></p>
                      <a href={bookingHref(car.car_url)} target="_blank" rel="noopener" onClick={() => book(car)} className="rounded-xl bg-foreground px-4 py-2 text-sm font-medium text-background">Book</a>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-center text-xs text-muted-foreground">You book and pay on the rental company's own website.</p>
          </>
        )
      )}
    </div>
  );
}
