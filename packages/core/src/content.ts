// Loads the single-source-of-truth JSON files in /content with types.
// Works in Node (native TS), Vite and Astro: all support JSON import attributes.
import businessJson from '../../../content/business.json' with { type: 'json' };
import pricingJson from '../../../content/pricing.json' with { type: 'json' };
import industriesJson from '../../../content/industries.json' with { type: 'json' };
import type { Business, Pricing, Industry, PricePackage, Addon, Bundle } from './types.ts';

export const business = businessJson as unknown as Business;
export const pricing = pricingJson as unknown as Pricing;
export const industries = (industriesJson as unknown as { industries: Industry[] }).industries;

/** True when a value is still an owner placeholder (TODO(real-content) ...). */
export function isPlaceholder(value: unknown): boolean {
  return typeof value === 'string' && value.trim().startsWith('TODO(real-content)');
}

/** Returns the value, or '' when it is still a placeholder. Use for anything rendered publicly. */
export function publicValue(value: string): string {
  return isPlaceholder(value) ? '' : value;
}

export function getPackage(id: string): PricePackage | undefined {
  return pricing.packages.find((p) => p.id === id);
}

export function getAddon(id: string): Addon | undefined {
  return pricing.addons.find((a) => a.id === id);
}

export function getBundle(id: string): Bundle | undefined {
  return pricing.bundles.find((b) => b.id === id);
}

export function getIndustry(id: string): Industry | undefined {
  return industries.find((i) => i.id === id);
}
