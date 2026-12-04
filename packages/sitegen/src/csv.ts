// Catalogue spreadsheet import/export. Clients keep their catalogue in Excel or Google Sheets,
// save as CSV, and Studio turns it into CatalogueItem[] with row-numbered errors.
import type { CatalogueItem } from '@aa/core';
import { csvCell, getIndustry } from '@aa/core';
import { imagePathProblem } from './paths.ts';
import { CODE_PATTERN, LIMITS } from './validate.ts';

export const CSV_COLUMNS = ['code', 'name', 'category', 'price', 'mrp', 'description', 'image', 'badge', 'in_stock'] as const;
type Column = (typeof CSV_COLUMNS)[number];
const ALIASES: Record<string, Column> = {
  'in stock': 'in_stock',
  instock: 'in_stock',
  stock: 'in_stock',
  'in-stock': 'in_stock',
  'design code': 'code',
  sku: 'code',
  title: 'name',
  photo: 'image',
  picture: 'image'
};
const MAX_CELL = 2000;
const MAX_COLUMNS = 40;

/** RFC 4180 parser: quoted fields, "" escapes, commas and newlines inside quotes, CRLF/LF/CR, BOM. */
export function parseCsvRows(text: string): { rows: string[][]; lineOfRow: number[]; error?: string } {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  const lineOfRow: number[] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;
  let quotedStartLine = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else {
        if (ch === '\n' || (ch === '\r' && src[i + 1] !== '\n')) line++;
        field += ch === '\r' ? '' : ch;
      }
      continue;
    }
    if (ch === '"' && field === '') {
      inQuotes = true;
      quotedStartLine = line;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      lineOfRow.push(rowStartLine);
      row = [];
      field = '';
      line++;
      rowStartLine = line;
    } else field += ch;
  }
  if (inQuotes) return { rows, lineOfRow, error: `Line ${quotedStartLine}: a quoted field is never closed (missing ")` };
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
    lineOfRow.push(rowStartLine);
  }
  return { rows, lineOfRow };
}

function parseMoney(raw: string): number | null | undefined {
  const s = raw.replace(/₹|rs\.?|inr|,|\s/gi, '');
  if (!s) return undefined;
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) && v <= 1e9 ? Math.round(v) : null;
}

function parseBool(raw: string): boolean | null | undefined {
  const s = raw.trim().toLowerCase();
  if (!s) return undefined;
  if (['yes', 'y', 'true', '1', 'in stock', 'available'].includes(s)) return true;
  if (['no', 'n', 'false', '0', 'out of stock', 'sold out'].includes(s)) return false;
  return null;
}

/** Undo csvCell's formula guard (a leading apostrophe before = + - @). */
function unguard(s: string): string {
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
}

export function parseCatalogueCsv(csvText: string): { items: CatalogueItem[]; errors: string[] } {
  const errors: string[] = [];
  const items: CatalogueItem[] = [];
  if (typeof csvText !== 'string' || !csvText.trim()) return { items, errors: ['The CSV file is empty'] };
  const parsed = parseCsvRows(csvText);
  if (parsed.error) errors.push(parsed.error);
  const { rows } = parsed;
  const headerIndex = rows.findIndex((r) => r.some((c) => c.trim()));
  if (headerIndex < 0) return { items, errors: ['The CSV file has no header row'] };
  const header = (rows[headerIndex] ?? []).map((h) => h.trim());
  if (header.length > MAX_COLUMNS) errors.push(`The header has ${header.length} columns (max ${MAX_COLUMNS})`);

  const colOf = new Map<Column, number>();
  const attrCols: Array<{ index: number; key: string }> = [];
  const seenHeaders = new Set<string>();
  header.forEach((h, index) => {
    const lower = h.toLowerCase().replace(/\s+/g, ' ');
    if (!lower) return;
    if (seenHeaders.has(lower)) {
      errors.push(`Column "${h}" appears twice in the header`);
      return;
    }
    seenHeaders.add(lower);
    const known = (CSV_COLUMNS as readonly string[]).includes(lower) ? (lower as Column) : ALIASES[lower];
    if (known) colOf.set(known, index);
    else if (lower.length > 40) errors.push(`Column "${h.slice(0, 40)}..." has a name longer than 40 characters`);
    else attrCols.push({ index, key: lower });
  });
  for (const required of ['code', 'name', 'category'] as const) {
    if (!colOf.has(required)) errors.push(`The header is missing the "${required}" column`);
  }
  if (attrCols.length > LIMITS.attrs) errors.push(`There are ${attrCols.length} extra attribute columns (max ${LIMITS.attrs})`);
  if (errors.length && !colOf.has('code')) return { items, errors };

  const seen = new Map<string, number>();
  let dataRows = 0;
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const cells = rows[r] ?? [];
    // Spreadsheet row number (the header is row 1), which is what Excel and Sheets show.
    const rowNo = r + 1;
    if (!cells.some((c) => c.trim())) continue;
    dataRows++;
    if (dataRows > LIMITS.items) {
      errors.push(`The file has more than ${LIMITS.items} items; rows from row ${rowNo} on were not imported`);
      break;
    }
    const at = `Row ${rowNo}`;
    const rowErrors: string[] = [];
    if (cells.length > header.length && cells.slice(header.length).some((c) => c.trim())) {
      rowErrors.push(`${at}: has more cells than the header has columns (check for an unquoted comma)`);
    }
    const get = (col: Column): string => {
      const i = colOf.get(col);
      const v = i === undefined ? '' : (cells[i] ?? '');
      if (v.length > MAX_CELL) rowErrors.push(`${at}: ${col} is longer than ${MAX_CELL} characters`);
      return unguard(v.trim());
    };
    const code = get('code');
    const name = get('name');
    const category = get('category');
    if (!code) rowErrors.push(`${at}: code is empty`);
    else if (code.length > LIMITS.code) rowErrors.push(`${at}: code "${code}" is longer than ${LIMITS.code} characters`);
    else if (!CODE_PATTERN.test(code)) rowErrors.push(`${at}: code "${code}" may only use letters, digits, - _ and .`);
    else {
      const prev = seen.get(code.toLowerCase());
      if (prev !== undefined) rowErrors.push(`${at}: code "${code}" is already used on row ${prev}`);
      else seen.set(code.toLowerCase(), rowNo);
    }
    if (!name) rowErrors.push(`${at}: name is empty`);
    else if (name.length > LIMITS.name) rowErrors.push(`${at}: name is longer than ${LIMITS.name} characters`);
    if (!category) rowErrors.push(`${at}: category is empty`);
    else if (category.length > 60) rowErrors.push(`${at}: category is longer than 60 characters`);

    const item: CatalogueItem = { code, name, category };
    const priceRaw = get('price');
    const price = parseMoney(priceRaw);
    if (price === null) rowErrors.push(`${at}: price "${priceRaw}" is not a number`);
    else if (price !== undefined) item.price = price;
    const mrpRaw = get('mrp');
    const mrp = parseMoney(mrpRaw);
    if (mrp === null) rowErrors.push(`${at}: mrp "${mrpRaw}" is not a number`);
    else if (mrp !== undefined) {
      if (item.price === undefined || mrp <= item.price) rowErrors.push(`${at}: mrp must be higher than price (or leave it empty)`);
      else item.mrp = mrp;
    }
    const description = get('description');
    if (description.length > LIMITS.longText) rowErrors.push(`${at}: description is longer than ${LIMITS.longText} characters`);
    else if (description) item.description = description;
    let image = get('image');
    if (image) {
      if (!image.includes('/')) image = `images/${image}`;
      const problem = imagePathProblem(image);
      if (problem) rowErrors.push(`${at}: image "${image}" ${problem}`);
      else item.image = image;
    }
    const badge = get('badge');
    if (badge.length > 24) rowErrors.push(`${at}: badge is longer than 24 characters`);
    else if (badge) item.badge = badge;
    const stockRaw = get('in_stock');
    const stock = parseBool(stockRaw);
    if (stock === null) rowErrors.push(`${at}: in_stock "${stockRaw}" must be yes or no`);
    else if (stock !== undefined) item.inStock = stock;
    const attrs: Record<string, string> = {};
    for (const { index, key } of attrCols.slice(0, LIMITS.attrs)) {
      const v = unguard((cells[index] ?? '').trim());
      if (!v) continue;
      if (v.length > LIMITS.shortText) rowErrors.push(`${at}: ${key} is longer than ${LIMITS.shortText} characters`);
      else attrs[key] = v;
    }
    if (Object.keys(attrs).length) item.attrs = attrs;
    if (rowErrors.length) errors.push(...rowErrors);
    else items.push(item);
  }
  if (dataRows === 0) errors.push('The CSV file has a header but no items');
  return { items, errors };
}

interface Example {
  code: string;
  name: string;
  category: string;
  price: string;
  mrp: string;
  description: string;
  image: string;
  badge: string;
  in_stock: string;
  attrs: Record<string, string>;
}

const EXAMPLES: Record<string, Example[]> = {
  jewellers: [
    { code: 'RG-101', name: 'Floral solitaire ring', category: 'Rings', price: '', mrp: '', description: 'Hand-set floral ring, light enough for daily wear', image: 'rg-101.jpg', badge: 'New', in_stock: 'yes', attrs: { metal: 'Gold', purity: '22K', weight: '3.8 g', stone: 'Cubic zirconia' } },
    { code: 'NK-201', name: 'Temple necklace', category: 'Necklaces', price: '', mrp: '', description: 'Traditional temple work with matte finish', image: 'nk-201.jpg', badge: '', in_stock: 'yes', attrs: { metal: 'Gold', purity: '22K', weight: '28.5 g', stone: '' } }
  ],
  clinics: [
    { code: 'SV-01', name: 'General consultation', category: 'Consultations', price: '500', mrp: '', description: 'Consultation with the general physician', image: '', badge: '', in_stock: '', attrs: { duration: '15 min', doctor: 'Dr. A. Example' } },
    { code: 'SV-02', name: 'ECG', category: 'Tests', price: '400', mrp: '', description: 'Resting 12-lead ECG at the clinic', image: '', badge: '', in_stock: '', attrs: { duration: '10 min', doctor: '' } }
  ],
  shops: [
    { code: 'ST-01', name: 'Toor dal 1 kg', category: 'Staples', price: '165', mrp: '180', description: 'Unpolished toor dal', image: 'st-01.jpg', badge: 'Offer', in_stock: 'yes', attrs: { size: '1 kg', colour: '' } },
    { code: 'HH-01', name: 'Steel scrub pack of 3', category: 'Household', price: '60', mrp: '', description: '', image: '', badge: '', in_stock: 'no', attrs: { size: 'Pack of 3', colour: '' } }
  ]
};

const GENERIC: Example[] = [
  { code: 'IT-001', name: 'First item', category: 'General', price: '499', mrp: '', description: 'Short description customers will read', image: 'it-001.jpg', badge: 'New', in_stock: 'yes', attrs: {} },
  { code: 'IT-002', name: 'Second item', category: 'General', price: '', mrp: '', description: '', image: '', badge: '', in_stock: 'yes', attrs: {} }
];

/** Header row + 2 example rows, ready to open in Excel or Google Sheets. */
export function catalogueCsvTemplate(industryId: string): string {
  const industry = getIndustry(industryId);
  const attributes = industry?.catalogue.attributes ?? [];
  const examples = EXAMPLES[industryId] ?? GENERIC.map((e) => ({ ...e, category: industry?.catalogue.categories[0] ?? e.category }));
  const header = [...CSV_COLUMNS, ...attributes];
  const lines = [header.map(csvCell).join(',')];
  for (const e of examples) {
    const cells = [e.code, e.name, e.category, e.price, e.mrp, e.description, e.image, e.badge, e.in_stock, ...attributes.map((a) => e.attrs[a] ?? '')];
    lines.push(cells.map(csvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

/** The current catalogue as CSV (same columns), for the handover pack. Formula-safe via csvCell. */
export function catalogueToCsv(items: CatalogueItem[], attributeOrder: string[] = []): string {
  const attrKeys = [...attributeOrder];
  for (const it of items) for (const k of Object.keys(it.attrs ?? {})) if (!attrKeys.includes(k)) attrKeys.push(k);
  const lines = [[...CSV_COLUMNS, ...attrKeys].map(csvCell).join(',')];
  for (const it of items) {
    const cells: unknown[] = [
      it.code, it.name, it.category, it.price ?? '', it.mrp ?? '', it.description ?? '', it.image ?? '', it.badge ?? '',
      it.inStock === undefined ? '' : it.inStock ? 'yes' : 'no',
      ...attrKeys.map((k) => it.attrs?.[k] ?? '')
    ];
    lines.push(cells.map(csvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
