// Find leads: search OpenStreetMap (or Google Places when a key is set) by category and area, see which
// businesses are already leads, filter to "no website", and add the chosen ones as leads.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi } from '../../hooks.ts';
import { errorMessage, fieldErrors, post } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { Checkbox, ErrorNotice, Link, Loading, PageHeader, SelectField, TextField } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDateTime } from '../../format.ts';
import { FINDER_RADII_KM, finderCategory } from '../../../shared/finder.ts';
import type { FinderCategory, FinderResult, FinderSearch } from '../../../shared/finder.ts';
import type { PageProps } from '../types.ts';
import { FinderResults } from './FinderResults.tsx';
import './finder.css';

export interface SearchView extends FinderSearch {
  attribution: string;
}

export interface SearchResponse {
  search: SearchView;
  results: FinderResult[];
  cached?: boolean;
}

interface Config {
  categories: FinderCategory[];
  googleEnabled: boolean;
  maxRadiusKm: number;
  maxResults: number;
}

export function FinderPage({ query }: PageProps) {
  const config = useApi<Config>('/api/finder/config', { live: false });
  const recent = useApi<{ searches: SearchView[] }>('/api/finder/searches');
  const [category, setCategory] = useState('jewellers');
  const [source, setSource] = useState('osm');
  const [mode, setMode] = useState<'place' | 'point'>('place');
  const [area, setArea] = useState('');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [radius, setRadius] = useState('2');
  const [refresh, setRefresh] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [openId, setOpenId] = useState(query.get('search') ?? '');
  const [fresh, setFresh] = useState<SearchResponse | null>(null);
  // The open search is read from the server, so "already a lead" flags refresh after leads are added.
  const opened = useApi<SearchResponse>(openId ? `/api/finder/searches/${encodeURIComponent(openId)}` : null);
  const current = opened.data && String(opened.data.search.id) === openId ? opened.data : fresh && String(fresh.search.id) === openId ? fresh : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const body =
        mode === 'place'
          ? { source, category, area, radius_km: Number(radius), refresh }
          : { source, category, area: '', lat: lat.trim() ? Number(lat) : null, lon: lon.trim() ? Number(lon) : null, radius_km: Number(radius), refresh };
      const res = await post<SearchResponse>('/api/finder/search', body);
      setFresh(res);
      setOpenId(String(res.search.id));
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const open = (id: number) => {
    setFresh(null);
    setOpenId(String(id));
  };

  const cats = config.data?.categories ?? [];
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Work"
        title="Find leads"
        subtitle="Search local businesses by category and area, then add the ones you want as leads. Businesses without a website are your best prospects."
        actions={
          <Link to="/tools/audit" className="btn">
            <Icon name="audit" /> Website audit
          </Link>
        }
      />
      <form className="card finder-form" onSubmit={submit} noValidate aria-label="Search for businesses">
        <div className="finder-grid">
          <SelectField label="What" value={category} onChange={setCategory} options={cats.map((c) => ({ value: c.id, label: c.label }))} error={errors.category} />
          <SelectField
            label="Source"
            value={source}
            onChange={setSource}
            options={[{ value: 'osm', label: 'OpenStreetMap (free)' }, ...(config.data?.googleEnabled ? [{ value: 'google', label: 'Google Places (paid API)' }] : [])]}
            hint={config.data && !config.data.googleEnabled ? 'Google Places is off (no API key set).' : undefined}
            error={errors.source}
          />
          <SelectField label="Search around" value={mode} onChange={(v) => setMode(v as 'place' | 'point')} options={[{ value: 'place', label: 'A place name' }, { value: 'point', label: 'A map point (latitude, longitude)' }]} />
          {mode === 'place' ? (
            <TextField label="Area" value={area} onChange={setArea} placeholder="e.g. Zaveri Bazaar, Mumbai" maxLength={120} error={errors.area} required />
          ) : (
            <div className="finder-point">
              <TextField label="Latitude" inputMode="decimal" value={lat} onChange={setLat} placeholder="19.0760" error={errors.lat} />
              <TextField label="Longitude" inputMode="decimal" value={lon} onChange={setLon} placeholder="72.8777" error={errors.lon} />
            </div>
          )}
          <SelectField label="Radius" value={radius} onChange={setRadius} options={FINDER_RADII_KM.map((r) => ({ value: String(r), label: `${r} km` }))} error={errors.radius_km} />
        </div>
        <div className="finder-actions">
          <button type="submit" className="btn primary" disabled={busy || !cats.length}>
            <Icon name="finder" /> {busy ? 'Searching…' : 'Search'}
          </button>
          <Checkbox label="Search again (ignore results from the last 24 hours)" checked={refresh} onChange={setRefresh} />
        </div>
        <p className="small muted">At most {config.data?.maxResults ?? 200} results per search. Place names are looked up with OpenStreetMap Nominatim, one request per second.</p>
      </form>
      <ErrorNotice error={error} />
      {busy ? <Loading label="Searching" /> : null}
      {opened.loading && !current ? <Loading /> : null}
      <ErrorNotice error={current ? '' : opened.error} />
      {current && !busy ? <FinderResults key={current.search.id} data={current} /> : null}
      <section className="card finder-recent" aria-labelledby="h-recent">
        <h2 className="section-title" id="h-recent">
          Recent searches (kept 30 days)
        </h2>
        {recent.data && !recent.data.searches.length ? <p className="small muted">No searches yet.</p> : null}
        <ul className="list-plain small">
          {(recent.data?.searches ?? []).map((s) => (
            <li key={s.id}>
              <button type="button" className="btn small ghost" onClick={() => open(s.id)} aria-current={String(s.id) === openId ? 'true' : undefined}>
                {finderCategory(s.category)?.label ?? s.category} near {s.area || s.place_label} ({s.radius_m / 1000} km)
              </button>
              <span className="muted">
                {s.result_count} found · {formatDateTime(s.searched_at)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
