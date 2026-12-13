// QR code payloads (what the code encodes) for each type, shared by the UI and the server. Each builder returns
// { payload } or { error } with a plain-English message. Formats: UPI deep link (NPCI), WIFI: (ZXing / Wi-Fi
// Alliance style with backslash escapes), vCard 3.0 (RFC 2426), wa.me click-to-chat, tel: and Google's
// "write a review" link.
import { waLink } from '@aa/core';

export const QR_KINDS = ['url', 'whatsapp', 'upi', 'review', 'phone', 'vcard', 'wifi', 'text'] as const;
export type QrKind = (typeof QR_KINDS)[number];
export const QR_KIND_LABEL: Record<QrKind, string> = {
  url: 'Website link',
  whatsapp: 'WhatsApp chat',
  upi: 'UPI payment',
  review: 'Google review',
  phone: 'Phone call',
  vcard: 'Contact card (vCard)',
  wifi: 'Wi-Fi',
  text: 'Plain text'
};

export type QrFields = Record<string, string>;
export type QrResult = { payload: string; error?: undefined } | { payload?: undefined; error: string; field?: string };

const fail = (error: string, field?: string): QrResult => ({ error, field });

/** name@handle, as NPCI allows: letters, digits, dot, hyphen and underscore before @, a bank handle after. */
export const VPA_RE = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;

export function upiPayload(f: QrFields): QrResult {
  const pa = (f.vpa ?? '').trim();
  const pn = (f.payee ?? '').trim();
  if (!VPA_RE.test(pa)) return fail('Enter a UPI ID like shopname@okbank.', 'vpa');
  if (!pn) return fail('Enter the name the payer should see.', 'payee');
  const params = [`pa=${encodeURIComponent(pa)}`, `pn=${encodeURIComponent(pn.slice(0, 50))}`];
  const amt = (f.amount ?? '').trim();
  if (amt) {
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(amt) || Number(amt) <= 0 || Number(amt) > 200000) return fail('Amount: up to ₹2,00,000 with at most 2 decimals, or leave it empty.', 'amount');
    params.push(`am=${Number(amt).toFixed(2)}`);
  }
  params.push('cu=INR');
  const note = (f.note ?? '').trim();
  if (note) params.push(`tn=${encodeURIComponent(note.slice(0, 50))}`);
  return { payload: `upi://pay?${params.join('&')}` };
}

/** Wi-Fi fields escape \ ; , : and " with a backslash. */
export function wifiEscape(s: string): string {
  return s.replace(/([\\;,:"])/g, '\\$1');
}

export function wifiPayload(f: QrFields): QrResult {
  const ssid = f.ssid ?? '';
  if (!ssid.trim()) return fail('Enter the network name (SSID).', 'ssid');
  const security = f.security === 'WEP' || f.security === 'nopass' ? f.security : 'WPA';
  const pass = f.password ?? '';
  if (security !== 'nopass' && !pass) return fail('Enter the Wi-Fi password, or choose "No password".', 'password');
  if (security === 'WPA' && pass.length < 8) return fail('WPA passwords have at least 8 characters.', 'password');
  const parts = [`T:${security}`, `S:${wifiEscape(ssid)}`];
  if (security !== 'nopass') parts.push(`P:${wifiEscape(pass)}`);
  if (f.hidden === 'true') parts.push('H:true');
  return { payload: `WIFI:${parts.join(';')};;` };
}

/** vCard text values escape backslash, comma, semicolon and line breaks. */
export function vcardEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\r?\n/g, '\\n');
}

export function vcardPayload(f: QrFields): QrResult {
  const name = (f.name ?? '').trim();
  const org = (f.org ?? '').trim();
  if (!name && !org) return fail('Enter a name or a business name.', 'name');
  const phone = (f.phone ?? '').replace(/[^\d+]/g, '');
  if (f.phone && phone.replace(/\D/g, '').length < 10) return fail('Enter the phone number with the country code, e.g. +91 90000 00001.', 'phone');
  const email = (f.email ?? '').trim();
  if (email && !/^[^\s@<>"']+@[^\s@<>"']+\.[A-Za-z]{2,}$/.test(email)) return fail('Enter a valid email address.', 'email');
  const url = (f.url ?? '').trim();
  if (url && !/^https?:\/\//i.test(url)) return fail('Links start with https://', 'url');
  const words = name.split(/\s+/).filter(Boolean);
  const family = words.length > 1 ? (words[words.length - 1] as string) : '';
  const given = words.length > 1 ? words.slice(0, -1).join(' ') : (words[0] ?? '');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${vcardEscape(family)};${vcardEscape(given)};;;`, `FN:${vcardEscape(name || org)}`];
  if (org) lines.push(`ORG:${vcardEscape(org)}`);
  if (f.title?.trim()) lines.push(`TITLE:${vcardEscape(f.title.trim())}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
  if (email) lines.push(`EMAIL;TYPE=INTERNET:${email}`);
  if (url) lines.push(`URL:${url}`);
  if (f.address?.trim()) lines.push(`ADR;TYPE=WORK:;;${vcardEscape(f.address.trim())};;;;`);
  lines.push('END:VCARD');
  return { payload: lines.join('\r\n') };
}

export function whatsappPayload(f: QrFields): QrResult {
  try {
    return { payload: waLink(f.phone ?? '', (f.message ?? '').trim() || undefined) };
  } catch {
    return fail('Enter the WhatsApp number with the country code, e.g. +91 90000 00001.', 'phone');
  }
}

const GOOGLE_HOSTS = /^(?:[a-z0-9-]+\.)*(?:google\.com|google\.co\.in|g\.page|goo\.gl|g\.co)$/i;

/** From a Place ID (ChIJ...) or a Google review / maps / g.page link. */
export function reviewPayload(f: QrFields): QrResult {
  const v = (f.place ?? '').trim();
  if (!v) return fail('Paste your Place ID (starts with ChIJ) or your "Ask for reviews" link.', 'place');
  if (/^[A-Za-z0-9_-]{20,300}$/.test(v)) return { payload: `https://search.google.com/local/writereview?placeid=${v}` };
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || !GOOGLE_HOSTS.test(u.hostname)) return fail('Use a link from Google (g.page, maps.app.goo.gl or google.com), or the Place ID.', 'place');
    return { payload: u.toString() };
  } catch {
    return fail('That is not a Place ID or a link.', 'place');
  }
}

export function qrPayload(kind: QrKind, f: QrFields): QrResult {
  switch (kind) {
    case 'upi':
      return upiPayload(f);
    case 'wifi':
      return wifiPayload(f);
    case 'vcard':
      return vcardPayload(f);
    case 'whatsapp':
      return whatsappPayload(f);
    case 'review':
      return reviewPayload(f);
    case 'phone': {
      const digits = (f.phone ?? '').replace(/[^\d+]/g, '');
      return digits.replace(/\D/g, '').length >= 10 ? { payload: `tel:${digits}` } : fail('Enter the phone number with the country code.', 'phone');
    }
    case 'url': {
      const u = (f.url ?? '').trim();
      return /^https?:\/\/[^\s]+\.[^\s]+/i.test(u) ? { payload: u } : fail('Enter a full link starting with https://', 'url');
    }
    default: {
      const text = f.text ?? '';
      return text.trim() ? { payload: text } : fail('Type the text to encode.', 'text');
    }
  }
}
