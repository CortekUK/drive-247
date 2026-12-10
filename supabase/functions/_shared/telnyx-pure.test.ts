// feat-023: unit tests for the Telnyx helpers. Run:
//   deno test --no-lock --config /dev/null supabase/functions/_shared/telnyx-pure.test.ts
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { alphaSender, formatDuration, isTerminalStatus, mapTelnyxStatus, needsAlphaSender, numberFromSipUri, sameLine, sipUser } from './telnyx-pure.ts';
import { parseParams, safeEqual, verifyTelnyxSignature } from './telnyx-webhook-auth.ts';
import { escapeXml, isAllowedRecordingUrl, normalizeE164, telnyxFnUrl } from './telnyx-client.ts';

Deno.test('delivery status mapping', () => {
  assertEquals(mapTelnyxStatus('message.finalized', 'delivered'), 'delivered');
  assertEquals(mapTelnyxStatus('message.finalized', 'delivery_failed'), 'failed');
  assertEquals(mapTelnyxStatus('message.finalized', 'sending_failed'), 'failed');
  assertEquals(mapTelnyxStatus('message.finalized', 'delivery_unconfirmed'), 'sent');
  assertEquals(mapTelnyxStatus('message.sent', 'sent'), 'sent');
  assertEquals(mapTelnyxStatus('message.sent', 'queued'), 'queued');
});

Deno.test('SIP addresses', () => {
  assertEquals(numberFromSipUri('sip:+14155550142@d247abc.sip.telnyx.com'), '+14155550142');
  assertEquals(numberFromSipUri('sip:4155550142@d247abc.sip.telnyx.com'), '+14155550142');
  assertEquals(numberFromSipUri('sip:gencredAbC@sip.telnyx.com'), null);
  assertEquals(sipUser('sip:gencredAbC@sip.telnyx.com'), 'gencredAbC');
  assertEquals(sipUser('+14155550142'), null);
});

Deno.test('loop guard and small formatters', () => {
  assert(sameLine('+1 (415) 555-0142', '4155550142'));
  assert(!sameLine('+14155550142', '+14155550143'));
  assert(!sameLine('', '+14155550142'));
  assertEquals(formatDuration(0), '0s');
  assertEquals(formatDuration(125), '2m 5s');
  assertEquals(formatDuration(120), '2m');
  assert(isTerminalStatus('no-answer') && !isTerminalStatus('in-progress'));
  assertEquals(normalizeE164('(415) 555-0142'), '+14155550142');
  assertEquals(escapeXml(`a&b<"c">`), 'a&amp;b&lt;&quot;c&quot;&gt;');
});

Deno.test('webhook URLs carry the company and its token', () => {
  const u = new URL(telnyxFnUrl('https://x.supabase.co', 'telnyx-voice', 'TID', 'TOK', { step: 'status' }));
  assertEquals(u.pathname, '/functions/v1/telnyx-voice');
  assertEquals(u.searchParams.get('tid'), 'TID');
  assertEquals(u.searchParams.get('t'), 'TOK');
  assertEquals(u.searchParams.get('step'), 'status');
});

Deno.test('recording links only from Telnyx or its storage', () => {
  assert(isAllowedRecordingUrl('https://api.telnyx.com/v2/recordings/abc.mp3'));
  assert(isAllowedRecordingUrl('https://s3.amazonaws.com/telnyx-recordings/abc.mp3?X-Amz-Signature=1'));
  assert(!isAllowedRecordingUrl('http://api.telnyx.com/x.mp3'));
  assert(!isAllowedRecordingUrl('https://evil.example.com/x.mp3'));
  assert(!isAllowedRecordingUrl('https://telnyx.com.evil.example/x.mp3'));
});

Deno.test('constant-time compare and param parsing', () => {
  assert(safeEqual('abc', 'abc'));
  assert(!safeEqual('abc', 'abd'));
  assert(!safeEqual('abc', 'abcd'));
  assertEquals(parseParams('From=%2B1415&To=sip%3Ax%40y', 'application/x-www-form-urlencoded'), { From: '+1415', To: 'sip:x@y' });
  assertEquals(parseParams('{"CallSid":"v3:1","x":2}', 'application/json'), { CallSid: 'v3:1', x: '2' });
});

Deno.test('Ed25519 signature check (Telnyx scheme: timestamp|body)', async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const pubB64 = btoa(String.fromCharCode(...rawPub));
  const body = '{"data":{"event_type":"message.received"}}';
  const now = Math.floor(Date.now() / 1000);
  const ts = String(now);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, pair.privateKey, new TextEncoder().encode(`${ts}|${body}`)));
  const sigB64 = btoa(String.fromCharCode(...sig));

  assert(await verifyTelnyxSignature(pubB64, sigB64, ts, body, now));
  assert(!(await verifyTelnyxSignature(pubB64, sigB64, ts, body + ' ', now)), 'changed body');
  assert(!(await verifyTelnyxSignature(pubB64, sigB64, ts, body, now + 301)), 'too old');
  assert(!(await verifyTelnyxSignature(pubB64, 'not-base64!!', ts, body, now)), 'garbage signature');
});

Deno.test('UK sender name', () => {
  assertEquals(alphaSender('Northwind Rentals'), 'Northwind');
  assertEquals(alphaSender('Moore Luxe Cars'), 'Moore Luxe');
  assertEquals(alphaSender('Supercalifragilistic Rentals'), 'Supercalifr');
  assertEquals(alphaSender("Bob's Car Hire"), 'Bobs Car'); // 'Bobs Car Hire' is 13
  assertEquals(alphaSender('2468'), 'Drive247');
  assertEquals(alphaSender(null), 'Drive247');
  assert(needsAlphaSender('+447376700583'));
  assert(!needsAlphaSender('+15125439684'));
});
