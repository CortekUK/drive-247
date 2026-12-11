import Link from "next/link";
import Image from "next/image";
import { STORIES } from "@/content/stories";
import { StartTrialLink } from "@/components/shared/start-trial-link";
import { SIGNUP_START_HREF } from "@/lib/open-signup";
import { SEO_LINKS } from "@/content/seo-pages";
import { FooterWater } from "./footer-water";
import { CookieSettingsLink } from "./cookie-settings-link";
import "./footer.css";

/* `/#...` rather than `#...`: the legal pages share this footer. */
const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "Trax", href: "/#trax" },
      { label: "Integrations", href: "/#integrations" },
      { label: "Pricing", href: "/#pricing" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Book a demo", href: "/strategy-call" },
      // Opens the signup form itself, like the hero button (StartTrialLink below).
      { label: "Start free trial", href: SIGNUP_START_HREF },
      // feat-018 (Bryan's item 3): renters search cars by zip code.
      { label: "Find a rental car", href: "/find-a-car" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Blog", href: "/#bl-title" },
      // Only while a story exists: the samples never reach the live site.
      ...(STORIES.length > 0 ? [{ label: "Customer stories", href: "/#st-title" }] : []),
      // Google Ads and SEO list, item 22: every search page is linked from the footer once published.
      ...SEO_LINKS,
    ],
  },
];

const LEGAL = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Security", href: "/security" },
  // Privacy policy, section 8: the opt-out link the policy points people to (lib/privacy-choices.ts).
  { label: "Do Not Sell or Share My Personal Information", href: "/do-not-sell" },
];

/**
 * `note` is one extra line in the bottom row, for a page that needs a statement in its footer
 * (the Turo alternative page: "Drive247 is not affiliated with Turo.").
 *
 * `trialHref` replaces "Start free trial" with that page's own tagged signup link (item 6: the
 * Turo page's footer link carries `src=turo-alt` like its buttons, and gets the ad's tags too).
 */
export function Footer({ note, trialHref }: { note?: string; trialHref?: string } = {}) {
  return (
    <footer className="ft overflow-hidden">
      <FooterWater />
      <div className="ft-top mx-auto w-full max-w-[1500px] px-5 pt-16 sm:px-10 sm:pt-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)]">
          <div>
            <Link href="/" aria-label="Drive247 home" className="ft-logo inline-block">
              {/* The footer is dark in both themes, so it always carries the logo made for dark. */}
              <Image src="/logo-dark.png" alt="Drive247" width={855} height={195} className="h-8 w-auto" />
            </Link>
            <p className="ft-muted mt-5 max-w-sm text-[15px] leading-relaxed">
              The all-in-one platform for independent car rental businesses: bookings, payments, agreements and keys.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
            {COLUMNS.map((column) => (
              <div key={column.title}>
                <h4 className="ft-head text-base font-semibold">{column.title}</h4>
                <ul className="ft-list mt-4 space-y-3">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      {link.href === SIGNUP_START_HREF && trialHref ? (
                        <a href={trialHref} data-ta-cta="" className="ft-link ft-muted text-[15px] transition-colors duration-200 ease-out">
                          {link.label}
                        </a>
                      ) : link.href === SIGNUP_START_HREF ? (
                        <StartTrialLink className="ft-link ft-muted text-[15px] transition-colors duration-200 ease-out">
                          {link.label}
                        </StartTrialLink>
                      ) : (
                        <a href={link.href} className="ft-link ft-muted text-[15px] transition-colors duration-200 ease-out">
                          {link.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="ft-muted mt-16 flex flex-wrap items-center justify-between gap-4 text-sm sm:mt-24">
          <p>
            &copy; {new Date().getFullYear()} Drive247. All rights reserved.
            {note && <span className="block sm:ml-2 sm:inline">{note}</span>}
          </p>
          <p className="ft-legal">
            {LEGAL.map((link, i) => (
              <span key={link.href}>
                {i > 0 && <span className="ft-dot"> · </span>}
                <Link href={link.href} className="transition-colors duration-200 ease-out">
                  {link.label}
                </Link>
              </span>
            ))}
            <span>
              <span className="ft-dot"> · </span>
              <CookieSettingsLink className="transition-colors duration-200 ease-out" />
            </span>
          </p>
        </div>
      </div>

      {/* SVG so `textLength` fits it edge to edge in any font: the legal pages use another. Solid, in the brand's indigo. */}
      <svg className="ft-word" viewBox="0 -8 1000 186" aria-hidden>
        <text x="4" y="176" textLength="992" lengthAdjust="spacingAndGlyphs" fontSize="240" fontWeight="800">
          DRIVE247
        </text>
      </svg>
    </footer>
  );
}
