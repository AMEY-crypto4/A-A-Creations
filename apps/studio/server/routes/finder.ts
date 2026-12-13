// Find leads: search OpenStreetMap (free) or Google Places (only with GOOGLE_PLACES_API_KEY) by category and
// area, show which businesses are already leads, and add the chosen ones as leads without duplicates.
// Google results: only the place_id (source_ref), the business name and the owner's own fields are kept on
// the lead; phone, website and address stay in the 30-day cache (Google terms, risk R11).
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { Router } from '../router.ts';
import { badRequest, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow, logActivity, today } from '../util.ts';
import { normTags } from './leads.ts';
import { FINDER_CATEGORIES, FINDER_MAX_RADIUS_KM, FINDER_MAX_RESULTS, FINDER_SOURCES, finderCategory } from '../../shared/finder.ts';
import type { FinderSearch } from '../../shared/finder.ts';
import { LEAD_SOURCE_LABEL } from '../../shared/constants.ts';
import { SourceError, geocode, googleKey, searchGoogle, searchOsm } from '../finder/sources.ts';
import { buildMatchIndex, cacheKey, cachedGeocode, cachedSearch, findMatch, purgeFinderCache, remember, saveGeocode, saveSearch, searchResults } from '../finder/store.ts';
import type { RawResult } from '../finder/normalise.ts';

const searchShape = {
  source: v.enumOf(FINDER_SOURCES, { default: 'osm' }),
  category: v.enumOf(FINDER_CATEGORIES.map((c) => c.id)),
  area: v.str({ max: 120 }),
  lat: v.optNum({ min: 6, max: 38 }),
  lon: v.optNum({ min: 68, max: 98 }),
  radius_km: v.num({ min: 0.1, max: FINDER_MAX_RADIUS_KM, default: 2 }),
  refresh: v.bool({ default: false })
};

const refsShape = {
  refs: v.arr(v.str({ max: 320, required: true, pattern: /^(osm:(node|way|relation)\/\d{1,15}|google:[A-Za-z0-9_-]{10,300})$/, message: 'Not a finder result.' }), { min: 1, max: FINDER_MAX_RESULTS })
};

const ATTRIBUTION = { osm: '© OpenStreetMap contributors', google: 'Results from Google Maps' } as const;

function searchView(s: FinderSearch) {
  return { ...s, attribution: ATTRIBUTION[s.source] };
}

export default function finderRoutes(r: Router): void {
  r.get('/api/finder/config', (ctx) => {
    purgeFinderCache(ctx.app);
    // Only whether Google is set up: the key itself never leaves the server.
    return { categories: FINDER_CATEGORIES, googleEnabled: !!googleKey(), maxRadiusKm: FINDER_MAX_RADIUS_KM, maxResults: FINDER_MAX_RESULTS };
  });

  r.get('/api/finder/searches', (ctx) => {
    purgeFinderCache(ctx.app);
    const searches = all<FinderSearch>(ctx.app.db, 'SELECT * FROM finder_searches ORDER BY id DESC LIMIT 20');
    return { searches: searches.map(searchView) };
  });

  r.get('/api/finder/searches/:id', (ctx) => {
    const s = one<FinderSearch>(ctx.app.db, 'SELECT * FROM finder_searches WHERE id = ?', paramId(ctx.params.id));
    if (!s) throw notFound('That search has expired (results are kept 30 days). Search again.');
    return { search: searchView(s), results: searchResults(ctx.app, s.id) };
  });

  r.post('/api/finder/search', async (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(searchShape, ctx.body);
    purgeFinderCache(app);
    if (b.source === 'google' && !googleKey()) throw badRequest('Google Places is not set up. Add GOOGLE_PLACES_API_KEY to apps/studio/.env, or search OpenStreetMap.', { source: 'Not set up.' });
    const usePoint = b.lat !== null && b.lon !== null;
    if (!usePoint && !b.area) throw badRequest('Type an area (for example "Zaveri Bazaar, Mumbai") or give a map point.', { area: 'Required.' });
    const radius = Math.round(b.radius_km * 1000);
    let lat = b.lat ?? 0;
    let lon = b.lon ?? 0;
    let label = usePoint ? `${lat.toFixed(5)}, ${lon.toFixed(5)}` : b.area;
    try {
      if (!usePoint) {
        const known = cachedGeocode(app, b.area);
        const g = known ?? (await geocode(b.area));
        if (!g) throw badRequest(`No place called "${b.area}" was found in India. Try adding the city, e.g. "Andheri West, Mumbai".`, { area: 'Place not found.' });
        if (!known) saveGeocode(app, b.area, g);
        ({ lat, lon, label } = g);
      }
      const key = cacheKey({ source: b.source, category: b.category, area: usePoint ? '' : b.area, lat, lon, radius_m: radius });
      const hit = b.refresh ? undefined : cachedSearch(app, key);
      if (hit) return { search: searchView(hit), results: searchResults(app, hit.id), cached: true };
      const found: { results: RawResult[]; truncated: boolean } = b.source === 'google' ? await searchGoogle(b.category, usePoint ? '' : b.area, lat, lon, radius) : await searchOsm(b.category, lat, lon, radius);
      const id = saveSearch(app, { key, source: b.source, category: b.category, area: usePoint ? '' : b.area, lat, lon, radius_m: radius, place_label: label }, found.results, found.truncated);
      audit(app.db, isoNow(app), { actor: me, action: 'finder_search', targetType: 'finder_search', targetId: id, details: { source: b.source, category: b.category, count: found.results.length } });
      const s = one<FinderSearch>(app.db, 'SELECT * FROM finder_searches WHERE id = ?', id) as FinderSearch;
      return { search: searchView(s), results: searchResults(app, id), cached: false };
    } catch (err) {
      if (err instanceof SourceError) throw badRequest(err.message);
      throw err;
    }
  });

  r.post('/api/finder/searches/:id/leads', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(refsShape, ctx.body);
    const s = one<FinderSearch>(app.db, 'SELECT * FROM finder_searches WHERE id = ?', paramId(ctx.params.id));
    if (!s) throw notFound('That search has expired. Search again.');
    const cat = finderCategory(s.category);
    const google = s.source === 'google';
    const source = google ? 'google_maps' : 'osm';
    return tx(app.db, () => {
      const idx = buildMatchIndex(app);
      const created: Array<{ ref: string; id: number; website: string }> = [];
      const skipped: Array<{ ref: string; reason: string; id: number | null }> = [];
      const now = isoNow(app);
      for (const ref of [...new Set(b.refs)]) {
        const row = one<RawResult>(app.db, 'SELECT ref, name, kind, address, city, phone, email, website, instagram, lat, lon FROM finder_results WHERE search_id = ? AND ref = ?', s.id, ref);
        if (!row) {
          skipped.push({ ref, reason: 'not in this search', id: null });
          continue;
        }
        const city = (row.city || s.area).slice(0, 80);
        const match = findMatch(idx, { ...row, city });
        if (match) {
          skipped.push({ ref, reason: match.type === 'client' ? 'already a client' : 'already a lead', id: match.id });
          continue;
        }
        const tags = normTags([cat?.id ?? s.category, row.website ? '' : 'no-website'].filter(Boolean).join(','));
        const notes = google
          ? `Found with Find leads (Google Maps, "${cat?.label ?? s.category}" near ${s.place_label}) on ${today(app)}. Phone, website and address are not copied from Google: open the listing at https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cat?.label ?? 'business')}&query_place_id=${encodeURIComponent(ref.slice(7))}`
          : `Found with Find leads on ${today(app)}. Source: OpenStreetMap (© OpenStreetMap contributors, ODbL).${row.address ? ` Address: ${row.address}` : ''}`;
        const id = run(
          app.db,
          `INSERT INTO leads (business_name, phone, email, city, industry, website, instagram, source, status, notes, priority, tags, source_ref, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, 'warm', ?, ?, ?, ?)`,
          row.name, google ? '' : row.phone, google ? '' : row.email, city, cat?.industry ?? 'other', google ? '' : row.website, google ? '' : row.instagram,
          source, notes.slice(0, 2000), tags, ref, now, now
        ).lastInsertRowid;
        logActivity(app, { leadId: id, kind: 'created', summary: `Lead added (${LEAD_SOURCE_LABEL[source]}, Find leads)` });
        remember(idx, { type: 'lead', id, business_name: row.name }, { ...row, city });
        created.push({ ref, id, website: google ? '' : row.website });
      }
      audit(app.db, now, { actor: me, action: 'finder_add_leads', targetType: 'leads', targetId: s.id, details: { source: s.source, created: created.length, skipped: skipped.length } });
      return { created, skipped };
    });
  });
}
