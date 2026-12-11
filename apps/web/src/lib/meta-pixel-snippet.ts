import { LIVE_SITE_CHECK } from "@/lib/analytics";
import { META_PIXEL_ID } from "@/lib/meta-tracking";

/**
 * Meta's browser pixel, served as one small file (`/scripts/mp.js`) instead of inline in the page.
 *
 * Neema, 11 Dec 2026 ("the pixel code appears twice on the page"): Next.js repeats every inline
 * script of the root layout as text in its page data, so the snippet showed twice in the page
 * source though it only ever ran once. As a file it appears once, and the page holds only the
 * loader, still behind the privacy gate (app/layout.tsx).
 *
 * Not inside a frame: the phone track embeds screens from /embed, and they must not count as page
 * views. The live site only (drive-247.com, www.drive-247.com): Meta's browser pixel has no test
 * code, so on ray1/ray2/ray3, staging and previews it is not loaded at all; those sites' server
 * events carry the Test Events code instead (supabase/functions/_shared/meta-conversions.ts).
 */
export const META_PIXEL_SRC = "/scripts/mp.js";

export const META_PIXEL_SCRIPT = `if(window.self===window.top&&${LIVE_SITE_CHECK}){!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');}`;

/** What the page itself carries: add the pixel file, once, outside frames and on the live site only. */
export const META_PIXEL_LOADER = `if(window.self===window.top&&${LIVE_SITE_CHECK}&&!window.fbq){var s=document.createElement('script');s.src=${JSON.stringify(META_PIXEL_SRC)};document.head.appendChild(s)}`;
