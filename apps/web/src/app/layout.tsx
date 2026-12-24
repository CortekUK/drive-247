import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import { JsonLd } from "@/components/shared/json-ld";
import { ThemeProvider } from "@/components/shared/theme-provider";
import { BookDemoDialog } from "@/components/book-demo/book-demo-dialog";
import { AdClickCapture } from "@/components/shared/ad-click-capture";
import { SITE_META, SITE_URL } from "@/lib/constants";
import { META_PIXEL_LOADER } from "@/lib/meta-pixel-snippet";
import { LIVE_SITE_CHECK, POSTHOG_SCRIPT } from "@/lib/analytics";
import { googleTagScript } from "@/lib/google-ads";
import { gatedScript, privacyGateScript } from "@/lib/privacy-choices";
import { siteVisitScript } from "@/lib/site-visit";
import { CookieBanner } from "@/components/shared/cookie-banner";
import "./globals.css";

// The Google tag (Turo alternative page brief, Neema, 7 Dec 2026): the whole site, under the same two
// rules as the pixels (not inside a frame, the live site only). Container GTM-P9GK2HJK (Neema, 11 Dec).
const GOOGLE_TAG_SCRIPT = googleTagScript(LIVE_SITE_CHECK);

// Our own visitor counter for the super admin's Ads tab (lib/site-visit.ts): analytics, so it waits
// for consent in the UK/EU like PostHog does.
const SITE_VISIT_SCRIPT = siteVisitScript(process.env.NEXT_PUBLIC_SUPABASE_URL);

// The Meta pixel is a file (/scripts/mp.js, lib/meta-pixel-snippet.ts): inline, Next.js repeated it
// as text in the page data and it showed twice in the page source (Neema, 11 Dec 2026).

// TikTok's pixel was removed on 11 Dec 2026 (Neema): no TikTok ads run yet, and the privacy policy
// does not name TikTok. It comes back with TikTok in the policy when the ads start (see git history:
// lib/tiktok-tracking.ts and this file before commit "Remove the TikTok pixel").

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
        {/* The password-reset link's token, taken off the address before any tag below can read it. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if(location.pathname==="/reset-password"&&location.hash.indexOf("token_hash=")>-1){window.__d247Reset=location.hash.slice(1);try{sessionStorage.setItem("d247-reset",window.__d247Reset)}catch(e){}history.replaceState(null,"",location.pathname)}`,
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: privacyGateScript() }} />
        <script dangerouslySetInnerHTML={{ __html: gatedScript("ads", META_PIXEL_LOADER) }} />
        {GOOGLE_TAG_SCRIPT && <script dangerouslySetInnerHTML={{ __html: gatedScript("ads", GOOGLE_TAG_SCRIPT) }} />}
        {/* Not inside a frame, like the pixel: the phone track's /embed screens are not page views. */}
        {POSTHOG_SCRIPT && (
          <script dangerouslySetInnerHTML={{ __html: gatedScript("analytics", `if(window.self===window.top){${POSTHOG_SCRIPT}}`) }} />
        )}
        {SITE_VISIT_SCRIPT && <script dangerouslySetInnerHTML={{ __html: gatedScript("analytics", SITE_VISIT_SCRIPT) }} />}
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
