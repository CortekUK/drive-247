// feat-024 spec 08: the emails about a customer's own account (sign-in details, blocked).
//
// A plain letter (Hamza, 23 Dec 2026): just the text on white and one button in the company's colour.
// No logo, card or boxes. The company is the sender, and the owner's name and contact close it.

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
  greeting: string;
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
  const p = (inner: string) => `<p style="margin:0 0 16px;${font}font-size:15px;line-height:1.6;color:#1f1f2b;">${inner}</p>`;
  const intro = c.intro.map((line) => p(esc(line))).join('');
  const details = c.details
    ? p(c.details.map(([label, value]) => `${esc(label)}: <strong>${esc(value)}</strong>`).join('<br>'))
    : '';
  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr><td bgcolor="${color}" style="background-color:${color};border-radius:10px;"><a href="${esc(c.button.href)}" target="_blank" style="display:inline-block;padding:13px 28px;${font}font-size:15px;font-weight:600;line-height:1;color:${readableTextColor(color)};text-decoration:none;border-radius:10px;">${esc(c.button.label)}</a></td></tr></table>`
    : '';

  const who = company.ownerName ? `${company.ownerName} at ${company.name}` : company.name;
  const link = 'color:#1f1f2b;text-decoration:underline;';
  const contactHtml = [
    company.contactEmail ? `<a href="mailto:${esc(company.contactEmail)}" style="${link}">${esc(company.contactEmail)}</a>` : '',
    company.contactPhone ? `<a href="tel:${esc(company.contactPhone.replace(/[^+\d]/g, ''))}" style="${link}">${esc(company.contactPhone)}</a>` : '',
  ].filter(Boolean).join('<br>');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(company.name)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(c.preheader)}</div>
<div style="max-width:600px;padding:24px 20px;">
${p(esc(c.greeting))}${intro}${details}${button}${p(esc(c.note))}
${p(`Questions? Contact ${esc(who)}${contactHtml ? `<br>${contactHtml}` : ''}`)}
</div>
</body>
</html>`;

  const text = [
    c.greeting,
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
      greeting: `Hi ${firstName(input.name)},`,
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
      greeting: `Hi ${firstName(input.name)},`,
      intro: [
        `${company.name} has restricted your account. You can't sign in or make a booking with them for now.`,
      ],
      note: `If you have a question, or think this is a mistake, please contact ${company.name} using the details below.`,
    }),
  };
}
