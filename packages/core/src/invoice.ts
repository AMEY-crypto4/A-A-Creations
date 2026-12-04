// Quote and invoice maths. All amounts are integer paise to avoid floating-point drift.
// Discount applies before tax. GST is split CGST+SGST (same state) or IGST (other state).

export type TaxMode = 'none' | 'cgst_sgst' | 'igst';
export type DocType = 'quote' | 'invoice';

export interface LineItem {
  description: string;
  /** SAC code for services, e.g. "998314" (IT design and development services). Optional. */
  sac?: string;
  qty: number;
  /** Unit price in paise. */
  unitPaise: number;
}

export interface TotalsInput {
  lines: LineItem[];
  /** 0-100 */
  discountPercent?: number;
  taxMode: TaxMode;
  /** GST rate in percent, e.g. 18. Ignored when taxMode is 'none'. */
  taxRatePercent?: number;
}

export interface Totals {
  subtotal: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
}

export function lineTotal(line: LineItem): number {
  if (!(line.qty >= 0) || !Number.isFinite(line.qty)) throw new Error('qty must be a non-negative number');
  if (!Number.isInteger(line.unitPaise) || line.unitPaise < 0) throw new Error('unitPaise must be a non-negative integer');
  return Math.round(line.qty * line.unitPaise);
}

export function computeTotals(input: TotalsInput): Totals {
  const subtotal = input.lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const pct = Math.min(Math.max(input.discountPercent ?? 0, 0), 100);
  const discount = Math.round((subtotal * pct) / 100);
  const taxable = subtotal - discount;
  const rate = input.taxMode === 'none' ? 0 : Math.max(input.taxRatePercent ?? 18, 0);
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  if (input.taxMode === 'cgst_sgst') {
    cgst = Math.round((taxable * rate) / 200);
    sgst = cgst;
  } else if (input.taxMode === 'igst') {
    igst = Math.round((taxable * rate) / 100);
  }
  const tax = cgst + sgst + igst;
  return { subtotal, discount, taxable, cgst, sgst, igst, tax, total: taxable + tax };
}

/** Deposit share of a total, in paise (rounded to the nearest rupee). */
export function depositPaise(totalPaise: number, depositPercent: number): number {
  const raw = (totalPaise * depositPercent) / 100;
  return Math.round(raw / 100) * 100;
}

/** "AA-Q", 1 -> "AA-Q-0001". */
export function formatDocNumber(prefix: string, n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new Error('document number must be a positive integer');
  return `${prefix}-${String(n).padStart(4, '0')}`;
}

export const DOC_PREFIX: Record<DocType, string> = { quote: 'AA-Q', invoice: 'AA-INV' };

/** Default SAC for website design and development: IT design and development services. Confirm with your CA. */
export const DEFAULT_SAC = '998314';
