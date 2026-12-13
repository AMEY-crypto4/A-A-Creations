// Finder cache (SQLite) and "already a lead" matching. Searches are reused for 24 hours and purged with their
// results after 30 days (RT-FINDER in docs/DATA-MAP.md). Geocodes follow the same 30 days.
import { createHash } from 'node:crypto';
import { all, one, run, tx } from '../db.ts';
import type { AppContext } from '../router.ts';
import { FINDER_CACHE_HOURS, FINDER_RETENTION_DAYS } from '../../shared/finder.ts';
import type { FinderMatch, FinderResult, FinderSearch, FinderSource } from '../../shared/finder.ts';
import { nameKey, phoneMatchKey, websiteKey } from './normalise.ts';
import type { RawResult } from './normalise.ts';

const iso = (ms: number) => new Date(ms).toISOString();

/** Deletes finder searches, results and geocodes older than 30 days. Returns rows removed. */
export function purgeFinderCache(app: AppContext): { searches: number; geocodes: number } {
  const cutoff = iso(app.now() - FINDER_RETENTION_DAYS * 86_400_000);
  return tx(app.db, () => {
    run(app.db, 'DELETE FROM finder_results WHERE search_id IN (SELECT id FROM finder_searches WHERE searched_at < ?)', cutoff);
    const searches = run(app.db, 'DELETE FROM finder_searches WHERE searched_at < ?', cutoff).changes;
    const geocodes = run(app.db, 'DELETE FROM finder_geocodes WHERE fetched_at < ?', cutoff).changes;
    return { searches, geocodes };
  });
}

export function cacheKey(q: { source: FinderSource; category: string; area: string; lat: number; lon: number; radius_m: number }): string {
  const norm = [q.source, q.category, q.area.trim().toLowerCase().replace(/\s+/g, ' '), q.lat.toFixed(4), q.lon.toFixed(4), q.radius_m].join('|');
  return createHash('sha256').update(norm).digest('hex');
}

export function cachedSearch(app: AppContext, key: string): FinderSearch | undefined {
  const fresh = iso(app.now() - FINDER_CACHE_HOURS * 3_600_000);
  return one<FinderSearch>(app.db, 'SELECT * FROM finder_searches WHERE cache_key = ? AND searched_at >= ? ORDER BY id DESC LIMIT 1', key, fresh);
}

export function cachedGeocode(app: AppContext, area: string): { lat: number; lon: number; label: string } | undefined {
  const key = area.trim().toLowerCase().replace(/\s+/g, ' ');
  return one(app.db, 'SELECT lat, lon, label FROM finder_geocodes WHERE query_key = ? AND fetched_at >= ?', key, iso(app.now() - FINDER_RETENTION_DAYS * 86_400_000));
}

export function saveGeocode(app: AppContext, area: string, g: { lat: number; lon: number; label: string }): void {
  const key = area.trim().toLowerCase().replace(/\s+/g, ' ');
  run(app.db, 'INSERT INTO finder_geocodes (query_key, lat, lon, label, fetched_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(query_key) DO UPDATE SET lat = excluded.lat, lon = excluded.lon, label = excluded.label, fetched_at = excluded.fetched_at', key, g.lat, g.lon, g.label, iso(app.now()));
}

export function saveSearch(
  app: AppContext,
  q: { key: string; source: FinderSource; category: string; area: string; lat: number; lon: number; radius_m: number; place_label: string },
  results: RawResult[],
  truncated: boolean
): number {
  return tx(app.db, () => {
    const id = run(
      app.db,
      'INSERT INTO finder_searches (cache_key, source, category, area, lat, lon, radius_m, place_label, result_count, truncated, searched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      q.key, q.source, q.category, q.area, q.lat, q.lon, q.radius_m, q.place_label, results.length, truncated, iso(app.now())
    ).lastInsertRowid;
    for (const r of results) {
      run(
        app.db,
        'INSERT OR IGNORE INTO finder_results (search_id, ref, name, kind, address, city, phone, email, website, instagram, lat, lon) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id, r.ref, r.name, r.kind, r.address, r.city, r.phone, r.email, r.website, r.instagram, r.lat, r.lon
      );
    }
    return id;
  });
}

// ------------------------------------------------------------------------------------------- matching

interface Known {
  type: 'lead' | 'client';
  id: number;
  business_name: string;
}

export interface MatchIndex {
  ref: Map<string, Known>;
  phone: Map<string, Known>;
  website: Map<string, Known>;
  name: Map<string, Known>;
}

function put(map: Map<string, Known>, key: string, k: Known): void {
  if (key && !map.has(key)) map.set(key, k);
}

/** Every lead and client, keyed by finder ref, phone, website host and name + area. Leads win over clients. */
export function buildMatchIndex(app: AppContext): MatchIndex {
  const idx: MatchIndex = { ref: new Map(), phone: new Map(), website: new Map(), name: new Map() };
  type Row = { id: number; business_name: string; phone: string; website: string; city: string; source_ref?: string };
  const add = (type: 'lead' | 'client', r: Row) => {
    const k: Known = { type, id: r.id, business_name: r.business_name };
    if (r.source_ref) put(idx.ref, r.source_ref, k);
    put(idx.phone, phoneMatchKey(r.phone), k);
    put(idx.website, websiteKey(r.website), k);
    const n = nameKey(r.business_name);
    const c = nameKey(r.city);
    if (n && c) put(idx.name, `${n}|${c}`, k);
  };
  for (const r of all<Row>(app.db, 'SELECT id, business_name, phone, website, city, source_ref FROM leads')) add('lead', r);
  for (const r of all<Row>(app.db, 'SELECT id, business_name, phone, website, city FROM clients')) add('client', r);
  return idx;
}

export function findMatch(idx: MatchIndex, r: { ref: string; name: string; phone: string; website: string; city: string }): FinderMatch | null {
  const hit = (k: Known | undefined, match: FinderMatch['match']): FinderMatch | null => (k ? { ...k, match } : null);
  const n = nameKey(r.name);
  const c = nameKey(r.city);
  return (
    hit(idx.ref.get(r.ref), 'ref') ??
    hit(idx.phone.get(phoneMatchKey(r.phone)), 'phone') ??
    hit(idx.website.get(websiteKey(r.website)), 'website') ??
    (n && c ? hit(idx.name.get(`${n}|${c}`), 'name') : null)
  );
}

export function remember(idx: MatchIndex, k: Known, r: { ref: string; name: string; phone: string; website: string; city: string }): void {
  put(idx.ref, r.ref, k);
  put(idx.phone, phoneMatchKey(r.phone), k);
  put(idx.website, websiteKey(r.website), k);
  const n = nameKey(r.name);
  const c = nameKey(r.city);
  if (n && c) put(idx.name, `${n}|${c}`, k);
}

type ResultRow = Omit<FinderResult, 'hasWebsite' | 'existing'>;

export function searchResults(app: AppContext, searchId: number): FinderResult[] {
  const idx = buildMatchIndex(app);
  return all<ResultRow>(app.db, 'SELECT ref, name, kind, address, city, phone, email, website, instagram, lat, lon FROM finder_results WHERE search_id = ? ORDER BY name COLLATE NOCASE', searchId).map((r) => ({
    ...r,
    hasWebsite: !!r.website,
    existing: findMatch(idx, r)
  }));
}
