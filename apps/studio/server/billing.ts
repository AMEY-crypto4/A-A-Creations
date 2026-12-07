// Shared quote/invoice logic: line validation, tax mode, totals via @aa/core computeTotals, atomic numbering,
// snapshots and the data behind the printable A4 view.
import { DEFAULT_SAC, DOC_PREFIX, amountInWords, computeTotals, formatDocNumber, formatPaise, isPlaceholder, pricing } from '@aa/core';
import type { Business, DocType, TaxMode, Totals } from '@aa/core';
import { all, one, run } from './db.ts';
import type { AppContext } from './router.ts';
import { v } from './validate.ts';
import { loadBusiness } from './business-file.ts';
import type { ClientRow } from './routes/clients.ts';
import { GSTIN_RE, UDYAM_RE } from '../shared/constants.ts';

export const MAX_UNIT_PAISE = 1_000_000_000; // ₹1 crore per unit

export const lineShape = v.obj({
  description: v.str({ max: 300, required: true }),
  sac: v.str({ max: 8, pattern: /^\d{4,8}$/, message: 'SAC is 4 to 8 digits.' }),
  qty: v.num({ min: 0.01, max: 10000, decimals: 2 }),
  unit_paise: v.num({ min: 0, max: MAX_UNIT_PAISE, integer: true }),
  source_id: v.str({ max: 40 }),
  est_hours: v.num({ min: 0, max: 1000, decimals: 2, default: 0 })
});

export const docShape = {
  lines: v.arr(lineShape, { min: 1, max: 100 }),
  discount_percent: v.num({ min: 0, max: 100, decimals: 2, default: 0 }),
  tax_rate: v.num({ min: 0, max: 28, decimals: 2, default: 18 }),
  notes: v.str({ max: 2000, oneLine: false })
};

export interface LineInput {
  description: string;
  sac: string;
  qty: number;
  unit_paise: number;
  source_id: string;
  est_hours: number;
}

export interface LineRow extends LineInput {
  id: number;
  position: number;
}

export interface DocTotalsRow {
  subtotal: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
}

export function business(app: AppContext): Business {
  return loadBusiness(app.config.businessJsonPath);
}

/** 'none' when A&A is not GST-registered; CGST+SGST when the client is in A&A's state (or unknown); else IGST. */
export function taxModeFor(app: AppContext, clientState: string): TaxMode {
  const b = business(app);
  if (!b.legal.gstRegistered) return 'none';
  const home = b.location.region.trim().toLowerCase();
  const state = clientState.trim().toLowerCase();
  return !state || state === home ? 'cgst_sgst' : 'igst';
}

export function totalsFor(lines: LineInput[], discountPercent: number, taxMode: TaxMode, taxRate: number): Totals {
  return computeTotals({
    lines: lines.map((l) => ({ description: l.description, sac: l.sac, qty: l.qty, unitPaise: l.unit_paise })),
    discountPercent,
    taxMode,
    taxRatePercent: taxRate
  });
}

type LineTable = 'quote_lines' | 'invoice_lines';
const FK: Record<LineTable, string> = { quote_lines: 'quote_id', invoice_lines: 'invoice_id' };

export function saveLines(app: AppContext, table: LineTable, docId: number, lines: LineInput[]): void {
  const fk = FK[table];
  run(app.db, `DELETE FROM ${table} WHERE ${fk} = ?`, docId);
  lines.forEach((l, i) => {
    run(
      app.db,
      `INSERT INTO ${table} (${fk}, position, description, sac, qty, unit_paise, source_id, est_hours) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      docId,
      i + 1,
      l.description,
      l.sac,
      l.qty,
      l.unit_paise,
      l.source_id,
      l.est_hours
    );
  });
}

export function loadLines(app: AppContext, table: LineTable, docId: number): LineRow[] {
  return all<LineRow>(app.db, `SELECT id, position, description, sac, qty, unit_paise, source_id, est_hours FROM ${table} WHERE ${FK[table]} = ? ORDER BY position`, docId);
}

/** Next number in a series. Call inside the same transaction as the insert/issue (tx in db.ts). */
export function nextNumber(app: AppContext, kind: DocType): string {
  if (!app.db.isTransaction) throw new Error('nextNumber must run inside a transaction');
  const row = one<{ value: number }>(app.db, 'UPDATE counters SET value = value + 1 WHERE name = ? RETURNING value', kind);
  if (!row) throw new Error(`Counter ${kind} missing`);
  return formatDocNumber(DOC_PREFIX[kind], row.value);
}

export interface PrivateProfile {
  registered_address: string;
  bank_account_name: string;
  bank_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  upi_id: string;
  updated_at: string;
}

export function privateProfile(app: AppContext): PrivateProfile {
  return (
    one<PrivateProfile>(app.db, 'SELECT registered_address, bank_account_name, bank_name, bank_account_number, bank_ifsc, upi_id, updated_at FROM business_private WHERE id = 1') ?? {
      registered_address: '',
      bank_account_name: '',
      bank_name: '',
      bank_account_number: '',
      bank_ifsc: '',
      upi_id: '',
      updated_at: ''
    }
  );
}

export interface Seller {
  brandName: string;
  tagline: string;
  tradeName: string;
  legalName: string;
  udyamNumber: string;
  gstRegistered: boolean;
  gstin: string;
  address: string;
  city: string;
  region: string;
  email: string;
  phone: string;
  website: string;
}

const real = (s: string) => (s && !isPlaceholder(s) ? s : '');

/** Seller block for documents. Placeholders and malformed registration numbers are left out. */
export function sellerSnapshot(app: AppContext): Seller {
  const b = business(app);
  const p = privateProfile(app);
  const udyam = real(b.legal.udyamNumber);
  const gstin = real(b.legal.gstin);
  return {
    brandName: b.brand.name,
    tagline: real(b.brand.tagline),
    tradeName: real(b.legal.tradeName),
    legalName: real(b.legal.legalName),
    udyamNumber: UDYAM_RE.test(udyam) ? udyam : '',
    gstRegistered: b.legal.gstRegistered,
    gstin: b.legal.gstRegistered && GSTIN_RE.test(gstin) ? gstin : '',
    address: p.registered_address,
    city: real(b.location.city),
    region: real(b.location.region),
    email: real(b.contact.email),
    phone: real(b.contact.phoneDisplay),
    website: real(b.site.url)
  };
}

export interface BillTo {
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  gstin: string;
}

export function billToSnapshot(c: ClientRow): BillTo {
  return { business_name: c.business_name, contact_name: c.contact_name, phone: c.phone, email: c.email, city: c.city, state: c.state, gstin: c.gstin };
}

export function ownershipTerm(): string {
  // docs/DECISIONS.md P-12, same words as the site.
  return 'You own the code and content we make for you once paid in full. Third-party assets stay under their own licences.';
}

export function gstTerm(seller: Seller): string {
  return seller.gstRegistered ? 'GST is shown as a separate line.' : `No GST is charged: ${seller.tradeName || seller.brandName} is not registered for GST.`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-14" -> "14 Dec 2026" (the same style as the document header). Other input is returned as is. */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

export function quoteTerms(seller: Seller, validUntil: string): string[] {
  const t = pricing.terms;
  return [
    `Valid until ${longDate(validUntil)} (${t.quoteValidDays} days from the quote date).`,
    `Work starts after a ${t.depositPercent}% deposit. The balance is due on delivery, before final files and domain handover.`,
    ownershipTerm(),
    gstTerm(seller),
    `Not included: ${t.notIncluded.join('; ')}.`
  ];
}

export function invoiceTerms(seller: Seller, kind: string, dueDate: string | null, quoteNumber: string | null): string[] {
  const t = pricing.terms;
  const out: string[] = [];
  if (dueDate) out.push(`Payment due by ${longDate(dueDate)} (${t.invoiceDueDays} days from the invoice date).`);
  if (kind === 'deposit') out.push(`This is the ${t.depositPercent}% deposit${quoteNumber ? ` for quote ${quoteNumber}` : ''}. Work starts once it is paid.`);
  if (kind === 'balance') out.push(`Balance${quoteNumber ? ` for quote ${quoteNumber}` : ''}. Final files and domain handover follow full payment.`);
  out.push(ownershipTerm());
  out.push(gstTerm(seller));
  return out;
}

export { DEFAULT_SAC, amountInWords, formatPaise };
export type { TaxMode, Totals };
