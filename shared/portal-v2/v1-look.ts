// What a company still on v1 looks like on its v2 link (Ghulam, 19 Dec 2026):
// "branding of v2 … should be according to their v1".
//
// v2 wears ONE colour. v1 wears several, and not the same one everywhere: its
// portal paints buttons in the primary colour, its booking site in the accent.
// So the one colour v2 gets is the one v1 paints its buttons with, on that site.
//
// Only for a v2 link (v2-<slug>…). A company whose row says v2 chose its colour
// on v2 and keeps v2's own rule. Pure: no imports, no DOM, no env.

export type V1LookColors = {
  primary_color?: string | null;
  secondary_color?: string | null;
  accent_color?: string | null;
  light_primary_color?: string | null;
  light_secondary_color?: string | null;
  light_accent_color?: string | null;
  dark_accent_color?: string | null;
  customer_theme_mode?: string | null;
};

/** The columns the rule reads, for a server read of its own. */
export const V1_LOOK_COLUMNS =
  'primary_color, secondary_color, accent_color, light_primary_color, light_secondary_color, light_accent_color';

function hsl(hex: string | null | undefined): { hex: string; h: number; s: number; l: number } | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? '').trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return { hex: `#${match[1].toUpperCase()}`, h: h % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** Too grey, or too close to black or white, for its hue to mean anything. */
const isNeutral = (c: { s: number; l: number }) => c.s < 15 || c.l < 12 || c.l > 88;

/**
 * v1's site opens dark for most companies and then wears the DARK accent. That
 * is usually a paler shade of the light one, and the light one is right on v2's
 * white page. Where it is another colour altogether, it is the one visitors know.
 */
function siteAccent(colors: V1LookColors): string | null | undefined {
  const light = colors.light_accent_color || colors.accent_color;
  if (!String(colors.customer_theme_mode ?? '').startsWith('dark')) return light;
  const [a, b] = [hsl(light), hsl(colors.dark_accent_color)];
  if (!a || !b || isNeutral(a) || isNeutral(b)) return light;
  const apart = Math.abs(a.h - b.h);
  return Math.min(apart, 360 - apart) > 25 ? b.hex : light;
}

/**
 * The colour, or null when the company saved none that can be a button on a
 * white page (white, silver and cream cannot: v1 shows those on a dark page).
 * Those fall to the company's next colour, and to near-black when there is none.
 */
export function v1LookColor(colors: V1LookColors | null | undefined, where: 'portal' | 'site'): string | null {
  if (!colors) return null;
  const primary = colors.light_primary_color || colors.primary_color;
  const accent = where === 'site' ? siteAccent(colors) : colors.light_accent_color || colors.accent_color;
  const secondary = colors.light_secondary_color || colors.secondary_color;
  const saved = (where === 'portal' ? [primary, accent, secondary] : [accent, primary, secondary]).map(hsl).filter((c) => c !== null);
  if (saved.length === 0) return null;
  const wearable = saved.find((c) => !isNeutral(c) || c.l <= 50);
  return wearable ? wearable.hex : '#171717';
}

/** WCAG relative luminance of an HSL colour (0-360, 0-100, 0-100). */
function luminance(h: number, s: number, l: number): number {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}
const onWhite = (lum: number) => 1.05 / (lum + 0.05);

/**
 * The brand parameters of shared/portal-v2/tokens.css for that colour. A black
 * or grey brand stays black or grey, where v2's own rule would paint its
 * default indigo. A pale one gets near-black button text and deeper links.
 */
export function v1LookVars(hex: string | null | undefined): Record<string, string> | null {
  const c = hsl(hex);
  if (!c) return null;
  const [h, s, l] = isNeutral(c) ? [0, 0, Math.max(c.l, 9)] : [c.h, c.s, c.l];
  const vars: Record<string, string> = { '--brand-h': `${h}`, '--brand-s': `${s}%`, '--brand-l': `${l}%` };

  let link = l;
  while (link > 0 && onWhite(luminance(h, s, link)) < 4.5) link -= 1;
  if (link !== l) vars['--brand-link-l'] = `${link}%`;

  const darkText = '0 0% 3.9%';
  // White text down to 3:1, the line for bold button labels: v1 writes white on plain red and blue.
  const pale = (lum: number) => onWhite(lum) < 3;
  if (pale(luminance(h, s, l))) vars['--brand-fg'] = darkText;
  if (pale(luminance(h, s, 54))) vars['--brand-fg-dark'] = darkText;
  return vars;
}
