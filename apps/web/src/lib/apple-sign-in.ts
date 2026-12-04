/**
 * Sign in with Apple and Google: which ones are switched on?
 *
 * Asked of Supabase itself (`/auth/v1/settings`, public with the anon key)
 * rather than read from a build-time switch: a button can only work once its
 * provider is configured on the Supabase project, and this answers exactly
 * that. So a button appears by itself the moment its provider is turned on,
 * and disappears again if it is turned off. Off on any failure: no button is
 * better than one that answers with an error.
 */

export type OauthProvidersOn = { google: boolean; apple: boolean };

const NONE: OauthProvidersOn = { google: false, apple: false };
let inflight: Promise<OauthProvidersOn> | null = null;

export function oauthProvidersInBrowser(): Promise<OauthProvidersOn> {
  if (!inflight) {
    inflight = (async () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anon) return NONE;
      try {
        const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, { headers: { apikey: anon } });
        if (!res.ok) return NONE;
        const settings = (await res.json()) as { external?: Record<string, unknown> };
        return { google: settings.external?.google === true, apple: settings.external?.apple === true };
      } catch {
        return NONE;
      }
    })();
  }
  return inflight;
}

export async function appleSignInEnabledInBrowser(): Promise<boolean> {
  return (await oauthProvidersInBrowser()).apple;
}
