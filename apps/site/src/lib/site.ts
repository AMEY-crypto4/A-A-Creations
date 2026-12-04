// Small helpers shared by pages and components. Every fact comes from content/*.json via @aa/core.
import {
  business,
  pricing,
  industries,
  formatINR,
  waLink,
  publicValue,
  getPackage,
  getAddon,
  getBundle,
  escapeHtml,
  isIncluded
} from '@aa/core';
import type { Addon, Bundle, Industry, PricePackage, Unit } from '@aa/core';

export { business, pricing, industries };

/** Absolute URL on the public site, from business.site.url. */
export function abs(path: string): string {
  return new URL(path, business.site.url).toString();
}

export const esc = escapeHtml;

export function inr(amount: number): string {
  return formatINR(amount);
}

const UNIT_LABELS: Record<Unit, string> = {
  'one-time': 'one-time',
  'per month': '/month',
  'per page': 'per page',
  'per round': 'per round',
  'per language': 'per language'
};

export function unitLabel(unit: Unit): string {
  return UNIT_LABELS[unit];
}

/** "₹7,999" or "From ₹34,999" as plain text (for meta descriptions, JSON-LD, WhatsApp text). */
export function priceText(amount: number, from = false, unit?: Unit): string {
  const base = `${from ? 'From ' : ''}${inr(amount)}`;
  if (!unit || unit === 'one-time') return base;
  return unit === 'per month' ? `${base}/month` : `${base} ${unitLabel(unit)}`;
}

export const contact = {
  email: business.contact.email,
  mailHref: `mailto:${business.contact.email}`,
  phoneDisplay: business.contact.phoneDisplay,
  telHref: `tel:${business.contact.phoneE164}`,
  hours: business.contact.hours,
  replyPromise: business.contact.replyPromise
};

export function waHref(message: string = business.contact.whatsappDefaultMessage): string {
  return waLink(business.contact.whatsapp, message);
}

/** Live demo sites (fictional businesses) generated into public/demos by @aa/sitegen. */
const DEMOS: Record<string, { slug: string; name: string }> = {
  jewellers: { slug: 'jeweller', name: 'Jeweller demo' },
  clinics: { slug: 'clinic', name: 'Clinic demo' },
  shops: { slug: 'shop', name: 'Shop demo' }
};

export function demoFor(industryId: string): { href: string; name: string } | null {
  const d = DEMOS[industryId];
  return d ? { href: `/demos/${d.slug}/`, name: d.name } : null;
}

export function industryHref(industry: Industry | string): string {
  const id = typeof industry === 'string' ? industry : industry.id;
  return `/industries/${id}/`;
}

export const focusIndustries = industries.filter((i) => i.focus);
export const otherIndustries = industries.filter((i) => !i.focus);

/** "2026-12-04.v1" -> "4 December 2026". */
export function noticeDate(version: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(version);
  if (!m) return version;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

export interface BundleBreakdown {
  bundle: Bundle;
  base: PricePackage;
  addons: Addon[];
  partsTotal: number;
  saving: number;
}

export function bundleBreakdown(id: string): BundleBreakdown | null {
  const bundle = getBundle(id);
  if (!bundle) return null;
  const base = getPackage(bundle.basePackage);
  if (!base) return null;
  const addons = bundle.addons.map((a) => getAddon(a)).filter((a): a is Addon => !!a);
  const partsTotal = base.price + addons.reduce((s, a) => s + a.price, 0);
  return { bundle, base, addons, partsTotal, saving: Math.max(0, partsTotal - bundle.price) };
}

/** Public legal identity lines; placeholders are dropped (publicValue). */
export function legalIdentity(): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Trade name', value: business.legal.tradeName },
    { label: 'Registered name', value: publicValue(business.legal.legalName) },
    { label: 'Business type', value: business.legal.entityType },
    { label: 'Udyam registration', value: publicValue(business.legal.udyamNumber) },
    { label: 'GSTIN', value: business.legal.gstRegistered ? publicValue(business.legal.gstin) : '' },
    { label: 'Based in', value: `${business.location.city}, ${business.location.region}, India` }
  ];
  return rows.filter((r) => r.value.trim() !== '' && !(r.label === 'Registered name' && r.value === business.legal.tradeName));
}

export const addonGroups: Array<{ id: Addon['group']; title: string; lead: string }> = [
  { id: 'website', title: 'Website add-ons', lead: 'Stack these onto a website package.' },
  { id: 'onboarding', title: 'Get found: no website needed', lead: 'Listings and profiles that get you found. Combine any of these, or start with just one.' },
  { id: 'growth', title: 'Growth services', lead: 'For businesses already online and ready to grow.' },
  { id: 'monthly', title: 'Monthly plans', lead: 'Ongoing care after launch. Cancel at the end of any paid month.' }
];

const PKG_NAMES: Record<string, string> = Object.fromEntries(pricing.packages.map((p) => [p.id, p.name]));

/** "For Starter and Growth" / "Also on its own" from an add-on's availableFor list. */
export function availabilityText(addon: Addon): string {
  const pkgs = addon.availableFor.filter((a) => a !== 'standalone').map((a) => PKG_NAMES[a] ?? a);
  const standalone = addon.availableFor.includes('standalone');
  const list = pkgs.length > 1 ? `${pkgs.slice(0, -1).join(', ')} and ${pkgs[pkgs.length - 1]}` : pkgs[0] ?? '';
  if (standalone && pkgs.length === 3) return 'With any package, or on its own';
  if (standalone && list) return `On its own, or with ${list}`;
  if (standalone) return 'On its own';
  if (pkgs.length === 3) return 'With any package';
  return `With ${list}`;
}

/** Add-ons that a package already includes (mirrors @aa/core estimate's INCLUDED map via isIncluded). */
export function includedIn(addonId: string): string[] {
  return pricing.packages.filter((p) => isIncluded(p.id, addonId)).map((p) => p.name);
}


export const currentYear = new Date().getFullYear();

export function getIndustryName(id: string): string {
  return industries.find((i) => i.id === id)?.name ?? id;
}

/** Messages that pre-fill the enquiry form when a visitor arrives from a package or bundle button. */
export function packageMessages(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const p of pricing.packages) {
    map[p.id] = `Hi, I'm interested in the ${p.name} package (${priceText(p.price, p.priceFrom)}). `;
  }
  for (const b of pricing.bundles) {
    map[b.id] = `Hi, I'm interested in the ${b.name} bundle (${priceText(b.price)}). `;
  }
  return map;
}
