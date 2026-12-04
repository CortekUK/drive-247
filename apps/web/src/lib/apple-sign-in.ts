/**
 * Sign in with Apple: is it switched on?
 *
 * Asked of Supabase itself (`/auth/v1/settings`, public with the anon key)
 * rather than read from a build-time switch: the button can only work once the
 * Apple provider is configured on the Supabase project, and this answers
 * exactly that. So the button appears by itself the moment Apple is turned on,
 * and disappears again if it is turned off. Off on any failure: no button is
 * better than one that answers with an error.
 */

let inflight: Promise<boolean> | null = null;

export function appleSignInEnabledInBrowser(): Promise<boolean> {
  if (!inflight) {
    inflight = (async () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anon) return false;
      try {
        const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, { headers: { apikey: anon } });
        if (!res.ok) return false;
        const settings = (await res.json()) as { external?: Record<string, unknown> };
        return settings.external?.apple === true;
      } catch {
        return false;
      }
    })();
  }
  return inflight;
}
