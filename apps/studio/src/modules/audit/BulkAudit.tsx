// Bulk audit: pick leads that have a website and queue their audits (at most 200 at once).
import { useMemo, useState } from 'react';
import { useApi } from '../../hooks.ts';
import { errorMessage, post } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { Checkbox, ErrorNotice, Link, Loading, TableWrap, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, plural } from '../../format.ts';
import { AUDIT_BULK_MAX } from '../../../shared/finder.ts';
import { ScoreBadge } from './auditUi.tsx';
import { siteName } from './auditTypes.ts';

interface Candidate {
  id: number;
  business_name: string;
  website: string;
  website_score: number | null;
  do_not_contact: number;
  last_audit_at: string | null;
}

export function BulkAudit() {
  const { data, error, loading } = useApi<{ leads: Candidate[] }>('/api/audits/candidates');
  const [onlyNew, setOnlyNew] = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const shown = useMemo(() => (data?.leads ?? []).filter((l) => !onlyNew || !l.last_audit_at), [data, onlyNew]);
  const chosen = shown.filter((l) => selected.has(l.id)).slice(0, AUDIT_BULK_MAX);
  const all = shown.length > 0 && shown.every((l) => selected.has(l.id));

  const toggle = (id: number, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const run = async () => {
    setBusy(true);
    try {
      const res = await post<{ batch: string; queued: number; skipped: unknown[] }>('/api/audits/bulk', { lead_ids: chosen.map((l) => l.id) });
      toast(`${plural(res.queued, 'website')} queued${res.skipped.length ? `, ${res.skipped.length} skipped` : ''}.`);
      setSelected(new Set());
      if (res.batch) navigate(`/tools/audit?batch=${res.batch}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="h-bulk">
      <h2 className="section-title" id="h-bulk">
        Check your leads' websites
      </h2>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.leads.length ? (
        <p className="small muted">
          No open leads with a website yet. <Link to="/finder">Find leads</Link> or add a website on a lead.
        </p>
      ) : null}
      {data && data.leads.length ? (
        <>
          <Checkbox label="Only leads not checked yet" checked={onlyNew} onChange={setOnlyNew} />
          {shown.length ? (
            <TableWrap label="Leads with a website">
              <table className="data audit-pick">
                <thead>
                  <tr>
                    <th scope="col" className="audit-check">
                      <input type="checkbox" aria-label="Select all leads shown" checked={all} onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((l) => l.id)) : new Set())} />
                    </th>
                    <th scope="col">Lead</th>
                    <th scope="col">Last check</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l) => (
                    <tr key={l.id}>
                      <td className="audit-check">
                        <input type="checkbox" aria-label={`Select ${l.business_name}`} checked={selected.has(l.id)} onChange={(e) => toggle(l.id, e.target.checked)} />
                      </td>
                      <td>
                        <Link to={`/leads/${l.id}`}>{l.business_name}</Link>
                        <div className="small muted audit-site">{siteName(l.website)}</div>
                      </td>
                      <td className="nowrap small">{l.last_audit_at ? <>{formatDate(l.last_audit_at.slice(0, 10))} <ScoreBadge score={l.website_score} /></> : <span className="muted">Never</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <p className="small muted">Every lead with a website has been checked. Untick the box to check again.</p>
          )}
          <div className="form-actions">
            <button type="button" className="btn primary" disabled={busy || !chosen.length} onClick={() => void run()}>
              <Icon name="audit" /> Audit {chosen.length ? plural(chosen.length, 'website') : 'selected'}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
