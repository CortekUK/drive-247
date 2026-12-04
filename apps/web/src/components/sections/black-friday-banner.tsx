"use client";

import { Plus_Jakarta_Sans } from "next/font/google";

import { captureSignup } from "@/lib/analytics";
import { openSignup } from "@/lib/open-signup";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["500", "600"], display: "swap" });

/**
 * The thin offer bar across the top of drive-247.com (desktop and phone).
 * Rendered by the landing page only while a campaign is on, so it goes by
 * itself at the campaign's end (lib/campaign.ts). Neema's brief: indigo
 * #5B3DF5, white text, Plus Jakarta Sans; no timer, no exclamation marks, no red.
 * It sits in the flow above the page, so it pushes the hero down and never
 * covers the headline or the signup button.
 *
 * Go-live checks, 4 Dec (item 2): the bar no longer carries its own "Start free
 * trial" button — on a phone that sat right above the header's identical one.
 * The whole bar is the link instead; the arrow says it can be tapped.
 */

/**
 * "New Year offer: 20% off your first 3 months. Ends 31 Dec." →
 * ["New Year offer: 20% off your first 3 months.", "Ends 31 Dec"]. The arrow
 * takes the closing full stop's place and stays with the last sentence, so a
 * phone wraps to "…3 months." / "Ends 31 Dec →", never an arrow on its own line.
 */
export function offerBarWords(text: string): [string, string] {
  const words = text.trim().replace(/[.\s]+$/, "");
  const cut = words.lastIndexOf(". ");
  return cut === -1 ? ["", words] : [words.slice(0, cut + 1), words.slice(cut + 2)];
}

export function BlackFridayBanner({ text, code }: { text: string; code: string }) {
  const [lead, tail] = offerBarWords(text);
  return (
    <div className={`${jakarta.className} bg-[#5B3DF5] text-white`} role="region" aria-label="Current offer">
      <button
        type="button"
        data-testid="offer-bar"
        onClick={() => {
          captureSignup("bf_banner_clicked", { promo_code: code, offer: code });
          openSignup();
        }}
        className="group block w-full cursor-pointer px-4 py-2.5 text-center transition-colors duration-200 ease-out hover:bg-[#5235E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70 motion-reduce:transition-none"
      >
        <span className="mx-auto block max-w-7xl text-[13px] font-semibold leading-snug sm:text-sm">
          {lead ? `${lead} ` : null}
          <span className="whitespace-nowrap">
            {tail}
            {" "}
            <span
              aria-hidden
              className="inline-block transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
            >
              →
            </span>
          </span>
        </span>
      </button>
    </div>
  );
}
