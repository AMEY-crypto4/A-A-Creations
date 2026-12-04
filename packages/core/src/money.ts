// Money helpers. Store amounts as integer paise in databases; use rupees for display inputs.

const inrFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inrFormatter2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 22999 -> "₹22,999" (Indian digit grouping). */
export function formatINR(rupees: number, opts: { paise?: boolean } = {}): string {
  const f = opts.paise ? inrFormatter2 : inrFormatter;
  return `₹${f.format(rupees)}`;
}

/** Paise integer -> "₹1,23,456.50". */
export function formatPaise(paise: number): string {
  return formatINR(paise / 100, { paise: true });
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/** Approximate USD for a rupee price, rounded to the nearest dollar. */
export function inrToUsd(rupees: number, inrPerUsd: number): number {
  if (!(inrPerUsd > 0)) throw new Error('inrPerUsd must be positive');
  return Math.round(rupees / inrPerUsd);
}

export function formatUSD(dollars: number): string {
  return `$${usdFormatter.format(dollars)}`;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  const t = TENS[Math.floor(n / 10)] ?? '';
  const o = ONES[n % 10] ?? '';
  return o ? `${t}-${o}` : t;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (rest) parts.push(twoDigits(rest));
  return parts.join(' ');
}

/** Whole number -> words in the Indian system (crore, lakh, thousand). 0 -> "Zero". */
export function numberToIndianWords(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new Error('numberToIndianWords needs a non-negative integer');
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${numberToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return parts.join(' ');
}

/** Paise -> "Rupees Twenty-Two Thousand Nine Hundred Ninety-Nine and Fifty Paise Only". */
export function amountInWords(paise: number): string {
  if (!Number.isInteger(paise) || paise < 0) throw new Error('amountInWords needs non-negative integer paise');
  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  const r = `Rupees ${numberToIndianWords(rupees)}`;
  return p ? `${r} and ${twoDigits(p)} Paise Only` : `${r} Only`;
}
