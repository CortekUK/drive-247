// =============================================================================
// Drive247's own emails to operators (welcome, codes, billing, onboarding call),
// in one design: a plain letter (Ghulam, 21 Dec 2026: "format every email like a
// normal, professional email"). The logo, a short line in our colour, the text
// down the left, one button and a small footer. No grey page, no card, no boxes.
//
// A dark palette for mail apps that honour `prefers-color-scheme` (and
// Outlook.com's `[data-ogsc]`), and inline light styles as the default because
// some clients strip <style>. Table layout, no flex/grid, no gradients or
// shadows, so Gmail and Outlook draw it as built.
//
// A company's own sign-in emails (custom-auth-email) use the same letter with
// the company's logo and colour: `EmailBrand`.
//
// Every value put in here is HTML already: callers escape what users typed with
// `escapeHtml` below.
// =============================================================================

const LOGO_LIGHT = "https://www.drive-247.com/logo-light.png";
const LOGO_DARK = "https://www.drive-247.com/logo-dark.png";
const FONT = "'DM Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const ACCENT = "#4f46e5";
export const SUPPORT_EMAIL = "support@drive-247.com";

/**
 * Who Drive247's own emails come from. Not noreply@: these emails invite a
 * reply, and replies must reach a person.
 */
export const DRIVE247_SENDER = { from: SUPPORT_EMAIL, fromName: "Drive247", replyTo: SUPPORT_EMAIL } as const;

/**
 * When a mail app blocks images (Outlook does until the sender is trusted) the
 * alt text is drawn instead, so it is styled to read as the wordmark rather
 * than as a broken image.
 */
const logoAltStyle = (color: string) => `font-family:${FONT};font-size:22px;line-height:28px;font-weight:700;color:${color};`;

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface Drive247Email {
  /** Inbox preview line, plain text. */
  preheader: string;
  /** Small coloured line above the title. */
  eyebrow?: string;
  title?: string;
  /** Paragraphs under the title (HTML). */
  intro?: string[];
  /** A ready-made block of body HTML (with inline styles), after the intro. */
  bodyHtml?: string;
  /** A one-time code, in large digits after the intro and body. */
  code?: string;
  /** The main button. */
  cta?: { label: string; href: string };
  /** A second link, on its own line under the button. */
  secondaryCta?: { label: string; href: string };
  /** A short closing part after the steps (title + HTML text + optional link). */
  callout?: { title: string; text: string; link?: { label: string; href: string } };
  /** A list of label / value rows (values are HTML). */
  details?: { heading?: string; rows: Array<{ label: string; value: string }> };
  /** A numbered "what next" list (HTML items). */
  steps?: { heading: string; items: string[] };
  /** Small print at the end (HTML). */
  note?: string;
  /** Paragraphs after the button, such as "Thanks, Bryan". */
  outro?: string[];
}

/** Whose email it is, when it is not Drive247's own. Every value is HTML already. */
export interface EmailBrand {
  name: string;
  logoUrl: string | null;
  /** The company's colour, for the button, the short line and the code. */
  color: string;
  contactEmail: string;
}

/** White or near-black, whichever can be read on this colour (a company may pick a pale one). */
function inkOn(color: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return "#ffffff";
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#0b0b1a" : "#ffffff";
}

const DARK_RULES: Array<[string, string]> = [
  [".d-page", "background:#0e0e16"],
  [".d-ink", "color:#ededf3"],
  [".d-body", "color:#c9c9d6"],
  [".d-muted", "color:#8a8aa0"],
  [".d-link", "color:#a5b4fc"],
  [".d-rule", "border-color:#262633"],
  [".l-logo", "display:none"],
];
const DARK_LOGO = ".d-logo { display:block !important; max-height:none !important; overflow:visible !important; }";

/** The email. `brand` is a rental company's; without it the email is Drive247's. */
export function renderDrive247Email(e: Drive247Email, brand?: EmailBrand): string {
  const accent = brand?.color ?? ACCENT;
  // A company's logo is drawn for a light page, so its emails stay light.
  const scheme = brand ? "light" : "light dark";
  const linkClass = brand ? "" : 'class="d-link" ';

  const p = (html: string, extra = "", cls = "d-body") =>
    `<p class="${cls}" style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.6;color:#2b2b38;${extra}">${html}</p>`;
  const heading = (html: string) => `<strong class="d-ink" style="color:#0b0b1a;">${html}</strong>`;
  const link = (l: { label: string; href: string }) =>
    `<a href="${l.href}" ${linkClass}style="color:${brand ? "#0b0b1a" : ACCENT};font-weight:600;text-decoration:${brand ? "underline" : "none"};">${l.label} &rarr;</a>`;

  const code = e.code
    ? `<p class="d-link" style="margin:6px 0 18px;font-family:${FONT};font-size:34px;line-height:1.2;font-weight:700;letter-spacing:6px;white-space:nowrap;color:${brand ? "#0b0b1a" : ACCENT};">${e.code}</p>`
    : "";

  const cta = e.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px;">
        <tr><td bgcolor="${accent}" style="background-color:${accent};border-radius:8px;">
          <a href="${e.cta.href}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:15px;font-weight:600;line-height:1.2;color:${inkOn(accent)};text-decoration:none;border-radius:8px;">${e.cta.label}</a>
        </td></tr>
      </table>`
    : "";
  const second = e.secondaryCta ? p(link(e.secondaryCta)) : "";

  const details = e.details
    ? `${e.details.heading ? p(heading(e.details.heading), "margin-top:6px;") : ""}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">
        ${e.details.rows
          .map(
            (r) => `<tr>
          <td class="d-muted" style="padding:3px 18px 3px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:#6b6b7d;vertical-align:top;${r.label.length <= 20 ? "white-space:nowrap;" : ""}">${r.label}</td>
          <td class="d-ink" style="padding:3px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:#0b0b1a;vertical-align:top;${/\S{24}/.test(r.value.replace(/<[^>]*>/g, " ")) ? "word-break:break-word;overflow-wrap:anywhere;" : ""}">${r.value}</td>
        </tr>`,
          )
          .join("")}
      </table>`
    : "";

  const steps = e.steps
    ? `${p(heading(e.steps.heading), "margin-top:22px;margin-bottom:8px;")}
      <ol class="d-body" style="margin:0 0 18px;padding-left:22px;font-family:${FONT};font-size:15px;line-height:1.6;color:#2b2b38;">
        ${e.steps.items.map((i) => `<li style="margin:0 0 6px;">${i}</li>`).join("")}
      </ol>`
    : "";

  const callout = e.callout
    ? p(`${heading(e.callout.title)}<br>${e.callout.text}${e.callout.link ? `<br>${link(e.callout.link)}` : ""}`, "margin-top:22px;")
    : "";

  const logo = brand
    ? brand.logoUrl
      ? `<img src="${brand.logoUrl}" alt="${brand.name}" style="display:block;border:0;max-height:44px;max-width:180px;height:auto;width:auto;${logoAltStyle("#0b0b1a")}">`
      : `<p style="margin:0;${logoAltStyle("#0b0b1a")}">${brand.name}</p>`
    : `<img class="l-logo" src="${LOGO_LIGHT}" width="112" height="25" alt="Drive247" style="display:block;border:0;width:112px;height:auto;${logoAltStyle(ACCENT)}">
            <img class="d-logo" src="${LOGO_DARK}" width="112" height="25" alt="Drive247" style="border:0;width:112px;height:auto;${logoAltStyle(ACCENT)}">`;

  const small = "color:#6b6b7d;text-decoration:none;";
  const footer = brand
    ? `${brand.name} · <a href="mailto:${brand.contactEmail}" style="${small}">${brand.contactEmail}</a>`
    : `Drive247 · <a href="https://www.drive-247.com" class="d-muted" style="${small}">drive-247.com</a> · <a href="mailto:${SUPPORT_EMAIL}" class="d-muted" style="${small}">${SUPPORT_EMAIL}</a>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="${scheme}">
<meta name="supported-color-schemes" content="${scheme}">
<title>${e.title ?? brand?.name ?? "Drive247"}</title>
<style>
  :root { color-scheme: ${scheme}; supported-color-schemes: ${scheme}; }
${brand ? "" : `  .d-logo { display:none; max-height:0; overflow:hidden; mso-hide:all; }
  @media (prefers-color-scheme: dark) {
${DARK_RULES.map(([sel, css]) => `    ${sel} { ${css} !important; }`).join("\n")}
    ${DARK_LOGO}
  }
${DARK_RULES.map(([sel, css]) => `  [data-ogsc] ${sel} { ${css} !important; }`).join("\n")}
  [data-ogsc] ${DARK_LOGO}
`}</style>
</head>
<body class="d-page" style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${e.preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="d-page" style="background:#ffffff;">
  <tr>
    <td align="left" style="padding:28px 24px 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
        <tr><td align="left" style="padding:0 0 10px;">${logo}</td></tr>
        <tr><td style="padding:0 0 24px;"><div style="width:40px;height:3px;line-height:3px;font-size:0;background:${accent};border-radius:2px;">&nbsp;</div></td></tr>
        <tr>
          <td style="font-family:${FONT};">
            ${e.eyebrow ? `<p ${linkClass}style="margin:0 0 6px;font-family:${FONT};font-size:13px;line-height:1.5;font-weight:600;color:${brand ? "#6b6b7d" : ACCENT};">${e.eyebrow}</p>` : ""}
            ${e.title ? `<h1 class="d-ink" style="margin:0 0 16px;font-family:${FONT};font-size:20px;line-height:1.35;font-weight:600;color:#0b0b1a;">${e.title}</h1>` : ""}
            ${(e.intro ?? []).map((x) => p(x)).join("")}
            ${e.bodyHtml ?? ""}
            ${code}
            ${cta}
            ${second}
            ${(e.outro ?? []).map((x) => p(x)).join("")}
            ${details}
            ${steps}
            ${callout}
            ${e.note ? p(e.note, "margin-top:20px;font-size:14px;color:#6b6b7d;", "d-muted") : ""}
          </td>
        </tr>
        <tr>
          <td class="d-muted d-rule" style="padding:14px 0 0;border-top:1px solid #ececf3;font-family:${FONT};font-size:12px;line-height:1.7;color:#6b6b7d;">${footer}</td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

/** The lead emails' name for the same letter. */
export const renderDrive247PlainEmail = renderDrive247Email;

/** A link styled for the email body. `plain`: no Drive247 colour, for a company's own email. */
export function emailLink(href: string, text: string, plain = false): string {
  return `<a href="${href}" class="d-link" style="${plain ? "color:#0b0b1a;text-decoration:underline;" : `color:${ACCENT};text-decoration:none;`}font-weight:600;">${text}</a>`;
}
