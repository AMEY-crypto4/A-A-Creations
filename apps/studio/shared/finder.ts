// Lead finder and website audit: categories, limits and the shapes the server and the UI share.

export const FINDER_MAX_RADIUS_KM = 5;
export const FINDER_MAX_RESULTS = 200;
export const FINDER_CACHE_HOURS = 24;
export const FINDER_RETENTION_DAYS = 30;
export const FINDER_RADII_KM = [0.5, 1, 2, 3, 5] as const;

export const FINDER_SOURCES = ['osm', 'google'] as const;
export type FinderSource = (typeof FINDER_SOURCES)[number];
export const FINDER_SOURCE_LABEL: Record<FinderSource, string> = { osm: 'OpenStreetMap (free)', google: 'Google Places' };

export interface FinderCategory {
  id: string;
  label: string;
  /** Industry id from content/industries.json, or 'other'. */
  industry: string;
}

/** What the owner can search for. The server maps each id to OpenStreetMap tags and a Google search phrase. */
export const FINDER_CATEGORIES: readonly FinderCategory[] = [
  { id: 'jewellers', label: 'Jewellers', industry: 'jewellers' },
  { id: 'clinics', label: 'Clinics & doctors', industry: 'clinics' },
  { id: 'dentists', label: 'Dentists', industry: 'clinics' },
  { id: 'opticians', label: 'Opticians', industry: 'shops' },
  { id: 'salons', label: 'Salons & spas', industry: 'salons' },
  { id: 'restaurants', label: 'Restaurants & cafés', industry: 'restaurants' },
  { id: 'sweets', label: 'Bakeries & sweet shops', industry: 'restaurants' },
  { id: 'clothing', label: 'Clothing, boutiques & tailors', industry: 'shops' },
  { id: 'shops', label: 'Other shops (gifts, electronics, furniture…)', industry: 'shops' },
  { id: 'coaching', label: 'Coaching & classes', industry: 'education' },
  { id: 'professional', label: 'Lawyers, CAs & agents', industry: 'professional-services' },
  { id: 'home-services', label: 'Electricians, plumbers & carpenters', industry: 'home-services' },
  { id: 'gyms', label: 'Gyms & yoga', industry: 'other' }
];

export function finderCategory(id: string): FinderCategory | undefined {
  return FINDER_CATEGORIES.find((c) => c.id === id);
}

export type LeadMatchKind = 'ref' | 'phone' | 'website' | 'name';

export interface FinderMatch {
  type: 'lead' | 'client';
  id: number;
  business_name: string;
  match: LeadMatchKind;
}

export interface FinderResult {
  ref: string;
  name: string;
  kind: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  website: string;
  instagram: string;
  lat: number | null;
  lon: number | null;
  hasWebsite: boolean;
  /** An existing lead or client that looks like the same business. */
  existing: FinderMatch | null;
}

export interface FinderSearch {
  id: number;
  source: FinderSource;
  category: string;
  area: string;
  lat: number;
  lon: number;
  radius_m: number;
  place_label: string;
  result_count: number;
  truncated: number;
  searched_at: string;
}

export const MATCH_LABEL: Record<LeadMatchKind, string> = {
  ref: 'same map listing',
  phone: 'same phone',
  website: 'same website',
  name: 'same name and area'
};

// ------------------------------------------------------------------------------------------- audits

export const AUDIT_GROUPS = ['speed', 'mobile', 'google', 'trust', 'contact'] as const;
export type AuditGroup = (typeof AUDIT_GROUPS)[number];
export const AUDIT_GROUP_LABEL: Record<AuditGroup, string> = { speed: 'Speed', mobile: 'Mobile', google: 'Google', trust: 'Trust', contact: 'Contact' };

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'skip';

export interface AuditFinding {
  id: string;
  group: AuditGroup;
  status: CheckStatus;
  /** Plain-English headline for this result. */
  title: string;
  /** What was measured, e.g. "1.9 s to first byte". */
  detail: string;
  /** What this costs the business (problems only). */
  cost: string;
  /** How A&A would fix it (problems only). */
  fix: string;
  /** Short phrase for the WhatsApp summary (problems only). */
  short: string;
  weight: number;
}

export const AUDIT_STATUSES = ['queued', 'running', 'done', 'failed'] as const;
export type AuditStatus = (typeof AUDIT_STATUSES)[number];

export const AUDIT_MAX_CONCURRENT = 3;
export const AUDIT_BULK_MAX = 200;

/** Score bands used everywhere (list badges, report, print). Higher is better. */
export function scoreBand(score: number | null): { label: string; tone: 'green' | 'amber' | 'red' | 'plain' } {
  if (score === null) return { label: 'No score', tone: 'plain' };
  if (score >= 80) return { label: 'Good', tone: 'green' };
  if (score >= 50) return { label: 'Needs work', tone: 'amber' };
  return { label: 'Poor', tone: 'red' };
}

/** The problems to lead with: failures first, then warnings, heaviest first. */
export function topProblems(findings: AuditFinding[], n = 3): AuditFinding[] {
  const rank = (f: AuditFinding) => (f.status === 'fail' ? 0 : 1);
  return findings
    .filter((f) => f.status === 'fail' || f.status === 'warn')
    .sort((a, b) => rank(a) - rank(b) || b.weight - a.weight)
    .slice(0, n);
}
