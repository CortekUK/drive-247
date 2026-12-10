import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import { JsonLd } from "@/components/shared/json-ld";
import { ThemeProvider } from "@/components/shared/theme-provider";
import { BookDemoDialog } from "@/components/book-demo/book-demo-dialog";
import { AdClickCapture } from "@/components/shared/ad-click-capture";
import { SITE_META, SITE_URL } from "@/lib/constants";
import { META_PIXEL_ID } from "@/lib/meta-tracking";
import { TIKTOK_PIXEL_ID } from "@/lib/tiktok-tracking";
import { LIVE_SITE_CHECK, POSTHOG_SCRIPT } from "@/lib/analytics";
import { googleTagScript } from "@/lib/google-ads";
import { gatedScript, privacyGateScript } from "@/lib/privacy-choices";
import { CookieBanner } from "@/components/shared/cookie-banner";
import "./globals.css";

// The Google tag (Turo alternative page brief, Neema, 7 Dec 2026): the whole site, under the same two
// rules as the pixels (not inside a frame, the live site only). Container GTM-P9GK2HJK (Neema, 11 Dec).
const GOOGLE_TAG_SCRIPT = googleTagScript(LIVE_SITE_CHECK);

// Not inside a frame: the phone track embeds screens from /embed, and they must not count as page views.
// Go-live checks item 4: the live site only (drive-247.com, www.drive-247.com). Meta's browser pixel has
// no test code, so on ray1/ray2/ray3, staging and previews it is not loaded at all; those sites' server
// events carry the Test Events code instead (supabase/functions/_shared/meta-conversions.ts).
const META_PIXEL_SCRIPT = `if(window.self===window.top&&${LIVE_SITE_CHECK}){!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');}`;

// TikTok's pixel (Neema, 2026-12-07), under the same two rules as Meta's: not inside a frame, and the
// live site only. The loader is TikTok's own base code; only the two rules around it are ours.
const TIKTOK_PIXEL_SCRIPT = `if(window.self===window.top&&${LIVE_SITE_CHECK}){!function (w, d, t) {
w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};
ttq.load('${TIKTOK_PIXEL_ID}');
ttq.page();
}(window, document, 'ttq');}`;

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

/**
 * The portal's heading face (Manrope), for the signup screens: they wear the
 * look of the portal's onboarding questions. Not preloaded, because only the
 * signup uses it; the browser fetches it the first time a heading needs it.
 */
const signupDisplay = Manrope({
  variable: "--font-signup-display",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: SITE_META.title,
  description: SITE_META.description,
  metadataBase: new URL(SITE_URL),
  // The landing page's demo screens are full of sample phone numbers. iPhone
  // Safari turns those into tap-to-call links before React hydrates, so the
  // page React finds no longer matches the HTML it sent, and it throws React
  // error #418 and re-renders the whole page in the browser (PostHog replays,
  // Nov 2026: only Mobile Safari, about one iPhone visit in five). Telling
  // Safari not to rewrite the page stops it.
  formatDetection: { telephone: false, date: false, address: false, email: false, url: false },
  openGraph: {
    title: SITE_META.title,
    description: SITE_META.description,
    url: SITE_URL,
    siteName: "Drive247",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Drive247 — Direct Booking Platform" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_META.title,
    description: SITE_META.description,
    images: ["/og.png"],
  },
  icons: {
    // Light/dark pair, as in booking/portal/admin: the mark's near-black D disappears on a dark tab strip.
    icon: [
      { url: "/favicon-light.png", media: "(prefers-color-scheme: light)", type: "image/png" },
      { url: "/favicon-dark.png", media: "(prefers-color-scheme: dark)", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png",
  },
  verification: {
    other: {
      "facebook-domain-verification": "d8r57mrtpaj0kmrw3dhhf7nmdq76pb",
    },
  },
};

const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Drive247",
  url: SITE_URL,
  logo: `${SITE_URL}/logo-light.png`,
};

const softwareLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Drive247",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description: SITE_META.description,
  offers: {
    "@type": "Offer",
    availability: "https://schema.org/InStock",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${signupDisplay.variable}`} suppressHydrationWarning>
      <head>
        <JsonLd data={organizationLd} />
        <JsonLd data={softwareLd} />
        {/* The privacy gate (lib/privacy-choices.ts) comes first: every tag below waits for it. Ad tags
            load only for a visitor who has not opted out (Do Not Sell / Global Privacy Control) and,
            in the UK/EU, has accepted cookies; PostHog only after that acceptance in the UK/EU. */}
        <script dangerouslySetInnerHTML={{ __html: privacyGateScript() }} />
        <script dangerouslySetInnerHTML={{ __html: gatedScript("ads", META_PIXEL_SCRIPT) }} />
        <script dangerouslySetInnerHTML={{ __html: gatedScript("ads", TIKTOK_PIXEL_SCRIPT) }} />
        {GOOGLE_TAG_SCRIPT && <script dangerouslySetInnerHTML={{ __html: gatedScript("ads", GOOGLE_TAG_SCRIPT) }} />}
        {/* Not inside a frame, like the pixel: the phone track's /embed screens are not page views. */}
        {POSTHOG_SCRIPT && (
          <script dangerouslySetInnerHTML={{ __html: gatedScript("analytics", `if(window.self===window.top){${POSTHOG_SCRIPT}}`) }} />
        )}
      </head>
      <body className="font-sans antialiased">
        {/* No <noscript> pixel: without scripts there is no way to ask a UK/EU visitor first, or to
            see an opt-out, so a visitor without JavaScript is not tracked at all. */}
        <AdClickCapture />
        <ThemeProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
          >
            Skip to content
          </a>
          {children}
          {/* One Book a demo dialog for every page; any link to /strategy-call opens it. */}
          <BookDemoDialog />
          {/* UK/EU visitors: asked before analytics and advertising (privacy policy, section 5). */}
          <CookieBanner />
        </ThemeProvider>
      </body>
    </html>
  );
}
