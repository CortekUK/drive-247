/**
 * feat-028: a customer answering an email sent from Messages.
 *
 * The email's Reply-To is msg+<chat id>.<signature>@<reply domain>. The
 * signature is an HMAC of the chat id, so nobody can make up an address that
 * drops mail into someone else's chat. Mail to that domain reaches
 * messages-inbound-email, which reads the chat id back from the address.
 *
 * No Deno or network imports here, so the evals can test it in Node.
 */

const enc = new TextEncoder();

async function sign(chatId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`messages-reply:${chatId.toLowerCase()}`)));
  return Array.from(mac.slice(0, 10), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The Reply-To address for an email sent from this chat, or null when replies are not set up. */
export async function replyAddress(chatId: string, secret: string | undefined, domain: string | undefined): Promise<string | null> {
  const d = domain?.trim().replace(/^@/, '');
  if (!secret || !d || !/^[0-9a-f-]{36}$/i.test(chatId)) return null;
  return `msg+${chatId.toLowerCase()}.${await sign(chatId, secret)}@${d}`;
}

const ADDRESS = /msg\+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{20})@/i;

/** The chat a reply belongs to, from any of its To addresses. Null when no address is ours and signed. */
export async function chatFromReply(to: string[], secret: string | undefined): Promise<string | null> {
  if (!secret) return null;
  for (const t of to) {
    const m = String(t).match(ADDRESS);
    if (!m) continue;
    const expected = await sign(m[1], secret);
    let diff = expected.length ^ m[2].length;
    for (let i = 0; i < Math.min(expected.length, m[2].length); i++) diff |= expected.charCodeAt(i) ^ m[2].toLowerCase().charCodeAt(i);
    if (diff === 0) return m[1].toLowerCase();
  }
  return null;
}

/** The plain address inside "Name <a@b.co>". */
export function plainAddress(raw: string): string {
  const m = String(raw).match(/<([^>]+)>/);
  return (m ? m[1] : String(raw)).trim().toLowerCase();
}

/** The customer's new words, without the quoted email below them. */
export function newPartOfReply(text: string): string {
  const out: string[] = [];
  for (const line of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*>/.test(line)) break;
    if (/^\s*On .+wrote:\s*$/i.test(line)) break;
    if (/^\s*On .+,\s*$/i.test(line) && out.length > 0) break; // Gmail wraps "On …, … wrote:" over two lines
    if (/^\s*-{2,}\s*Original Message\s*-{2,}/i.test(line)) break;
    if (/^\s*_{10,}\s*$/.test(line)) break; // Outlook
    if (/^\s*From:\s.+/i.test(line) && out.length > 0) break;
    if (/^\s*Sent from my /i.test(line)) break;
    out.push(line);
  }
  return out.join('\n').trim().slice(0, 4000);
}

/** Turns an HTML-only email into text. */
export function htmlToText(html: string): string {
  return String(html)
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|blockquote)>/gi, '\n')
    .replace(/<blockquote[\s\S]*$/i, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

/** The reply settings for an email sent from a chat: Reply-To (or none) and the footer line. */
export async function replySetup(chatId: string, companyName: string, env: (k: string) => string | undefined) {
  const address = await replyAddress(chatId, env('MESSAGES_REPLY_SECRET') || env('SUPABASE_SERVICE_ROLE_KEY'), env('MESSAGES_REPLY_DOMAIN'));
  return {
    replyTo: address,
    footer: address
      ? `This message was sent from ${companyName}. You can reply to this email.`
      : `This message was sent from ${companyName}. Please do not reply directly to this email.`,
  };
}
