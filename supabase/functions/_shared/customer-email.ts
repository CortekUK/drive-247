// feat-024 spec 08: the emails about a customer's own account (sign-in details, blocked).
//
// The same simple look as Drive247's account creation email (drive247-email.ts): the logo above one
// white card, a title, a line or two, one button. It is the rental company's email, so it carries
// their logo and colour, and the owner's name and contact at the bottom.

import {
  contrastRatio,
  EMAIL_FONT_STACK,
  escapeEmailHtml as esc,
  normaliseHexColor,
  readableTextColor,
} from './notification-email-layout-v2.ts';

/** Who typed the email. Staff: it counts as checked. The customer: they confirm it with a code. */
export type AccountSource = 'staff' | 'invite';

export interface EmailCompany {
  name: string;
  logoUrl: string | null;
  color: string | null;
  ownerName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
}

export interface CustomerEmail {
  subject: string;
  html: string;
  text: string;
}

interface Content {
  preheader: string;
  title: string;
  /** Plain text, one paragraph each. */
  intro: string[];
  details?: Array<[label: string, value: string]>;
  button?: { label: string; href: string };
  note: string;
}

const firstName = (name: unknown) => (typeof name === 'string' ? name.trim().split(/\s+/)[0] : '') || 'there';

function render(company: EmailCompany, c: Content): { html: string; text: string } {
  const font = `font-family:${EMAIL_FONT_STACK};`;
  const brand = normaliseHexColor(company.color);
  const color = brand && contrastRatio(brand, '#ffffff') >= 3 ? brand : '#4f46e5';
  const logo = company.logoUrl && /^https?:\/\/[^\s"'<>]+$/i.test(company.logoUrl)
    ? `<img src="${company.logoUrl}" alt="${esc(company.name)}" height="36" border="0" style="display:block;height:36px;width:auto;max-width:200px;border:0;${font}font-size:20px;font-weight:700;color:#0b0b1a;">`
    : `<span style="${font}font-size:20px;line-height:28px;font-weight:700;color:#0b0b1a;">${esc(company.name)}</span>`;
  const intro = c.intro
    .map((p) => `<p style="margin:0 0 14px;${font}font-size:15px;line-height:1.6;color:#4a4a5c;">${esc(p)}</p>`).join('');
  const details = c.details
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px;background:#f7f7fb;border:1px solid #ececf3;border-radius:12px;"><tr><td style="padding:14px 18px;">${
      c.details.map(([label, value]) =>
        `<p style="margin:4px 0 0;${font}font-size:13px;line-height:1.5;color:#7a7a8c;">${esc(label)}</p><p style="margin:0 0 6px;${font}font-size:15px;line-height:1.5;font-weight:600;color:#0b0b1a;word-break:break-word;">${esc(value)}</p>`).join('')
    }</td></tr></table>`
    : '';
  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${color}" style="background-color:${color};border-radius:10px;"><a href="${esc(c.button.href)}" target="_blank" style="display:inline-block;padding:13px 28px;${font}font-size:15px;font-weight:600;line-height:1;color:${readableTextColor(color)};text-decoration:none;border-radius:10px;">${esc(c.button.label)}</a></td></tr></table>`
    : '';

  const who = company.ownerName ? `${company.ownerName} at ${company.name}` : company.name;
  const foot = 'color:#7a7a8c;text-decoration:underline;';
  const contactHtml = [
    company.contactEmail ? `<a href="mailto:${esc(company.contactEmail)}" style="${foot}">${esc(company.contactEmail)}</a>` : '',
    company.contactPhone ? `<a href="tel:${esc(company.contactPhone.replace(/[^+\d]/g, ''))}" style="${foot}">${esc(company.contactPhone)}</a>` : '',
  ].filter(Boolean).join(' &middot; ');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(c.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f8;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
<tr><td align="center" style="padding:0 0 24px;">${logo}</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e8e8f0;border-radius:16px;padding:36px 32px;">
<h1 style="margin:0 0 14px;${font}font-size:22px;line-height:1.3;font-weight:600;color:#0b0b1a;">${esc(c.title)}</h1>
${intro}${details}${button}
<p style="margin:22px 0 0;${font}font-size:13px;line-height:1.6;color:#7a7a8c;">${esc(c.note)}</p>
</td></tr>
<tr><td align="center" style="padding:20px 0 0;${font}font-size:13px;line-height:1.7;color:#7a7a8c;">Questions? Contact ${esc(who)}${contactHtml ? `<br>${contactHtml}` : ''}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    c.title,
    ...c.intro,
    ...(c.details ? [c.details.map(([label, value]) => `${label}: ${value}`).join('\n')] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.href}`] : []),
    c.note,
    [`Questions? Contact ${who}`, company.contactEmail, company.contactPhone].filter(Boolean).join('\n'),
  ].join('\n\n');
  return { html, text };
}

/** The email with their sign-in details. `password` is null for a login they already use. */
export function accountEmail(input: {
  source: AccountSource;
  company: EmailCompany;
  name: unknown;
  email: string;
  password: string | null;
  signInUrl: string;
}): CustomerEmail {
  const { company, password } = input;
  const why = input.source === 'staff'
    ? `You have been added as a customer by ${company.name}.`
    : `Thanks for registering with ${company.name}.`;
  return {
    subject: `Your ${company.name} account`,
    ...render(company, {
      preheader: 'How to sign in to your account.',
      title: `Hi ${firstName(input.name)}, your account is ready`,
      intro: [
        `${why} Sign in to see your rentals, documents and messages.`,
        ...(password ? [] : ['You already have a login with this email, so use the password you already have. If you forgot it, or never made one, press "Forgot password?" on the sign-in page.']),
      ],
      details: password ? [['Email', input.email], ['Temporary password', password]] : [['Email', input.email]],
      button: { label: 'Sign in', href: input.signInUrl },
      note: !password
        ? 'If you were not expecting this, you can ignore this email.'
        : input.source === 'staff'
          ? 'You can change this password once you are signed in. If you were not expecting this, you can ignore this email.'
          : 'The first time you sign in, we will email you a code to confirm this address. You can change the password after that.',
    }),
  };
}

/** The email a customer gets when the company blocks them. The staff's reason is never in it. */
export function blockedEmail(input: { company: EmailCompany; name: unknown }): CustomerEmail {
  const { company } = input;
  return {
    subject: `Your ${company.name} account has been restricted`,
    ...render(company, {
      preheader: `${company.name} has restricted your account.`,
      title: 'Your account has been restricted',
      intro: [
        `Hi ${firstName(input.name)}, ${company.name} has restricted your account. You can't sign in or make a booking with them for now.`,
      ],
      note: `If you have a question, or think this is a mistake, please contact ${company.name} using the details below.`,
    }),
  };
}
