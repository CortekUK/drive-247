/**
 * US states for Bonzah, which wants full state names, and the pickup state read
 * from a free-text address. Copied from bonzah-create-quote (17 Dec 2026) so the
 * cover screen prices cover for the same state the real quote uses. That
 * function still has its own copy; moving it to import this one is the next step.
 */
export const STATE_NAMES: Record<string, string> = {
  'AL': 'Alabama', 'AK': 'Alaska', 'AZ': 'Arizona', 'AR': 'Arkansas', 'CA': 'California',
  'CO': 'Colorado', 'CT': 'Connecticut', 'DE': 'Delaware', 'FL': 'Florida', 'GA': 'Georgia',
  'HI': 'Hawaii', 'ID': 'Idaho', 'IL': 'Illinois', 'IN': 'Indiana', 'IA': 'Iowa',
  'KS': 'Kansas', 'KY': 'Kentucky', 'LA': 'Louisiana', 'ME': 'Maine', 'MD': 'Maryland',
  'MA': 'Massachusetts', 'MI': 'Michigan', 'MN': 'Minnesota', 'MS': 'Mississippi', 'MO': 'Missouri',
  'MT': 'Montana', 'NE': 'Nebraska', 'NV': 'Nevada', 'NH': 'New Hampshire', 'NJ': 'New Jersey',
  'NM': 'New Mexico', 'NY': 'New York', 'NC': 'North Carolina', 'ND': 'North Dakota', 'OH': 'Ohio',
  'OK': 'Oklahoma', 'OR': 'Oregon', 'PA': 'Pennsylvania', 'RI': 'Rhode Island', 'SC': 'South Carolina',
  'SD': 'South Dakota', 'TN': 'Tennessee', 'TX': 'Texas', 'UT': 'Utah', 'VT': 'Vermont',
  'VA': 'Virginia', 'WA': 'Washington', 'WV': 'West Virginia', 'WI': 'Wisconsin', 'WY': 'Wyoming',
  'DC': 'District of Columbia',
}

export function getStateName(stateCode: string): string {
  return STATE_NAMES[stateCode.toUpperCase()] || stateCode
}

const STATE_NAME_ENTRIES = Object.entries(STATE_NAMES).sort((a, b) => b[1].length - a[1].length)

export function extractStateFromAddress(addr: string | null | undefined): string | null {
  if (!addr) return null
  const s = addr.trim()
  // 1. Two-letter code immediately before a 5-digit ZIP: "LA 70003"
  const beforeZip = s.match(/\b([A-Za-z]{2})\s+\d{5}(?:-\d{4})?\b/)
  if (beforeZip && STATE_NAMES[beforeZip[1].toUpperCase()]) return beforeZip[1].toUpperCase()
  // 2. Full state name anywhere (longest-first): "Louisiana"
  const lower = s.toLowerCase()
  for (const [code, name] of STATE_NAME_ENTRIES) {
    if (new RegExp(`\\b${name.toLowerCase()}\\b`).test(lower)) return code
  }
  // 3. Trailing two-letter code after a comma: "…, LA" or "…, LA, USA"
  const trailing = s.match(/,\s*([A-Za-z]{2})\s*(?:,\s*(?:USA|United States))?\s*$/i)
  if (trailing && STATE_NAMES[trailing[1].toUpperCase()]) return trailing[1].toUpperCase()
  return null
}
