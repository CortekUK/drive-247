/**
 * The small drawings in "What you get": one quiet scene per feature, flat, in the brand indigo
 * with hairline white surfaces. No car photos, no Turo colours: Turo trips are a plain ink outline,
 * as in the rest of the page. Every drawing shares one 160 x 100 frame; the classes are styled in
 * turo-alternative.css under .ta-art.
 */

export type FeatureArtName =
  | "site"
  | "payouts"
  | "esign"
  | "id"
  | "insurance"
  | "lockbox"
  | "calendar"
  | "messages"
  | "insights"
  | "trax";

const SCENES: Record<FeatureArtName, React.ReactNode> = {
  /* A booking site in a browser: address bar, hero with a book button, three car cards. */
  site: (
    <>
      <rect className="w" x="20" y="10" width="120" height="80" rx="8" />
      <circle className="ln" cx="30" cy="20" r="2.5" />
      <circle className="ln" cx="38" cy="20" r="2.5" />
      <circle className="ln" cx="46" cy="20" r="2.5" />
      <rect className="p1" x="58" y="16" width="66" height="8" rx="4" />
      <rect className="p" x="28" y="32" width="104" height="28" rx="5" />
      <rect className="wl" x="35" y="39" width="42" height="5" rx="2.5" />
      <rect className="wl" x="35" y="48" width="26" height="4" rx="2" />
      <rect className="wf" x="106" y="42" width="20" height="9" rx="4.5" />
      <rect className="p1" x="28" y="66" width="32" height="17" rx="4" />
      <rect className="p1" x="64" y="66" width="32" height="17" rx="4" />
      <rect className="p1" x="100" y="66" width="32" height="17" rx="4" />
    </>
  ),
  /* A card payment and the payout it becomes, checked. */
  payouts: (
    <>
      <rect className="p" x="22" y="18" width="78" height="50" rx="7" />
      <rect className="wl" x="31" y="28" width="13" height="10" rx="2" />
      <rect className="wl" x="31" y="54" width="40" height="4" rx="2" />
      <rect className="w" x="80" y="40" width="60" height="46" rx="7" />
      <circle className="p" cx="96" cy="56" r="7.5" />
      <path className="sw" d="M92.5 56.2l2.4 2.4 4.6-5" />
      <rect className="ln" x="109" y="51" width="22" height="4" rx="2" />
      <rect className="ln" x="109" y="58" width="14" height="4" rx="2" />
      <rect className="p1" x="88" y="72" width="44" height="6" rx="3" />
    </>
  ),
  /* An agreement with its signature, checked. */
  esign: (
    <>
      <rect className="w" x="44" y="8" width="70" height="86" rx="6" />
      <rect className="ln" x="54" y="20" width="40" height="4" rx="2" />
      <rect className="ln" x="54" y="29" width="50" height="4" rx="2" />
      <rect className="ln" x="54" y="38" width="44" height="4" rx="2" />
      <rect className="ln" x="54" y="47" width="34" height="4" rx="2" />
      <path className="sp" d="M56 72c4-10 8-11 8-3s-2 8 2 2 6-8 8-2 3 4 6 0 5-4 8-1" />
      <rect className="p1" x="54" y="79" width="50" height="2" rx="1" />
      <circle className="p" cx="114" cy="18" r="10" />
      <path className="sw" d="M109.6 18.2l3 3 5.6-6.2" />
    </>
  ),
  /* A license and a selfie that match. */
  id: (
    <>
      <rect className="w" x="16" y="22" width="88" height="56" rx="7" />
      <rect className="p1" x="25" y="31" width="25" height="31" rx="4" />
      <circle className="p2" cx="37.5" cy="42" r="6" />
      <path className="p2" d="M28.5 62c1.4-7.5 16.6-7.5 18 0z" />
      <rect className="ln" x="58" y="35" width="36" height="4" rx="2" />
      <rect className="ln" x="58" y="44" width="26" height="4" rx="2" />
      <rect className="ln" x="58" y="53" width="31" height="4" rx="2" />
      <rect className="p1" x="25" y="67" width="69" height="4" rx="2" />
      <circle className="w" cx="120" cy="56" r="22" />
      <circle className="p2" cx="120" cy="50" r="7" />
      <path className="p2" d="M108 72c2-10 22-10 24 0z" />
      <circle className="p" cx="137" cy="38" r="8" />
      <path className="sw" d="M133.4 38.2l2.5 2.5 4.6-5" />
    </>
  ),
  /* A policy and its shield. */
  insurance: (
    <>
      <rect className="w" x="30" y="18" width="60" height="72" rx="6" />
      <rect className="ln" x="39" y="30" width="34" height="4" rx="2" />
      <rect className="ln" x="39" y="39" width="40" height="4" rx="2" />
      <rect className="ln" x="39" y="48" width="28" height="4" rx="2" />
      <rect className="ln" x="39" y="57" width="22" height="4" rx="2" />
      <path className="p" d="M110 14l26 9v20c0 17-11 28-26 34-15-6-26-17-26-34V23z" />
      <path className="sw sw-lg" d="M99 45.5l7 7 14-15" />
    </>
  ),
  /* A lockbox with its keypad, and the key. */
  lockbox: (
    <>
      <rect className="w" x="28" y="12" width="64" height="78" rx="10" />
      <rect className="p1" x="38" y="22" width="44" height="13" rx="3" />
      <circle className="p" cx="47" cy="28.5" r="2" />
      <circle className="p" cx="55" cy="28.5" r="2" />
      <circle className="p" cx="63" cy="28.5" r="2" />
      <circle className="p" cx="71" cy="28.5" r="2" />
      {[47, 60, 73].map((y) =>
        [46, 60, 74].map((x) => <circle key={`${x}-${y}`} className={x === 60 && y === 60 ? "p" : "p1"} cx={x} cy={y} r="4.5" />),
      )}
      <circle className="sk" cx="118" cy="38" r="10" />
      <path className="sk" d="M118 48v32M118 72h8M118 63h6" />
    </>
  ),
  /* One week: Turo trips in ink outline next to direct bookings in indigo. */
  calendar: (
    <>
      <rect className="w" x="12" y="12" width="136" height="76" rx="8" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} className="ln" x={24 + i * 17.5} y="20" width="8" height="3" rx="1.5" />
      ))}
      <rect className="so" x="21" y="31" width="48" height="13" rx="4" />
      <rect className="p" x="87" y="31" width="52" height="13" rx="4" />
      <rect className="p" x="21" y="50" width="31" height="13" rx="4" />
      <rect className="so" x="64" y="50" width="75" height="13" rx="4" />
      <rect className="p" x="39" y="69" width="50" height="13" rx="4" />
      <rect className="so" x="104" y="69" width="35" height="13" rx="4" />
    </>
  ),
  /* A renter's message, your reply, and an email. */
  messages: (
    <>
      <rect className="w" x="16" y="16" width="80" height="32" rx="11" />
      <rect className="ln" x="27" y="26" width="52" height="4" rx="2" />
      <rect className="ln" x="27" y="34" width="34" height="4" rx="2" />
      <rect className="p" x="56" y="54" width="80" height="30" rx="11" />
      <rect className="wl" x="67" y="63" width="50" height="4" rx="2" />
      <rect className="wl" x="67" y="71" width="30" height="4" rx="2" />
      <rect className="w" x="106" y="12" width="38" height="28" rx="4" />
      <path className="sp sp-thin" d="M108.5 15.5l16.5 12 16.5-12" />
    </>
  ),
  /* Earnings by car, the best one in indigo. */
  insights: (
    <>
      <rect className="w" x="16" y="10" width="128" height="80" rx="8" />
      <rect className="ln" x="26" y="20" width="34" height="4" rx="2" />
      <rect className="p1" x="30" y="62" width="14" height="18" rx="3" />
      <rect className="p1" x="51" y="54" width="14" height="26" rx="3" />
      <rect className="p1" x="72" y="58" width="14" height="22" rx="3" />
      <rect className="p2" x="93" y="44" width="14" height="36" rx="3" />
      <rect className="p" x="114" y="34" width="14" height="46" rx="3" />
      <rect className="ln" x="26" y="80" width="108" height="1.5" rx="0.75" />
    </>
  ),
  /* Trax: the spark, and an answer. */
  trax: (
    <>
      <path className="p" d="M50 22c2 14 10 22 24 24-14 2-22 10-24 24-2-14-10-22-24-24 14-2 22-10 24-24z" />
      <path className="p2" d="M80 14c.9 5.5 3.5 8.1 9 9-5.5.9-8.1 3.5-9 9-.9-5.5-3.5-8.1-9-9 5.5-.9 8.1-3.5 9-9z" />
      <rect className="w" x="86" y="44" width="58" height="38" rx="11" />
      <rect className="ln" x="96" y="54" width="38" height="4" rx="2" />
      <rect className="ln" x="96" y="62" width="28" height="4" rx="2" />
      <rect className="ln" x="96" y="70" width="34" height="4" rx="2" />
    </>
  ),
};

export function FeatureArt({ name }: { name: FeatureArtName }) {
  return (
    <svg className="ta-art" viewBox="0 0 160 100" aria-hidden focusable="false">
      {SCENES[name]}
    </svg>
  );
}
