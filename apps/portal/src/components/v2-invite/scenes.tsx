"use client";

/**
 * The pictures of the "Meet Drive247 V2" dialog, in the portal's illustration
 * style (illustrations-v2/scene-kit.tsx): ink lines, white cards, the accent
 * only where it matters, and the approved car. The dialog sets `--primary` to
 * Drive's own indigo, so they are in Drive's color for every company.
 *
 * Static markup from constants: nothing user-supplied is interpolated.
 */
import { MONO_PAINT, carSvg } from "@/components/illustrations-v2/car-art";
import { avatar, makeEmptyArt, pal, sparkle, stroke, tick, txt, type Pal } from "@/components/illustrations-v2/scene-kit";

const VIEW = "0 0 480 220";

/** Soft shade under what stands on the floor, in the accent so it sits in the wash. */
const shade = (cx: number, cy: number, rx: number, p: Pal) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="7" fill="${p.acc}" opacity=".13"/>`;

const car = (x: number, y: number, scale: number, id: string) => `<g transform="translate(${x} ${y}) scale(${scale})">${carSvg(MONO_PAINT, id)}</g>`;

/** The order of things: a black dot with a white number, as on the booking site's hero. */
const beat = (x: number, y: number, n: number, p: Pal) =>
  `<circle cx="${x}" cy="${y}" r="13" fill="${p.ink}" stroke="${p.card}" stroke-width="3"/>${txt(x, y + 4.5, String(n), 13, 800, p.card, "middle")}`;

const arrow = (d: string, tip: string, p: Pal) =>
  `<path d="${d}" fill="none" stroke="${p.acc}" stroke-width="2.2" stroke-dasharray="3 6" stroke-linecap="round"/>` +
  `<path d="${tip}" fill="none" stroke="${p.acc}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;

/** 1. The new portal, with the car pulling up in front of it. */
function meetArt(dark: boolean): string {
  const p = pal(dark);
  const S = stroke(p);
  const row = (y: number, on = false) =>
    (on ? `<rect x="10" y="${y - 8}" width="60" height="16" rx="8" fill="${p.soft}"/>` : "") +
    `<circle cx="21" cy="${y}" r="3.5" fill="${on ? p.acc : p.lite}"/><rect x="30" y="${y - 2.5}" width="${on ? 32 : 28}" height="5" rx="2.5" fill="${on ? p.acc : p.lite}"/>`;
  return `
 ${shade(240, 203, 190, p)}
 <g transform="translate(76 14)">
  <rect width="300" height="178" rx="16" fill="${p.card}" ${S}/>
  <path d="M80 1 V177" stroke="${p.lite}" stroke-width="1.5"/>
  <rect x="12" y="13" width="17" height="17" rx="5" fill="${p.acc}"/><rect x="35" y="18.5" width="34" height="6" rx="3" fill="${p.ink}"/>
  ${row(54, true)}${row(76)}${row(96)}${row(116)}${row(136)}
  ${txt(98, 42, "$4,990", 22, 800, p.ink)}<rect x="98" y="51" width="54" height="5" rx="2.5" fill="${p.lite}"/>
  <path d="M98 108 C 124 104, 136 94, 158 96 S 196 72, 216 74 S 252 50, 280 44 V112 H98 Z" fill="${p.soft}"/>
  <path d="M98 108 C 124 104, 136 94, 158 96 S 196 72, 216 74 S 252 50, 280 44" fill="none" stroke="${p.acc}" stroke-width="3" stroke-linecap="round"/>
  <circle cx="280" cy="44" r="5" fill="${p.acc}" stroke="${p.card}" stroke-width="2.5"/>
  <rect x="98" y="126" width="56" height="36" rx="9" fill="${p.soft}"/><rect x="107" y="136" width="26" height="5" rx="2.5" fill="${p.acc}"/><rect x="107" y="147" width="36" height="4" rx="2" fill="${p.lite}"/>
 </g>
 ${car(214, 112, 0.68, dark ? "v2iMd" : "v2iMl")}
 <g transform="translate(378 30)"><circle r="25" fill="${p.acc}" stroke="${p.card}" stroke-width="4"/>${txt(0, 6.5, "V2", 18, 800, p.onAcc, "middle")}</g>
 ${sparkle(50, 52, 10, p.acc)}${sparkle(422, 84, 7, p.acc)}${sparkle(440, 150, 5, p.mut)}${sparkle(36, 128, 6, p.mut)}`;
}

/** 2. The booking: choose, pay, and the account is simply there. */
function bookingArt(dark: boolean): string {
  const p = pal(dark);
  const S = stroke(p);
  const phone = (x: number, inside: string) =>
    `<g transform="translate(${x} 14)"><rect width="110" height="186" rx="20" fill="${p.card}" ${S}/><rect x="42" y="10" width="26" height="5" rx="2.5" fill="${p.ink}"/>${inside}</g>`;
  const field = (x: number, y: number, w: number) =>
    `<rect x="${x}" y="${y}" width="${w}" height="20" rx="7" fill="none" stroke="${p.lite}" stroke-width="1.6"/><rect x="${x + 7}" y="${y + 7.5}" width="${w - 18}" height="5" rx="2.5" fill="${p.lite}"/>`;
  return `
 ${shade(240, 206, 208, p)}
 ${phone(34, `
  <rect x="11" y="26" width="88" height="62" rx="12" fill="${p.soft}"/>
  ${car(14, 46, 0.245, dark ? "v2iBd" : "v2iBl")}
  <rect x="11" y="98" width="56" height="6" rx="3" fill="${p.ink}"/><rect x="11" y="110" width="40" height="5" rx="2.5" fill="${p.lite}"/>
  ${field(11, 123, 41)}${field(58, 123, 41)}
  <rect x="11" y="153" width="88" height="22" rx="11" fill="${p.acc}"/>${txt(55, 167.5, "Choose", 10.5, 700, p.onAcc, "middle")}`)}
 ${arrow("M154 106 H178", "M172 99 L180 106 L172 113", p)}
 ${phone(190, `
  <g transform="translate(11 28)"><rect width="88" height="54" rx="10" fill="${p.acc}"/><rect x="10" y="13" width="16" height="12" rx="3" fill="${p.onAcc}" opacity=".85"/><rect x="10" y="37" width="38" height="5" rx="2.5" fill="${p.onAcc}" opacity=".7"/><circle cx="68" cy="39.5" r="6" fill="${p.onAcc}" opacity=".9"/><circle cx="75" cy="39.5" r="6" fill="${p.onAcc}" opacity=".5"/></g>
  <rect x="11" y="95" width="30" height="5" rx="2.5" fill="${p.lite}"/><rect x="77" y="95" width="22" height="5" rx="2.5" fill="${p.lite}"/>
  <rect x="11" y="108" width="38" height="5" rx="2.5" fill="${p.lite}"/><rect x="81" y="108" width="18" height="5" rx="2.5" fill="${p.lite}"/>
  <path d="M11 122 H99" stroke="${p.lite}" stroke-width="1.5"/>${txt(11, 140, "Total", 10.5, 700, p.ink)}${txt(99, 140, "$195", 12.5, 800, p.ink, "end")}
  <rect x="11" y="153" width="88" height="22" rx="11" fill="${p.ink}"/>${txt(55, 167.5, "Pay", 10.5, 700, p.card, "middle")}`)}
 ${arrow("M310 106 H334", "M328 99 L336 106 L328 113", p)}
 <g transform="translate(346 50)">
  <rect width="104" height="112" rx="18" fill="${p.card}" ${S}/>${avatar(52, 42, 24, p)}
  <rect x="24" y="77" width="56" height="7" rx="3.5" fill="${p.ink}"/><rect x="32" y="91" width="40" height="5" rx="2.5" fill="${p.lite}"/>
  <g transform="translate(97 8)"><circle r="15" fill="${p.acc}" stroke="${p.card}" stroke-width="3.5"/>${tick(-6, 0, p.onAcc, 2.8)}</g>
 </g>
 ${beat(38, 22, 1, p)}${beat(194, 22, 2, p)}
 ${sparkle(400, 26, 8, p.acc)}${sparkle(458, 182, 6, p.mut)}`;
}

/** 3. The Feedback button at the top of V2, and the words reaching us. */
function feedbackArt(dark: boolean): string {
  const p = pal(dark);
  const S = stroke(p);
  const star = (x: number) =>
    `<path transform="translate(${x} 0)" d="M0 -8 L2.4 -2.6 L8 -2.1 L3.7 1.8 L5 7.4 L0 4.4 L-5 7.4 L-3.7 1.8 L-8 -2.1 L-2.4 -2.6 Z" fill="${p.onAcc}"/>`;
  return `
 ${shade(240, 206, 196, p)}
 <g transform="translate(44 18)">
  <rect width="340" height="142" rx="16" fill="${p.card}" ${S}/>
  <path d="M1 44 H339" stroke="${p.lite}" stroke-width="1.5"/>
  <rect x="14" y="12" width="104" height="20" rx="10" fill="${p.soft}"/><circle cx="26" cy="22" r="4" fill="none" stroke="${p.acc}" stroke-width="1.8"/><path d="M29 25 L32 28" stroke="${p.acc}" stroke-width="1.8" stroke-linecap="round"/><rect x="38" y="19.5" width="50" height="5" rx="2.5" fill="${p.mut}" opacity=".6"/>
  <circle cx="184" cy="22" r="7" fill="${p.lite}"/>${txt(196, 26, "Help", 11, 600, p.mut)}
  <rect x="228" y="8" width="98" height="28" rx="14" fill="${p.acc}"/>
  <path d="M241 22 L255 16 L250 29 L247 24 Z" fill="none" stroke="${p.onAcc}" stroke-width="1.7" stroke-linejoin="round"/>${txt(261, 26, "Feedback", 12, 700, p.onAcc)}
  <rect x="14" y="58" width="92" height="66" rx="11" fill="${p.soft}"/><rect x="26" y="72" width="42" height="6" rx="3" fill="${p.acc}"/><rect x="26" y="86" width="62" height="5" rx="2.5" fill="${p.lite}"/><rect x="26" y="98" width="50" height="5" rx="2.5" fill="${p.lite}"/>
  <rect x="118" y="58" width="46" height="66" rx="11" fill="none" stroke="${p.lite}" stroke-width="1.6"/><rect x="128" y="72" width="26" height="5" rx="2.5" fill="${p.lite}"/><rect x="128" y="84" width="20" height="5" rx="2.5" fill="${p.lite}"/>
 </g>
 <!-- pressing it -->
 <path transform="translate(330 48)" d="M0 0 L0 23 L5.8 17.4 L10 27 L14.6 25 L10.4 15.6 L18 15 Z" fill="${p.ink}" stroke="${p.card}" stroke-width="2" stroke-linejoin="round"/>
 <!-- what they write, with its stars -->
 <g><path d="M232 98 H394 Q410 98 410 114 V166 Q410 182 394 182 H262 L244 196 Q246 188 245 182 H232 Q216 182 216 166 V114 Q216 98 232 98 Z" fill="${p.acc}" stroke="${p.card}" stroke-width="4"/>
  <g transform="translate(244 122)">${[0, 21, 42, 63, 84].map(star).join("")}</g>
  <rect x="236" y="142" width="152" height="7" rx="3.5" fill="${p.onAcc}" opacity=".95"/><rect x="236" y="157" width="106" height="6" rx="3" fill="${p.onAcc}" opacity=".6"/></g>
 <g><circle cx="430" cy="172" r="27" fill="${p.card}" ${S}/>${avatar(430, 172, 23, p, "#b97a56", "#1f2040")}</g>
 ${sparkle(440, 92, 9, p.acc)}${sparkle(26, 176, 7, p.acc)}${sparkle(458, 120, 5, p.mut)}`;
}

/** 4a. Their V2 portal, small. */
function portalArt(dark: boolean): string {
  const p = pal(dark);
  return `
 <rect x="1.5" y="1.5" width="117" height="69" rx="10" fill="${p.card}" ${stroke(p)}/>
 <path d="M34 3 V69" stroke="${p.lite}" stroke-width="1.4"/><rect x="9" y="11" width="10" height="10" rx="3" fill="${p.acc}"/>
 ${[31, 42, 53].map((y, i) => `<rect x="9" y="${y}" width="${i ? 15 : 18}" height="4" rx="2" fill="${i ? p.lite : p.acc}"/>`).join("")}
 ${txt(43, 23, "$4,990", 10, 800, p.ink)}
 <path d="M43 56 C 56 54, 60 46, 72 47 S 92 34, 108 31 V60 H43 Z" fill="${p.soft}"/><path d="M43 56 C 56 54, 60 46, 72 47 S 92 34, 108 31" fill="none" stroke="${p.acc}" stroke-width="2.2" stroke-linecap="round"/>`;
}

/** 4b. Their V2 website, small. */
function websiteArt(dark: boolean): string {
  const p = pal(dark);
  return `
 <rect x="1.5" y="1.5" width="117" height="69" rx="10" fill="${p.card}" ${stroke(p)}/>
 <path d="M3 16 H117" stroke="${p.lite}" stroke-width="1.4"/>${[10, 17, 24].map((x) => `<circle cx="${x}" cy="9" r="2" fill="${p.lite}"/>`).join("")}<rect x="84" y="5" width="26" height="8" rx="4" fill="${p.acc}"/>
 <rect x="9" y="25" width="34" height="5" rx="2.5" fill="${p.ink}"/><rect x="9" y="34" width="26" height="4" rx="2" fill="${p.lite}"/><rect x="9" y="47" width="28" height="11" rx="5.5" fill="${p.acc}"/>
 <rect x="50" y="23" width="61" height="41" rx="7" fill="${p.soft}"/>${car(53, 34, 0.165, dark ? "v2iWd" : "v2iWl")}`;
}

export const MeetArt = makeEmptyArt(meetArt, VIEW);
export const BookingArt = makeEmptyArt(bookingArt, VIEW);
export const FeedbackArt = makeEmptyArt(feedbackArt, VIEW);
export const PortalArt = makeEmptyArt(portalArt, "0 0 120 72");
export const WebsiteArt = makeEmptyArt(websiteArt, "0 0 120 72");
