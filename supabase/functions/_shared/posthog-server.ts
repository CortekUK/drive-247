/**
 * PostHog from an edge function (feat-021: card_added_later,
 * card_reminder_email_sent).
 *
 * The project key is PostHog's PUBLIC key, the same one the website carries
 * (apps/web/src/lib/analytics.ts), so it is not a secret. People are known by
 * their account id, the id the website identifies them with, so these events
 * land on the same person as the signup funnel.
 *
 * Production only, unless POSTHOG_SERVER_EVENTS=1 is set (to test): staging and
 * test-mode signups must not pollute the numbers. Never throws; gives up after
 * three seconds.
 */

const PROJECT_KEY = "phc_Awdcd3XPWYYVKWg93Y39435RtvYFxLfNTYaf9r9r5LPi";
const HOST = "https://us.i.posthog.com";
const PRODUCTION_REF = "hviqoaokxvlancmftwuo";

function enabled(): boolean {
  if (Deno.env.get("POSTHOG_SERVER_EVENTS") === "1") return true;
  return (Deno.env.get("SUPABASE_URL") ?? "").includes(PRODUCTION_REF);
}

export async function captureServer(
  event: string,
  distinctId: string,
  properties: Record<string, unknown> = {},
): Promise<boolean> {
  if (!enabled() || !distinctId) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${HOST}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: PROJECT_KEY,
        event,
        distinct_id: distinctId,
        properties: { ...properties, $lib: "drive247-edge" },
        timestamp: new Date().toISOString(),
      }),
      signal: controller.signal,
    });
    return res.ok;
  } catch (e) {
    console.warn(`[posthog-server] ${event} not sent (non-fatal):`, e);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
