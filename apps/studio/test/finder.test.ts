// Lead finder: Overpass query and parsing, phone/website cleaning, the search API against local stubs (no
// real network), the 24-hour cache, the 200 cap, the Nominatim rate limit, dedupe, add as leads, Google
// Places (key in a header, never sent to the browser, nothing but place_id + name stored), purge and auth.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders, Server } from 'node:http';
import { overpassQuery, parseOverpass } from '../server/finder/osm.ts';
import { cleanPhone, cleanWebsite, websiteKey } from '../server/finder/normalise.ts';
import { Client, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';

interface Hit {
  path: string;
  at: number;
  headers: IncomingHttpHeaders;
  body: string;
}
const hits: Hit[] = [];
let stub: Server;
let base = '';
let overpassCount = 3;

function element(i: number, extra: Record<string, string> = {}) {
  return { type: 'node', id: 1000 + i, lat: 18.95 + i / 1e4, lon: 72.83, tags: { shop: 'jewelry', name: `Sample Jewellers ${i}`, 'addr:suburb': 'Zaveri Bazaar', ...extra } };
}

beforeAll(async () => {
  stub = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      const url = new URL(req.url ?? '/', 'http://x');
      hits.push({ path: url.pathname, at: Date.now(), headers: req.headers, body });
      res.setHeader('Content-Type', 'application/json');
      if (url.pathname === '/nominatim') {
        const q = url.searchParams.get('q') ?? '';
        res.end(JSON.stringify(q.startsWith('Nowhere') ? [] : [{ lat: '18.9500', lon: '72.8300', display_name: `${q}, Mumbai, Maharashtra, India` }]));
      } else if (url.pathname === '/overpass') {
        const els = [
          element(0, { phone: '+91 90000 00001', website: 'sample-jewellers-0.example' }),
          element(1, { 'contact:phone': '090000 00002', 'contact:instagram': 'https://instagram.com/sample1' }),
          element(2, { website: 'https://www.sample-jewellers-2.example/' }),
          { type: 'node', id: 5, tags: { shop: 'jewelry' } },
          ...Array.from({ length: Math.max(0, overpassCount - 3) }, (_, i) => element(10 + i))
        ];
        res.end(JSON.stringify({ elements: els }));
      } else if (url.pathname === '/places') {
        res.end(JSON.stringify({ places: [{ id: 'ChIJSampleSamplePlace01', displayName: { text: 'Sample Diamonds' }, formattedAddress: 'Sample Road, Mumbai', internationalPhoneNumber: '+91 90000 00009', websiteUri: 'https://sample-diamonds.example/' }] }));
      } else {
        res.statusCode = 404;
        res.end('{}');
      }
    });
  });
  await new Promise<void>((r) => stub.listen(0, '127.0.0.1', r));
  const a = stub.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  process.env.STUDIO_NOMINATIM_URL = `${base}/nominatim`;
  process.env.STUDIO_OVERPASS_URL = `${base}/overpass`;
  process.env.STUDIO_PLACES_URL = `${base}/places`;
  delete process.env.GOOGLE_PLACES_API_KEY;
});

afterAll(async () => {
  for (const k of ['STUDIO_NOMINATIM_URL', 'STUDIO_OVERPASS_URL', 'STUDIO_PLACES_URL', 'GOOGLE_PLACES_API_KEY']) delete process.env[k];
  await new Promise<void>((r) => stub.close(() => r()));
});

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
  overpassCount = 3;
});

describe('OpenStreetMap helpers', () => {
  test('Overpass query: category tags, name required, radius, cap + 1', () => {
    const q = overpassQuery('clinics', 19.1, 72.85, 2000, 200);
    expect(q).toContain('nwr["amenity"~"^(clinic|doctors)$"]["name"](around:2000,19.100000,72.850000);');
    expect(q).toContain('out center tags 201;');
    expect(() => overpassQuery('nope', 1, 1, 1, 1)).toThrow();
  });

  test('elements become clean results; nameless ones are dropped; the cap is applied', () => {
    const { results, truncated } = parseOverpass({ elements: [element(0, { phone: '9000000001;+91 22 0000 0000', website: 'instagram.com/x' }), { type: 'node', id: 1, tags: {} }, element(1), element(2)] }, 2);
    expect(results).toHaveLength(2);
    expect(truncated).toBe(true);
    expect(results[0]).toMatchObject({ ref: 'osm:node/1000', phone: '+91 90000 00001', website: '', instagram: 'https://instagram.com/x', city: 'Zaveri Bazaar', kind: 'Jewelry' });
  });

  test('phones and websites', () => {
    expect(cleanPhone('090000 00002')).toBe('+91 90000 00002');
    expect(cleanPhone('+91-22-0000-1234')).toBe('+91 2200001234');
    expect(cleanPhone('000')).toBe('');
    expect(cleanWebsite('sample.example/shop').website).toBe('https://sample.example/shop');
    expect(cleanWebsite('javascript:alert(1)').website).toBe('');
    expect(websiteKey('https://www.Sample.example/x')).toBe('sample.example');
    expect(websiteKey('https://facebook.com/sample')).toBe('');
  });
});

const search = (c: Client, body: Record<string, unknown> = {}) => c.post('/api/finder/search', { source: 'osm', category: 'jewellers', area: 'Zaveri Bazaar', radius_km: 2, ...body });

describe('finder API (local stubs, no real network)', () => {
  test('needs a session', async () => {
    const s = await signedIn();
    t = s.t;
    const anon = new Client(s.t);
    expect((await anon.get('/api/finder/config')).status).toBe(401);
    expect((await anon.post('/api/finder/search', {})).status).toBe(401);
    expect((await anon.post('/api/finder/searches/1/leads', { refs: ['osm:node/1'] })).status).toBe(401);
  });

  test('searches by area, uses a generic User-Agent, caches for 24 hours', async () => {
    const s = await signedIn();
    t = s.t;
    hits.length = 0;
    const res = await search(s.c);
    expect(res.status).toBe(200);
    expect(res.json.cached).toBe(false);
    expect(res.json.search).toMatchObject({ source: 'osm', category: 'jewellers', radius_m: 2000, result_count: 3, attribution: '© OpenStreetMap contributors' });
    expect(res.json.results.map((r: { name: string }) => r.name)).toEqual(['Sample Jewellers 0', 'Sample Jewellers 1', 'Sample Jewellers 2']);
    expect(res.json.results[1]).toMatchObject({ hasWebsite: false, phone: '+91 90000 00002', existing: null });
    for (const h of hits) expect(h.headers['user-agent']).toBe('AAStudio/1.0 (local lead finder)');
    expect(hits.find((h) => h.path === '/overpass')?.body).toContain('around%3A2000');
    const again = await search(s.c);
    expect(again.json.cached).toBe(true);
    expect(hits.filter((h) => h.path === '/overpass')).toHaveLength(1);
    expect(hits.filter((h) => h.path === '/nominatim')).toHaveLength(1);
    s.t.clock.now += 25 * 3_600_000;
    expect((await s.c.login()).status).toBe(200);
    expect((await search(s.c)).json.cached).toBe(false);
  });

  test('validates radius, area and unknown places', async () => {
    const s = await signedIn();
    t = s.t;
    expect((await search(s.c, { radius_km: 6 })).status).toBe(400);
    expect((await search(s.c, { area: '' })).status).toBe(400);
    expect((await search(s.c, { category: 'casinos' })).status).toBe(400);
    const none = await search(s.c, { area: 'Nowhere Sample' });
    expect(none.status).toBe(400);
    expect(none.json.error.fields.area).toBeTruthy();
    expect((await search(s.c, { area: '', lat: 18.95, lon: 72.83, radius_km: 1 })).status).toBe(200);
  });

  test('Nominatim gets at most one request per second', async () => {
    const s = await signedIn();
    t = s.t;
    hits.length = 0;
    await Promise.all([search(s.c, { area: 'Sample Area One' }), search(s.c, { area: 'Sample Area Two' })]);
    const times = hits.filter((h) => h.path === '/nominatim').map((h) => h.at).sort();
    expect(times).toHaveLength(2);
    expect((times[1] as number) - (times[0] as number)).toBeGreaterThanOrEqual(950);
  });

  test('caps results at 200', async () => {
    const s = await signedIn();
    t = s.t;
    overpassCount = 260;
    const res = await search(s.c, { area: 'Sample Big Market' });
    expect(res.json.results).toHaveLength(200);
    expect(res.json.search.truncated).toBe(1);
  });

  test('flags existing leads and clients (phone, website, name + area) and never duplicates', async () => {
    const s = await signedIn();
    t = s.t;
    await s.c.post('/api/leads', { business_name: 'Other Name', phone: '+91 90000 00001' });
    await s.c.post('/api/clients', { business_name: 'Client Co', website: 'https://sample-jewellers-2.example/x' });
    const res = await search(s.c);
    const byName = (n: string) => res.json.results.find((r: { name: string }) => r.name === n);
    expect(byName('Sample Jewellers 0').existing).toMatchObject({ type: 'lead', match: 'phone' });
    expect(byName('Sample Jewellers 2').existing).toMatchObject({ type: 'client', match: 'website' });
    expect(byName('Sample Jewellers 1').existing).toBeNull();
    const refs = res.json.results.map((r: { ref: string }) => r.ref);
    const add = await s.c.post(`/api/finder/searches/${res.json.search.id}/leads`, { refs });
    expect(add.json.created).toHaveLength(1);
    expect(add.json.skipped.map((x: { reason: string }) => x.reason).sort()).toEqual(['already a client', 'already a lead']);
    const lead = (await s.c.get(`/api/leads/${add.json.created[0].id}`)).json.lead;
    expect(lead).toMatchObject({ business_name: 'Sample Jewellers 1', source: 'osm', source_ref: 'osm:node/1001', status: 'new', industry: 'jewellers', city: 'Zaveri Bazaar', phone: '+91 90000 00002', instagram: 'https://instagram.com/sample1' });
    expect(lead.tags).toBe('jewellers, no-website');
    expect(lead.notes).toContain('© OpenStreetMap contributors');
    const again = await s.c.post(`/api/finder/searches/${res.json.search.id}/leads`, { refs });
    expect(again.json.created).toHaveLength(0);
    const fresh = await s.c.get(`/api/finder/searches/${res.json.search.id}`);
    expect(fresh.json.results.find((r: { ref: string }) => r.ref === 'osm:node/1001').existing).toMatchObject({ type: 'lead', match: 'ref' });
    expect((await s.c.post(`/api/finder/searches/${res.json.search.id}/leads`, { refs: ['http://evil'] })).status).toBe(400);
  });

  test('purges searches after 30 days', async () => {
    const s = await signedIn();
    t = s.t;
    const res = await search(s.c);
    s.t.clock.now += 31 * 86_400_000;
    expect((await s.c.login()).status).toBe(200);
    expect((await s.c.get('/api/finder/searches')).json.searches).toEqual([]);
    expect((await s.c.get(`/api/finder/searches/${res.json.search.id}`)).status).toBe(404);
  });

  test('Google Places: off without a key; with a key it is sent in a header only and only place_id + name are kept', async () => {
    const s = await signedIn();
    t = s.t;
    expect((await s.c.get('/api/finder/config')).json.googleEnabled).toBe(false);
    expect((await search(s.c, { source: 'google' })).status).toBe(400);
    process.env.GOOGLE_PLACES_API_KEY = 'test-key-not-real';
    try {
      const cfg = await s.c.get('/api/finder/config');
      expect(cfg.json.googleEnabled).toBe(true);
      expect(cfg.text).not.toContain('test-key-not-real');
      hits.length = 0;
      const res = await search(s.c, { source: 'google' });
      expect(res.text).not.toContain('test-key-not-real');
      const call = hits.find((h) => h.path === '/places');
      expect(call?.headers['x-goog-api-key']).toBe('test-key-not-real');
      expect(JSON.parse(call?.body ?? '{}').textQuery).toBe('jewellery shops in Zaveri Bazaar');
      expect(res.json.search.attribution).toBe('Results from Google Maps');
      const add = await s.c.post(`/api/finder/searches/${res.json.search.id}/leads`, { refs: ['google:ChIJSampleSamplePlace01'] });
      const lead = (await s.c.get(`/api/leads/${add.json.created[0].id}`)).json.lead;
      expect(lead).toMatchObject({ business_name: 'Sample Diamonds', source: 'google_maps', source_ref: 'google:ChIJSampleSamplePlace01', phone: '', website: '', email: '' });
      expect(lead.notes).not.toContain('Sample Road');
    } finally {
      delete process.env.GOOGLE_PLACES_API_KEY;
    }
  });
});
