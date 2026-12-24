/**
 * Google's address search for the v2 booking screen. Its own loader, because the
 * portal's New Rental is this same screen and the two apps keep theirs in
 * different files.
 */
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

let loading: Promise<void> | null = null;

export function loadGooglePlaces(): Promise<void> {
  if (!loading) {
    const started = !!(window as unknown as { google?: { maps?: { importLibrary?: unknown } } }).google?.maps?.importLibrary;
    if (!started) setOptions({ key: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "", v: "weekly" });
    loading = importLibrary("places").then(() => undefined);
    // A failed load may be a lost connection: the next search tries again.
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

export interface FoundAddress {
  id: string;
  main: string;
  secondary: string;
  full: string;
  /** Straight-line distance from the company, the way v1 measures it. Null with no centre set. */
  km: number | null;
}

export interface DeliveryCircle {
  lat: number;
  lon: number;
  /** How far the company delivers. Infinity when its last price band has no end. */
  radiusKm: number;
}

/** Straight-line kilometres between two points. */
export function kmBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Addresses matching what was typed that the company delivers to, nearest first. */
export async function findAddresses(typed: string, circle: DeliveryCircle | null): Promise<FoundAddress[]> {
  await loadGooglePlaces();
  const { AutocompleteSuggestion, AutocompleteSessionToken, Place } = google.maps.places;
  const request: google.maps.places.AutocompleteRequest = { input: typed, sessionToken: new AutocompleteSessionToken() };
  // Google takes a bias of up to 50 km; the distance check below is what decides.
  if (circle) {
    request.locationBias = new google.maps.Circle({ center: { lat: circle.lat, lng: circle.lon }, radius: Math.min(circle.radiusKm, 50) * 1000 });
  }
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
  const found = await Promise.all(
    suggestions.slice(0, 8).map(async (s): Promise<FoundAddress | null> => {
      const p = s.placePrediction;
      if (!p) return null;
      try {
        const place = new Place({ id: p.placeId });
        await place.fetchFields({ fields: ["location", "formattedAddress"] });
        if (!place.location) return null;
        return {
          id: p.placeId,
          main: p.mainText?.text ?? p.text.text,
          secondary: p.secondaryText?.text ?? "",
          full: place.formattedAddress || p.text.text,
          km: circle ? kmBetween(circle.lat, circle.lon, place.location.lat(), place.location.lng()) : null,
        };
      } catch {
        return null;
      }
    }),
  );
  return found
    .filter((a): a is FoundAddress => a !== null && (!circle || (a.km !== null && a.km <= circle.radiusKm)))
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0))
    .slice(0, 5);
}
