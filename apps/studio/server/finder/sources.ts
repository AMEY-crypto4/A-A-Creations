// Calls to the finder's data sources. Endpoints come from the environment so tests can point them at local
// stubs; the defaults are the public services. Polite use: a generic User-Agent naming the app only, at most
// one Nominatim request per second, capped response sizes and timeouts. The Google key never leaves here.
import { FINDER_MAX_RESULTS, finderCategory } from '../../shared/finder.ts';
import { overpassQuery, parseOverpass } from './osm.ts';
import { cleanPhone, cleanWebsite } from './normalise.ts';
import type { RawResult } from './normalise.ts';

export const FINDER_USER_AGENT = 'AAStudio/1.0 (local lead finder)';

export function endpoints(env: NodeJS.ProcessEnv = process.env) {
  return {
    nominatim: env.STUDIO_NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search',
    overpass: env.STUDIO_OVERPASS_URL || 'https://overpass-api.de/api/interpreter',
    places: env.STUDIO_PLACES_URL || 'https://places.googleapis.com/v1/places:searchText'
  };
}

export function googleKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.GOOGLE_PLACES_API_KEY ?? '').trim();
}

export class SourceError extends Error {}

async function readCapped(res: Response, cap: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > cap) {
      await reader.cancel();
      throw new SourceError('The map service sent more data than expected. Try a smaller radius.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function call(url: string, init: RequestInit, timeoutMs: number, what: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new SourceError(`${what} did not answer. Check the internet connection and try again.`);
  }
  if (res.status === 429) throw new SourceError(`${what} is busy (too many requests). Wait a minute and try again.`);
  if (!res.ok) throw new SourceError(`${what} answered with an error (HTTP ${res.status}). Try again later.`);
  try {
    return JSON.parse(await readCapped(res, 8 * 1024 * 1024)) as unknown;
  } catch (err) {
    if (err instanceof SourceError) throw err;
    throw new SourceError(`${what} sent an answer Studio could not read.`);
  }
}

// One request per second to Nominatim, across the whole process (its usage policy).
let nominatimChain: Promise<void> = Promise.resolve();
let lastNominatim = 0;
function nominatimSlot(): Promise<void> {
  const next = nominatimChain.then(async () => {
    const wait = lastNominatim + 1000 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastNominatim = Date.now();
  });
  nominatimChain = next.catch(() => undefined);
  return next;
}

export interface Geocode {
  lat: number;
  lon: number;
  label: string;
}

/** Place name -> point (India only). null when nothing matched. */
export async function geocode(area: string): Promise<Geocode | null> {
  await nominatimSlot();
  const u = new URL(endpoints().nominatim);
  u.searchParams.set('q', area);
  u.searchParams.set('format', 'jsonv2');
  u.searchParams.set('limit', '1');
  u.searchParams.set('countrycodes', 'in');
  const data = await call(u.href, { headers: { 'User-Agent': FINDER_USER_AGENT, Accept: 'application/json' } }, 10_000, 'OpenStreetMap place search');
  const hit = Array.isArray(data) ? (data[0] as { lat?: string; lon?: string; display_name?: string } | undefined) : undefined;
  const lat = Number(hit?.lat);
  const lon = Number(hit?.lon);
  if (!hit || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, label: String(hit.display_name ?? area).slice(0, 200) };
}

export async function searchOsm(category: string, lat: number, lon: number, radiusM: number): Promise<{ results: RawResult[]; truncated: boolean }> {
  const query = overpassQuery(category, lat, lon, radiusM, FINDER_MAX_RESULTS);
  const data = await call(
    endpoints().overpass,
    { method: 'POST', headers: { 'User-Agent': FINDER_USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams({ data: query }).toString() },
    30_000,
    'OpenStreetMap (Overpass)'
  );
  return parseOverpass(data, FINDER_MAX_RESULTS);
}

const GOOGLE_PHRASE: Record<string, string> = {
  jewellers: 'jewellery shops', clinics: 'clinics and doctors', dentists: 'dentists', opticians: 'opticians', salons: 'beauty salons',
  restaurants: 'restaurants and cafes', sweets: 'bakeries and sweet shops', clothing: 'clothing boutiques and tailors', shops: 'shops',
  coaching: 'coaching classes', professional: 'lawyers and chartered accountants', 'home-services': 'electricians and plumbers', gyms: 'gyms and yoga studios'
};

interface Place {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  location?: { latitude?: number; longitude?: number };
  primaryTypeDisplayName?: { text?: string };
}

/** Google Places API (New) Text Search: one page of up to 20 results, key in a header. */
export async function searchGoogle(category: string, area: string, lat: number, lon: number, radiusM: number): Promise<{ results: RawResult[]; truncated: boolean }> {
  const key = googleKey();
  if (!key) throw new SourceError('Google Places is not set up (no GOOGLE_PLACES_API_KEY).');
  const phrase = GOOGLE_PHRASE[category] ?? finderCategory(category)?.label ?? category;
  const body = {
    textQuery: area ? `${phrase} in ${area}` : phrase,
    pageSize: 20,
    regionCode: 'IN',
    locationBias: { circle: { center: { latitude: lat, longitude: lon }, radius: radiusM } }
  };
  const fields = 'places.id,places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.nationalPhoneNumber,places.websiteUri,places.location,places.primaryTypeDisplayName,nextPageToken';
  const data = (await call(
    endpoints().places,
    { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields, 'User-Agent': FINDER_USER_AGENT }, body: JSON.stringify(body) },
    20_000,
    'Google Places'
  )) as { places?: Place[]; nextPageToken?: string };
  const results: RawResult[] = [];
  for (const p of (data.places ?? []).slice(0, FINDER_MAX_RESULTS)) {
    const name = (p.displayName?.text ?? '').trim();
    if (!p.id || !/^[A-Za-z0-9_-]{10,300}$/.test(p.id) || !name) continue;
    const site = cleanWebsite(p.websiteUri ?? '');
    results.push({
      ref: `google:${p.id}`,
      name: name.slice(0, 120),
      kind: (p.primaryTypeDisplayName?.text ?? '').slice(0, 60),
      address: (p.formattedAddress ?? '').slice(0, 300),
      city: area.slice(0, 80),
      phone: cleanPhone(p.internationalPhoneNumber ?? p.nationalPhoneNumber ?? ''),
      email: '',
      website: site.website,
      instagram: site.instagram,
      lat: p.location?.latitude ?? null,
      lon: p.location?.longitude ?? null
    });
  }
  return { results, truncated: !!data.nextPageToken };
}
