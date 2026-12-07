// vCard (.vcf) reader for importing phone contacts and saved business cards as leads. Handles vCard 3.0 and
// 4.0 (and the 2.1 files older Android phones export): folded lines, item groups ("item1.TEL"), parameters,
// escaped text, tel: URIs and quoted-printable values. Only FN/N, ORG, TEL, EMAIL, URL and NOTE are read.

export interface VCardContact {
  name: string;
  org: string;
  phone: string;
  email: string;
  url: string;
  note: string;
}

interface Prop {
  name: string;
  params: Record<string, string[]>;
  value: string;
}

/** Unescapes vCard text: \n, \, \; and \\. */
function unescapeText(s: string): string {
  return s.replace(/\\([nN,;\\])/g, (_m, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

/** Splits on separators not escaped with a backslash. */
function splitUnescaped(s: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i] as string;
    if (ch === '\\' && i + 1 < s.length) {
      cur += ch + (s[i + 1] as string);
      i++;
    } else if (ch === sep) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function decodeQuotedPrintable(s: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i] as string;
    if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      for (const b of Buffer.from(ch, 'utf8')) bytes.push(b);
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

/** Joins folded lines (a line starting with a space or tab continues the previous one) and QP soft breaks. */
function unfold(text: string): string[] {
  const raw = text.replace(/^﻿/, '').split(/\r\n|\r|\n/);
  const lines: string[] = [];
  for (const line of raw) {
    const prev = lines.length ? (lines[lines.length - 1] as string) : null;
    if (prev !== null && /^[ \t]/.test(line)) {
      lines[lines.length - 1] = prev + line.slice(1);
    } else if (prev !== null && /QUOTED-PRINTABLE/i.test(prev.split(':', 1)[0] ?? '') && prev.endsWith('=')) {
      lines[lines.length - 1] = prev.slice(0, -1) + line;
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function parseLine(line: string): Prop | null {
  // The name/parameter part ends at the first colon that is not inside a quoted parameter value.
  let inQuote = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuote = !inQuote;
    else if (ch === ':' && !inQuote) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  let value = line.slice(colon + 1);
  const parts = head.split(';');
  const rawName = (parts.shift() ?? '').trim();
  const name = (rawName.includes('.') ? rawName.slice(rawName.lastIndexOf('.') + 1) : rawName).toUpperCase();
  const params: Record<string, string[]> = {};
  for (const p of parts) {
    const eq = p.indexOf('=');
    // vCard 2.1 allows bare parameters such as "TEL;CELL;PREF:..." meaning TYPE=CELL,PREF.
    const key = (eq < 0 ? (/^(ENCODING|CHARSET)$/i.test(p) ? p : 'TYPE') : p.slice(0, eq)).trim().toUpperCase();
    const vals = (eq < 0 ? p : p.slice(eq + 1)).replace(/"/g, '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
    params[key] = [...(params[key] ?? []), ...vals];
  }
  if ((params.ENCODING ?? []).some((e) => e === 'quoted-printable') || (params.TYPE ?? []).includes('quoted-printable')) {
    value = decodeQuotedPrintable(value);
  }
  return { name, params, value };
}

function isPreferred(p: Prop): boolean {
  return (p.params.TYPE ?? []).includes('pref') || (p.params.PREF ?? []).length > 0;
}

function pick(props: Prop[], prefer: (p: Prop) => number = () => 0): Prop | undefined {
  return [...props].sort((a, b) => prefer(b) - prefer(a))[0];
}

function cleanPhone(value: string): string {
  return value.replace(/^tel:/i, '').replace(/;.*$/, '').replace(/[^\d+()\- ]/g, '').trim();
}

function oneLine(s: string): string {
  return s.replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/** Parses every BEGIN:VCARD ... END:VCARD block. Cards without any name, organisation, phone or email are skipped. */
export function parseVCards(text: string): VCardContact[] {
  const contacts: VCardContact[] = [];
  let card: Prop[] | null = null;
  for (const line of unfold(text)) {
    if (/^BEGIN:VCARD\s*$/i.test(line)) {
      card = [];
      continue;
    }
    if (/^END:VCARD\s*$/i.test(line)) {
      if (card) {
        const c = toContact(card);
        if (c.name || c.org || c.phone || c.email) contacts.push(c);
      }
      card = null;
      continue;
    }
    if (!card) continue;
    const prop = parseLine(line);
    if (prop) card.push(prop);
  }
  return contacts;
}

function toContact(props: Prop[]): VCardContact {
  const all = (name: string) => props.filter((p) => p.name === name);
  const fn = all('FN')[0];
  let name = fn ? oneLine(unescapeText(fn.value)) : '';
  if (!name) {
    const n = all('N')[0];
    if (n) {
      const [family = '', given = '', middle = ''] = splitUnescaped(n.value, ';').map((s) => unescapeText(s).trim());
      name = [given, middle, family].filter(Boolean).join(' ');
    }
  }
  const orgProp = all('ORG')[0];
  const org = orgProp ? oneLine(unescapeText(splitUnescaped(orgProp.value, ';')[0] ?? '')) : '';
  const tel = pick(all('TEL'), (p) => (isPreferred(p) ? 2 : 0) + ((p.params.TYPE ?? []).some((t) => t === 'cell' || t === 'mobile') ? 1 : 0));
  const email = pick(all('EMAIL'), (p) => (isPreferred(p) ? 1 : 0));
  const url = all('URL')[0];
  const note = all('NOTE')
    .map((p) => unescapeText(p.value).trim())
    .filter(Boolean)
    .join('\n');
  return {
    name,
    org,
    phone: tel ? cleanPhone(tel.value) : '',
    email: email ? oneLine(unescapeText(email.value)).replace(/^mailto:/i, '').toLowerCase() : '',
    url: url ? oneLine(unescapeText(url.value)) : '',
    note
  };
}

export const VCARD_HEADERS = ['contact_name', 'business_name', 'phone', 'email', 'website', 'notes', 'source', 'tags'];

/** Contacts as CSV-like rows (header first) so they go through the normal import preview, dedupe and import. */
export function vcardRows(text: string): string[][] {
  return [VCARD_HEADERS, ...parseVCards(text).map((c) => [c.name, c.org, c.phone, c.email, c.url, c.note, 'other', 'phone-contact'])];
}

export function looksLikeVCard(text: string): boolean {
  return /^﻿?\s*BEGIN:VCARD/i.test(text);
}
