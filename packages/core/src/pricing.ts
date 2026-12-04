// Quote estimator and internal margin maths, driven by content/pricing.json.
import { pricing, getPackage, getAddon } from './content.ts';
import type { Addon, PricePackage } from './types.ts';

export interface EstimateLine {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
  unit: string;
  from: boolean;
}

export interface Estimate {
  oneTime: EstimateLine[];
  monthly: EstimateLine[];
  oneTimeTotal: number;
  monthlyTotal: number;
  /** True when any line is a "from" price, so the total is a starting point. */
  isStartingPrice: boolean;
  /** Add-ons the user picked that do not apply to the chosen package (already included or not offered). */
  skipped: Array<{ id: string; reason: 'included' | 'not-available' }>;
}

/** Add-ons that a package already includes (so the estimator never charges twice). */
const INCLUDED: Record<string, string[]> = {
  starter: [],
  growth: ['basic-seo', 'gbp'],
  custom: ['basic-seo', 'gbp', 'ai-visibility', 'whatsapp-catalogue']
};

export function isIncluded(packageId: string | null, addonId: string): boolean {
  return packageId ? (INCLUDED[packageId] ?? []).includes(addonId) : false;
}

export function isAvailable(addon: Addon, packageId: string | null): boolean {
  const key = (packageId ?? 'standalone') as PricePackage['id'] | 'standalone';
  return addon.availableFor.includes(key);
}

/**
 * Builds a non-binding estimate. selection maps add-on id -> quantity.
 * packageId null means services only (no website).
 */
export function estimate(packageId: string | null, selection: Record<string, number>): Estimate {
  const oneTime: EstimateLine[] = [];
  const monthly: EstimateLine[] = [];
  const skipped: Estimate['skipped'] = [];
  let from = false;

  if (packageId) {
    const pkg = getPackage(packageId);
    if (!pkg) throw new Error(`Unknown package ${packageId}`);
    oneTime.push({ id: pkg.id, name: `${pkg.name} website`, qty: 1, unitPrice: pkg.price, total: pkg.price, unit: pkg.unit, from: pkg.priceFrom });
    from ||= pkg.priceFrom;
  }

  for (const [id, rawQty] of Object.entries(selection)) {
    const qty = Math.max(0, Math.min(99, Math.floor(rawQty)));
    if (!qty) continue;
    const addon = getAddon(id);
    if (!addon) continue;
    if (isIncluded(packageId, id)) { skipped.push({ id, reason: 'included' }); continue; }
    if (!isAvailable(addon, packageId)) { skipped.push({ id, reason: 'not-available' }); continue; }
    const line: EstimateLine = { id, name: addon.name, qty, unitPrice: addon.price, total: addon.price * qty, unit: addon.unit, from: !!addon.priceFrom };
    from ||= !!addon.priceFrom;
    (addon.unit === 'per month' ? monthly : oneTime).push(line);
  }

  return {
    oneTime,
    monthly,
    oneTimeTotal: oneTime.reduce((s, l) => s + l.total, 0),
    monthlyTotal: monthly.reduce((s, l) => s + l.total, 0),
    isStartingPrice: from,
    skipped
  };
}

export interface Margin {
  cost: number;
  profit: number;
  marginPct: number;
  minViablePrice: number;
  maxSafeDiscountPct: number;
  breakevenHours: number;
  status: 'safe' | 'ok' | 'below-floor';
}

/** Same maths as the owner's pricing workbook (Pricing & Margins sheet). */
export function margin(price: number, hours: number, costRate = pricing.internal.costRatePerHour, floor = pricing.internal.marginFloor): Margin {
  const cost = hours * costRate;
  const profit = price - cost;
  const marginPct = price > 0 ? profit / price : 0;
  const minViablePrice = cost / (1 - floor);
  const maxSafeDiscountPct = price > 0 ? Math.max(0, 1 - minViablePrice / price) : 0;
  const breakevenHours = costRate > 0 ? price / costRate : 0;
  const status = marginPct < floor ? 'below-floor' : marginPct >= 0.65 ? 'safe' : 'ok';
  return { cost, profit, marginPct, minViablePrice, maxSafeDiscountPct, breakevenHours, status };
}
