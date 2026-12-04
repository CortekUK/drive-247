/**
 * Sign in with Apple: is it switched on?
 *
 * Asked of Supabase itself (`/auth/v1/settings`, public with the anon key) for
 * the same project the app's client talks to, rather than read from a
 * build-time switch: the button can only work once the Apple provider is
 * configured on that Supabase project, and this answers exactly that. So the
 * button appears by itself the moment Apple is turned on, and goes if it is
 * turned off. Off on any failure: no button beats one that answers with an error.
 */

let inflight: Promise<boolean> | null = null;

export function appleSignInEnabled(client: unknown): Promise<boolean> {
  if (!inflight) {
    inflight = (async () => {
      const c = client as { supabaseUrl?: string; supabaseKey?: string };
      if (!c?.supabaseUrl || !c?.supabaseKey) return false;
      try {
        const res = await fetch(`${String(c.supabaseUrl).replace(/\/+$/, "")}/auth/v1/settings`, {
          headers: { apikey: c.supabaseKey },
        });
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
