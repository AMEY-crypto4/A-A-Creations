// OpenStreetMap side of the lead finder: category -> Overpass tag filters, the Overpass query and turning
// OSM elements into finder results. Data © OpenStreetMap contributors (ODbL); the UI shows the attribution.
import { cleanPhone, cleanWebsite } from './normalise.ts';
import type { RawResult } from './normalise.ts';

/** Overpass tag filters per finder category (see shared/finder.ts for labels). Each needs a name tag. */
export const OSM_FILTERS: Record<string, string[]> = {
  jewellers: ['["shop"="jewelry"]'],
  clinics: ['["amenity"~"^(clinic|doctors)$"]', '["healthcare"~"^(clinic|doctor)$"]'],
  dentists: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
  opticians: ['["shop"="optician"]'],
  salons: ['["shop"~"^(hairdresser|beauty|massage)$"]'],
  restaurants: ['["amenity"~"^(restaurant|cafe|fast_food)$"]'],
  sweets: ['["shop"~"^(bakery|confectionery|pastry)$"]'],
  clothing: ['["shop"~"^(clothes|boutique|fabric|tailor|shoes)$"]', '["craft"="tailor"]'],
  shops: ['["shop"~"^(gift|electronics|mobile_phone|furniture|hardware|stationery|books|cosmetics|toys|sports|bag|variety_store|houseware|interior_decoration|watches)$"]'],
  coaching: ['["amenity"~"^(training|language_school|music_school|driving_school|prep_school|tutoring)$"]', '["office"="educational_institution"]'],
  professional: ['["office"~"^(lawyer|accountant|tax_advisor|estate_agent|architect|notary|insurance)$"]'],
  'home-services': ['["craft"~"^(electrician|plumber|carpenter|hvac|painter)$"]'],
  gyms: ['["leisure"="fitness_centre"]', '["sport"="yoga"]']
};

/** Overpass QL for a category around a point. Asks for one more than the cap to know it was cut. */
export function overpassQuery(category: string, lat: number, lon: number, radiusM: number, cap: number): string {
  const filters = OSM_FILTERS[category];
  if (!filters) throw new Error(`Unknown finder category ${category}`);
  const around = `(around:${Math.round(radiusM)},${lat.toFixed(6)},${lon.toFixed(6)})`;
  const parts = filters.map((f) => `  nwr${f}["name"]${around};`).join('\n');
  return `[out:json][timeout:25];\n(\n${parts}\n);\nout center tags ${cap + 1};`;
}

interface OsmElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

const KIND_TAGS = ['shop', 'amenity', 'healthcare', 'office', 'craft', 'leisure', 'sport'];

function pretty(value: string): string {
  return value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

function first(tags: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    const v = (tags[k] ?? '').trim();
    if (v) return v.split(';')[0]?.trim() ?? '';
  }
  return '';
}

export function osmElementToResult(el: OsmElement): RawResult | null {
  const tags = el.tags ?? {};
  const name = (tags.name ?? tags['name:en'] ?? tags.brand ?? '').trim();
  if (!name || !el.type || !Number.isSafeInteger(el.id)) return null;
  if (!['node', 'way', 'relation'].includes(el.type)) return null;
  const kindKey = KIND_TAGS.find((k) => tags[k]);
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  const area = tags['addr:suburb'] ?? tags['addr:neighbourhood'] ?? tags['addr:district'] ?? '';
  const city = tags['addr:city'] ?? '';
  const address = (tags['addr:full'] ?? [street, area, city, tags['addr:postcode']].filter(Boolean).join(', ')).slice(0, 300);
  const site = cleanWebsite(first(tags, ['website', 'contact:website', 'url']));
  const insta = first(tags, ['contact:instagram', 'instagram']);
  const email = first(tags, ['email', 'contact:email']).toLowerCase();
  return {
    ref: `osm:${el.type}/${el.id}`,
    name: name.slice(0, 120),
    kind: kindKey ? pretty(tags[kindKey] as string).slice(0, 60) : '',
    address,
    city: (area || city).slice(0, 80),
    phone: cleanPhone(first(tags, ['phone', 'contact:phone', 'contact:mobile', 'mobile'])),
    email: /^[^\s@<>"']{1,64}@[^\s@<>"']{1,255}\.[a-z]{2,}$/.test(email) ? email : '',
    website: site.website,
    instagram: (insta || site.instagram).slice(0, 200),
    lat: el.lat ?? el.center?.lat ?? null,
    lon: el.lon ?? el.center?.lon ?? null
  };
}

/** Overpass JSON -> results (de-duplicated by ref), at most cap; truncated when there were more. */
export function parseOverpass(json: unknown, cap: number): { results: RawResult[]; truncated: boolean } {
  const elements = json && typeof json === 'object' && Array.isArray((json as { elements?: unknown }).elements) ? ((json as { elements: OsmElement[] }).elements) : [];
  const seen = new Set<string>();
  const results: RawResult[] = [];
  let truncated = false;
  for (const el of elements) {
    const r = osmElementToResult(el);
    if (!r || seen.has(r.ref)) continue;
    seen.add(r.ref);
    if (results.length >= cap) {
      truncated = true;
      break;
    }
    results.push(r);
  }
  return { results, truncated };
}
