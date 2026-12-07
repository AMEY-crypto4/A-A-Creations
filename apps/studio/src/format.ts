// Display helpers: money (integer paise), dates (stored as YYYY-MM-DD or ISO), relative follow-up labels.
import { formatPaise, rupeesToPaise } from '@aa/core';

export { formatPaise, rupeesToPaise };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-04" -> "4 Dec 2026". Empty for null. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}

/** ISO timestamp -> "4 Dec 2026, 14:05" in local time. */
export function formatDateTime(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Local date as YYYY-MM-DD. */
export function todayIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86400000;
}

/** Whole days from today to the date (negative = past). */
export function daysFrom(today: string, date: string): number {
  return Math.round(dayNumber(date) - dayNumber(today));
}

export function dueLabel(date: string | null, today: string): { text: string; tone: 'red' | 'amber' | 'muted' | 'none' } {
  if (!date) return { text: '', tone: 'none' };
  const n = daysFrom(today, date);
  if (n < 0) return { text: `${formatDate(date)} (${-n} day${n === -1 ? '' : 's'} late)`, tone: 'red' };
  if (n === 0) return { text: 'Today', tone: 'amber' };
  if (n === 1) return { text: 'Tomorrow', tone: 'muted' };
  return { text: formatDate(date), tone: 'muted' };
}

/** Rupee text field value -> paise, or null when it is not a valid amount. */
export function parseRupees(text: string): number | null {
  const clean = text.replace(/[,\s₹]/g, '');
  if (!clean) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return rupeesToPaise(Number(clean));
}

/** Paise -> plain rupee string for inputs ("1234.5" -> "1234.50", whole rupees without decimals). */
export function paiseToInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export function pct(fraction: number): string {
  return `${Math.round(fraction * 1000) / 10}%`;
}

export function inr(rupees: number): string {
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(rupees))}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
