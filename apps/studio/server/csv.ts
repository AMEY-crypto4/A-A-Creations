// CSV parsing (RFC 4180: quotes, doubled quotes, CRLF, BOM) and safe export through @aa/core csvCell,
// which neutralises cells that a spreadsheet would run as a formula (=, +, -, @, tab, CR).
import { csvCell } from '@aa/core';

export const CSV_MAX_ROWS = 5000;
export const CSV_MAX_CELL = 5000;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const pushCell = () => {
    row.push(cell.length > CSV_MAX_CELL ? cell.slice(0, CSV_MAX_CELL) : cell);
    cell = '';
  };
  const pushRow = () => {
    pushCell();
    if (row.some((c) => c.trim() !== '')) rows.push(row);
    row = [];
    if (rows.length > CSV_MAX_ROWS + 1) throw new Error(`CSV has more than ${CSV_MAX_ROWS} rows`);
  };
  for (; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') pushCell();
    else if (ch === '\n') pushRow();
    else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      pushRow();
    } else cell += ch;
  }
  if (cell !== '' || row.length) pushRow();
  return rows;
}

export function toCsv(rows: unknown[][]): string {
  return `${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

// ---------------------------------------------------------------------------
// Lead import formats
// ---------------------------------------------------------------------------

export const IMPORT_FIELDS = [
  'business_name',
  'contact_name',
  'phone',
  'email',
  'city',
  'industry',
  'source',
  'status',
  'notes',
  'website',
  'instagram',
  'follow_up_date',
  'consent_service',
  'consent_marketing',
  'notice_version',
  'submitted_at',
  'source_page',
  'form_name',
  'priority',
  'tags',
  'source_ref',
  'website_score',
  'whatsapp_opt_in_at',
  'do_not_contact',
  // Website data-request form only (access, erasure, withdraw-consent...): those rows are logged, not imported as leads.
  'request_type'
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export type ImportMapping = Record<ImportField, string>;
export type ImportFormat = 'generic' | 'netlify' | 'vcard';

/**
 * Generic template. The first 12 columns are the sales playbook's LEADS-TEMPLATE.csv
 * (business_name ... follow_up_date); the rest are optional Studio extras.
 */
export const GENERIC_COLUMNS = [
  'business_name',
  'contact_name',
  'phone',
  'email',
  'city',
  'industry',
  'source',
  'status',
  'notes',
  'website',
  'instagram',
  'follow_up_date',
  'priority',
  'tags',
  'source_ref',
  'website_score',
  'whatsapp_opt_in_at',
  'do_not_contact'
];

/** Other header names people use for the same fields (after normHeader). */
const GENERIC_ALIASES: Record<string, ImportField> = {
  business: 'business_name',
  company: 'business_name',
  shop_name: 'business_name',
  organisation: 'business_name',
  organization: 'business_name',
  name: 'contact_name',
  contact: 'contact_name',
  contact_person: 'contact_name',
  mobile: 'phone',
  phone_number: 'phone',
  whatsapp: 'phone',
  e_mail: 'email',
  area: 'city',
  segment: 'industry',
  category: 'industry',
  lead_source: 'source',
  stage: 'status',
  note: 'notes',
  comments: 'notes',
  message: 'notes',
  url: 'website',
  site: 'website',
  insta: 'instagram',
  follow_up: 'follow_up_date',
  next_follow_up: 'follow_up_date',
  followup: 'follow_up_date',
  place_id: 'source_ref',
  osm_id: 'source_ref',
  score: 'website_score',
  wa_consent: 'whatsapp_opt_in_at',
  whatsapp_consent: 'whatsapp_opt_in_at',
  dnc: 'do_not_contact'
};

/** Website (Netlify Forms) export columns and the lead field each one feeds. */
export const NETLIFY_MAP: Record<string, ImportField> = {
  name: 'contact_name',
  phone: 'phone',
  email: 'email',
  business: 'business_name',
  website: 'website',
  message: 'notes',
  form: 'form_name',
  consent_service: 'consent_service',
  consent_marketing: 'consent_marketing',
  notice_version: 'notice_version',
  submitted_at: 'submitted_at',
  source_page: 'source_page',
  request_type: 'request_type'
};

export function normHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function detectFormat(headers: string[]): ImportFormat {
  const h = headers.map(normHeader);
  if (h.includes('consent_service') || (h.includes('business') && h.includes('message'))) return 'netlify';
  return 'generic';
}

export function defaultMapping(format: ImportFormat, headers: string[]): ImportMapping {
  const mapping = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, ''])) as ImportMapping;
  for (const header of headers) {
    const h = normHeader(header);
    if (format === 'netlify') {
      const target = NETLIFY_MAP[h];
      if (target && !mapping[target]) mapping[target] = header;
    } else if ((IMPORT_FIELDS as readonly string[]).includes(h) && !mapping[h as ImportField]) {
      mapping[h as ImportField] = header;
    }
  }
  if (format !== 'netlify') {
    for (const header of headers) {
      const target = GENERIC_ALIASES[normHeader(header)];
      if (target && !mapping[target]) mapping[target] = header;
    }
  }
  return mapping;
}

export function generateTemplate(): string {
  return toCsv([GENERIC_COLUMNS]);
}

/** "true", "yes", "on", "1", "checked" -> true; "false", "no", "off", "0", "" -> false. */
export function parseBool(value: string): boolean | null {
  const s = value.trim().toLowerCase();
  if (['true', 'yes', 'y', 'on', '1', 'checked', 'agreed'].includes(s)) return true;
  if (['false', 'no', 'n', 'off', '0', ''].includes(s)) return false;
  return null;
}
