// Finder results: filters (no website, not yet a lead), select rows, add as leads (never duplicates), then
// optionally queue website audits for the new leads that have a website.
import { useMemo, useState } from 'react';
import { errorMessage, post } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { Badge, Checkbox, Empty, Link, Notice, TableWrap, TextField, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { plural } from '../../format.ts';
import { MATCH_LABEL, finderCategory } from '../../../shared/finder.ts';
import type { SearchResponse } from './FinderPage.tsx';

interface AddResult {
  created: Array<{ ref: string; id: number; website: string }>;
  skipped: Array<{ ref: string; reason: string; id: number | null }>;
}

export function FinderResults({ data }: { data: SearchResponse }) {
  const { search, results } = data;
  const [noWebsite, setNoWebsite] = useState(false);
  const [hideExisting, setHideExisting] = useState(true);
  const [text, setText] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<AddResult | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    return results.filter((r) => (!noWebsite || !r.hasWebsite) && (!hideExisting || !r.existing) && (!q || `${r.name} ${r.address}`.toLowerCase().includes(q)));
  }, [results, noWebsite, hideExisting, text]);
  const selectable = shown.filter((r) => !r.existing);
  const chosen = selectable.filter((r) => selected.has(r.ref));
  const allChosen = selectable.length > 0 && chosen.length === selectable.length;
  const toggle = (ref: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(ref);
      else next.delete(ref);
      return next;
    });

  const add = async () => {
    setBusy(true);
    try {
      const res = await post<AddResult>(`/api/finder/searches/${search.id}/leads`, { refs: chosen.map((r) => r.ref) });
      setAdded(res);
      setSelected(new Set());
      toast(`${plural(res.created.length, 'lead')} added.`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const auditNew = async () => {
    if (!added) return;
    try {
      const res = await post<{ batch: string; queued: number }>('/api/audits/bulk', { lead_ids: added.created.filter((c) => c.website).map((c) => c.id) });
      toast(`${plural(res.queued, 'website')} queued for an audit.`);
      navigate(`/tools/audit${res.batch ? `?batch=${res.batch}` : ''}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const withSite = added?.created.filter((c) => c.website).length ?? 0;
  const noSite = results.filter((r) => !r.hasWebsite).length;
  return (
    <section className="finder-results" aria-labelledby="h-results">
      <div className="card-head">
        <h2 id="h-results">
          {finderCategory(search.category)?.label ?? search.category} near {search.area || search.place_label}
        </h2>
        <span className="small muted">
          {plural(results.length, 'business', 'businesses')} · {noSite} without a website{search.truncated ? ' · more exist: use a smaller radius' : ''}
          {data.cached ? ' · from the last 24 hours' : ''}
        </span>
      </div>
      {added ? (
        <Notice
          tone="ok"
          title={`${plural(added.created.length, 'lead')} added${added.skipped.length ? `, ${added.skipped.length} skipped (already a lead or client)` : ''}.`}
          action={
            <div className="actions">
              {withSite ? (
                <button type="button" className="btn small primary" onClick={() => void auditNew()}>
                  <Icon name="audit" /> Audit {plural(withSite, 'website')}
                </button>
              ) : null}
              <Link to="/leads?contacted=never" className="btn small">
                Open leads
              </Link>
            </div>
          }
        />
      ) : null}
      <div className="toolbar finder-filters" role="group" aria-label="Filter results">
        <div className="grow">
          <TextField label="Filter by name or address" type="search" value={text} onChange={setText} />
        </div>
        <Checkbox label="Only businesses without a website" checked={noWebsite} onChange={setNoWebsite} />
        <Checkbox label="Hide existing leads and clients" checked={hideExisting} onChange={setHideExisting} />
      </div>
      {!shown.length ? (
        <Empty title="Nothing to show">{results.length ? 'Every result is hidden by the filters above.' : 'No businesses found. Try a bigger radius or another category.'}</Empty>
      ) : (
        <TableWrap label="Search results">
          <table className="data finder-table">
            <thead>
              <tr>
                <th scope="col" className="finder-check">
                  <input type="checkbox" aria-label="Select all new businesses shown" checked={allChosen} disabled={!selectable.length} onChange={(e) => setSelected(e.target.checked ? new Set(selectable.map((r) => r.ref)) : new Set())} />
                </th>
                <th scope="col">Business</th>
                <th scope="col">Address</th>
                <th scope="col">Phone</th>
                <th scope="col">Website</th>
                <th scope="col">Already a lead</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.ref}>
                  <td className="finder-check">
                    <input type="checkbox" aria-label={`Select ${r.name}`} checked={selected.has(r.ref)} disabled={!!r.existing} onChange={(e) => toggle(r.ref, e.target.checked)} />
                  </td>
                  <td>
                    <strong>{r.name}</strong>
                    {r.kind ? <div className="small muted">{r.kind}</div> : null}
                  </td>
                  <td className="small">{r.address || r.city}</td>
                  <td className="nowrap">{r.phone}</td>
                  <td>
                    {r.hasWebsite ? (
                      <a href={r.website} target="_blank" rel="noopener noreferrer nofollow" className="finder-site">
                        {r.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ) : (
                      <Badge tone="amber">No website</Badge>
                    )}
                  </td>
                  <td>
                    {r.existing ? (
                      <Link to={`/${r.existing.type === 'lead' ? 'leads' : 'clients'}/${r.existing.id}`}>
                        {r.existing.type === 'lead' ? 'Lead' : 'Client'}: {r.existing.business_name} <span className="small muted">({MATCH_LABEL[r.existing.match]})</span>
                      </Link>
                    ) : (
                      <span className="muted">No</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      <div className="finder-foot">
        <button type="button" className="btn primary" disabled={busy || !chosen.length} onClick={() => void add()}>
          <Icon name="plus" /> Add {chosen.length ? plural(chosen.length, 'lead') : 'as leads'}
        </button>
        <span className="small muted finder-attribution">
          {search.source === 'osm' ? (
            <>
              Map data{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
                © OpenStreetMap contributors
              </a>{' '}
              (ODbL).
            </>
          ) : (
            'Results from Google Maps. Only the place id and the name are saved with a lead.'
          )}
        </span>
      </div>
    </section>
  );
}
