// Cleaning finder data (phones, websites) and the keys used to spot a business that is already a lead.

export interface RawResult {
  ref: string;
  name: string;
  kind: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  website: string;
  instagram: string;
  lat: number | null;
  lon: number | null;
}

/** Indian numbers to "+91 ..."; anything that does not look like a phone number becomes ''. */
export function cleanPhone(raw: string): string {
  const s = raw.trim().slice(0, 40);
  if (!s) return '';
  const d = s.replace(/\D+/g, '');
  let out: string;
  if (s.startsWith('+')) out = `+${d}`;
  else if (d.length === 10 && /^[6-9]/.test(d)) out = `+91${d}`;
  else if (d.length === 11 && d.startsWith('0')) out = `+91${d.slice(1)}`;
  else if (d.length === 12 && d.startsWith('91')) out = `+${d}`;
  else out = d;
  const digits = out.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15 || /^0+$/.test(digits)) return '';
  // "+91 98200 12345" for mobiles, "+91 2223456789" otherwise (WhatsApp only needs the digits).
  if (out.startsWith('+91') && digits.length === 12 && /^91[6-9]/.test(digits)) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return out.startsWith('+') ? `+${digits.slice(0, digits.length - 10)} ${digits.slice(-10)}`.replace(/^\+ /, '+') : digits;
}

const SOCIAL_HOSTS = /(^|\.)(instagram\.com|facebook\.com|fb\.com|wa\.me|whatsapp\.com|google\.com|goo\.gl|g\.page|youtube\.com|linkedin\.com|twitter\.com|x\.com|justdial\.com|indiamart\.com|zomato\.com|swiggy\.com|practo\.com|linktr\.ee)$/i;

/** Website from a listing. Instagram links go to instagram; other http(s) links become https-ready URLs. */
export function cleanWebsite(raw: string): { website: string; instagram: string } {
  let s = raw.trim();
  if (!s) return { website: '', instagram: '' };
  if (!/^https?:\/\//i.test(s)) {
    if (!/^[\w-]+(\.[\w-]+)+/.test(s)) return { website: '', instagram: '' };
    s = `https://${s}`;
  }
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { website: '', instagram: '' };
    if (/(^|\.)instagram\.com$/i.test(u.hostname)) return { website: '', instagram: u.href.slice(0, 200) };
    return { website: u.href.slice(0, 300), instagram: '' };
  } catch {
    return { website: '', instagram: '' };
  }
}

/** "https://www.Example.com/shop" -> "example.com"; '' for social and directory sites (shared hosts). */
export function websiteKey(url: string): string {
  if (!url) return '';
  try {
    const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '');
    return SOCIAL_HOSTS.test(host) ? '' : host;
  } catch {
    return '';
  }
}

/** Last 10 digits (same rule as phoneKey in util.ts); '' when too short to be useful. */
export function phoneMatchKey(phone: string): string {
  const d = phone.replace(/\D+/g, '');
  const k = d.length > 10 ? d.slice(-10) : d;
  return k.length >= 7 ? k : '';
}

export function nameKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|pvt|ltd|private|limited|llp)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
