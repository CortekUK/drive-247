import { ChromeLogo } from "./chrome-logo";

/**
 * The drawings on the three "How switching works" cards. They sit on a solid indigo panel, so the
 * surfaces are white and the tints are white at low strength. Turo is a plain word and a white
 * outline, never its colours or logo. Every drawing shares one 200 x 112 frame; the classes are
 * styled in turo-alternative.css under .ta-art.
 */

export type HowArtName = "trial" | "sync" | "link";

const SCENES: Record<HowArtName, React.ReactNode> = {
  /* Your new site: the brand, two cars added, a third being added. */
  trial: (
    <>
      <rect className="wf" x="44" y="14" width="112" height="84" rx="9" />
      <circle className="ln" cx="55" cy="25" r="2.4" />
      <circle className="ln" cx="62" cy="25" r="2.4" />
      <circle className="ln" cx="69" cy="25" r="2.4" />
      <rect className="p1" x="80" y="21" width="64" height="8" rx="4" />
      <rect className="p" x="55" y="38" width="32" height="6" rx="3" />
      <rect className="ln" x="55" y="48" width="54" height="4" rx="2" />
      <rect className="p1" x="55" y="60" width="26" height="28" rx="4" />
      <rect className="p1" x="87" y="60" width="26" height="28" rx="4" />
      <rect className="pd" x="119.5" y="60.5" width="25" height="27" rx="4" />
      <path className="sp" d="M132 69v10M127 74h10" />
    </>
  ),
  /* Turo trips go through the Chrome extension into your Drive247 calendar. */
  sync: (
    <>
      <rect className="wo" x="14" y="34" width="50" height="16" rx="5" />
      <text className="wt" x="23" y="45">Turo</text>
      <rect className="wo" x="14" y="60" width="50" height="16" rx="5" />
      <text className="wt" x="23" y="71">Turo</text>
      <path className="sw" d="M70 55h10m-4-4 4 4-4 4" />
      <circle className="wf" cx="100" cy="55" r="16" />
      <ChromeLogo x="88" y="43" width="24" height="24" />
      <path className="sw" d="M120 55h10m-4-4 4 4-4 4" />
      <rect className="wf" x="136" y="22" width="52" height="66" rx="7" />
      <rect className="p1" x="136" y="22" width="52" height="12" rx="7" />
      <rect className="p1" x="136" y="28" width="52" height="6" />
      <rect className="po" x="143" y="42" width="26" height="10" rx="3" />
      <rect className="p" x="151" y="57" width="30" height="10" rx="3" />
      <rect className="po" x="143" y="72" width="38" height="10" rx="3" />
    </>
  ),
  /* You send your link; the renter books on your site. */
  link: (
    <>
      <rect className="wf" x="30" y="16" width="104" height="38" rx="12" />
      <rect className="ln" x="42" y="25" width="58" height="4" rx="2" />
      <rect className="p" x="42" y="34" width="80" height="10" rx="5" />
      <rect className="wl" x="49" y="37.5" width="46" height="3" rx="1.5" />
      <rect className="wf" x="76" y="62" width="96" height="34" rx="12" />
      <circle className="p" cx="93" cy="79" r="8" />
      <path className="sw" d="M89.2 79.2l2.6 2.6 5-5.4" />
      <rect className="ln" x="107" y="72" width="50" height="4" rx="2" />
      <rect className="ln" x="107" y="81" width="32" height="4" rx="2" />
    </>
  ),
};

export function HowArt({ name }: { name: HowArtName }) {
  return (
    <svg className="ta-art ta-art-on-accent" viewBox="0 0 200 112" aria-hidden focusable="false">
      {SCENES[name]}
    </svg>
  );
}
