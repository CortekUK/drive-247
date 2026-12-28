// feat-024 spec 08: the password we make for a new customer login, e.g. "Kf7m-Qx3p-Rt9w".
// Easy to read and type: no 0/O, 1/l/I. Always has a capital, a small letter, a number and a
// symbol, so it passes the same rules as a password a customer picks. No imports: the eval runs it.

const UPPER = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const DIGIT = '23456789';
const ALL = UPPER + LOWER + DIGIT;

/** One character, every one as likely as the next. */
function pick(from: string): string {
  const limit = 256 - (256 % from.length);
  const byte = new Uint8Array(1);
  do crypto.getRandomValues(byte); while (byte[0] >= limit);
  return from[byte[0] % from.length];
}

export function temporaryPassword(): string {
  const group = () => pick(UPPER) + pick(LOWER) + pick(DIGIT) + pick(ALL);
  return [group(), group(), group()].join('-');
}
