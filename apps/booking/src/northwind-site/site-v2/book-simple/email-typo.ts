/** Slips people make in the big mail companies' names. */
const DOMAINS = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"];

/** Real mail companies a letter or two away from a bigger one. */
const REAL = new Set(["ymail.com", "mail.com", "email.com", "gmx.com"]);

/** "sarah@gmial.com" → "sarah@gmail.com". Null when it looks right. Only ever offered, never applied. */
export function suggestEmail(raw: string): string | null {
  const email = raw.trim();
  const at = email.lastIndexOf("@");
  if (at < 1) return null;
  const domain = email.slice(at + 1).toLowerCase();
  if (!domain.includes(".") || DOMAINS.includes(domain) || REAL.has(domain)) return null;
  const close = DOMAINS.find((known) => distance(domain, known) <= 1);
  return close ? `${email.slice(0, at)}@${close}` : null;
}

/** Letters added, dropped, changed, or swapped with the one beside them. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
