/**
 * feat-023: pictures and files a customer texts in (MMS).
 *
 * Telnyx sends links that stop working after a while, so each file is copied
 * into the private `chat-attachments` bucket and rides on the message as
 * `metadata.attachments`, the same shape the portal's own uploads use.
 */

// deno-lint-ignore no-explicit-any
type Db = any;

export interface InboundMedia { url: string; content_type?: string | null }
export interface StoredAttachment { name: string; path: string; size: number; mime: string }

const MAX_BYTES = 10 * 1024 * 1024; // the bucket's own limit
const MAX_FILES = 10;
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/heic': 'heic', 'application/pdf': 'pdf',
};

export function mediaOf(payload: { media?: unknown }): InboundMedia[] {
  const list = Array.isArray(payload?.media) ? payload.media : [];
  return list.filter((m) => typeof m?.url === 'string' && m.url).slice(0, MAX_FILES);
}

/** What the chat, the list and the notification say when a picture has no words. */
export function mediaCaption(media: InboundMedia[]): string {
  if (!media.length) return '';
  const pictures = media.every((m) => String(m.content_type ?? '').startsWith('image/'));
  if (media.length === 1) return pictures ? 'Sent a picture' : 'Sent a file';
  return pictures ? `Sent ${media.length} pictures` : `Sent ${media.length} files`;
}

/** Only an ordinary https web address: never an IP, a port or an internal name. */
function isPublicHttps(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.port && !u.username && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)
      && !/\.(internal|local|localhost)$/i.test(u.hostname);
  } catch (_) {
    return false;
  }
}

async function readCapped(res: Response): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES || !res.body) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of res.body) {
    size += part.length;
    if (size > MAX_BYTES) return null;
    parts.push(part);
  }
  const out = new Uint8Array(new ArrayBuffer(size));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** Copies the files in. `missing` counts those that could not be kept. */
export async function storeInboundMedia(
  db: Db,
  folder: string,
  media: InboundMedia[],
): Promise<{ attachments: StoredAttachment[]; missing: number }> {
  const attachments: StoredAttachment[] = [];
  let missing = 0;
  for (const [i, item] of media.entries()) {
    try {
      if (!isPublicHttps(item.url)) throw new Error('not a public https address');
      let res = await fetch(item.url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
      const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (next) {
        await res.body?.cancel();
        const target = new URL(next, item.url).toString();
        if (!isPublicHttps(target)) throw new Error('redirected to a non-public address');
        res = await fetch(target, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      }
      if (!res.ok) throw new Error(`answered ${res.status}`);
      const mime = String(item.content_type || res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!EXT[mime]) throw new Error(`type ${mime || 'unknown'} is not kept`);
      const bytes = await readCapped(res);
      if (!bytes) throw new Error('larger than 10MB');
      const name = `${mime.startsWith('image/') ? 'picture' : 'file'}-${i + 1}.${EXT[mime]}`;
      const path = `${folder}/${crypto.randomUUID()}-${name}`;
      const { error } = await db.storage.from('chat-attachments').upload(path, bytes, { contentType: mime, upsert: false });
      if (error) throw new Error(error.message);
      attachments.push({ name, path, size: bytes.length, mime });
    } catch (e) {
      missing++;
      console.error('[inbound-media] file not kept:', e instanceof Error ? e.message : e);
    }
  }
  return { attachments, missing };
}
