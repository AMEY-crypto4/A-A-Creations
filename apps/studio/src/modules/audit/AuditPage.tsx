// Website audit: check one address, or queue the websites of chosen leads (3 at a time; the queue keeps
// running if you leave this page), and see recent reports.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi } from '../../hooks.ts';
import { errorMessage, fieldErrors, post } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { Badge, ErrorNotice, Link, Loading, Notice, PageHeader, Progress, TableWrap, TextField } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDateTime, plural } from '../../format.ts';
import type { PageProps } from '../types.ts';
import type { AuditList } from './auditTypes.ts';
import { siteName } from './auditTypes.ts';
import { BulkAudit } from './BulkAudit.tsx';
import { ScoreBadge, usePoll } from './auditUi.tsx';
import './audit.css';

const STATUS_LABEL = { queued: 'Waiting', running: 'Checking…', done: 'Done', failed: 'Could not check' } as const;

export function AuditPage({ query }: PageProps) {
  const batch = query.get('batch') ?? '';
  const list = useApi<AuditList>(`/api/audits?limit=50${batch ? `&batch=${encodeURIComponent(batch)}` : ''}`);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [urlError, setUrlError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyQueue = !!list.data && list.data.queue.queued + list.data.queue.running > 0;
  usePoll(busyQueue, list.reload);

  const runOne = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setUrlError('');
    try {
      const res = await post<{ id: number }>('/api/audits', { url });
      navigate(`/tools/audit/${res.id}`);
    } catch (err) {
      setUrlError(fieldErrors(err).url ?? '');
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const q = list.data?.queue;
  const b = list.data?.batch;
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Tools"
        title="Website audit"
        subtitle="A free check of a business's home page: speed, mobile, Google, trust and contact. Use it to start a conversation."
        actions={
          <Link to="/finder" className="btn">
            <Icon name="finder" /> Find leads
          </Link>
        }
      />
      <div className="grid-2">
        <div className="stack">
          <form className="card" onSubmit={runOne} noValidate aria-label="Check one website">
            <h2 className="section-title">Check one website</h2>
            <TextField label="Website address" type="url" value={url} onChange={setUrl} placeholder="https://example.com" maxLength={500} error={urlError} required />
            <ErrorNotice error={urlError ? '' : error} />
            <div className="form-actions">
              <button type="submit" className="btn primary" disabled={busy || !url.trim()}>
                <Icon name="audit" /> Run audit
              </button>
            </div>
            <p className="small muted">Reads the public home page, robots.txt and sitemap only, as a polite robot. Respects robots.txt. Nothing from the page is stored except the findings.</p>
          </form>
          <BulkAudit />
        </div>
        <section className="card" aria-labelledby="h-queue">
          <h2 className="section-title" id="h-queue">
            {batch ? 'This batch' : 'Recent audits'}
          </h2>
          {q && (q.queued || q.running) ? (
            <Notice title={`${plural(q.running + q.queued, 'website')} still to check`}>You can leave this page: the checks keep running while Studio is open.</Notice>
          ) : null}
          {b ? (
            <div className="audit-batch">
              <Progress done={b.done + b.failed} total={b.total} label="Batch progress" />
              <p className="small" data-testid="audit-batch-progress">
                {b.done + b.failed} of {b.total} checked{b.failed ? ` (${b.failed} could not be checked)` : ''}
              </p>
              <Link to="/tools/audit" className="btn small ghost">
                Show all audits
              </Link>
            </div>
          ) : null}
          <ErrorNotice error={list.error} />
          {list.loading && !list.data ? <Loading /> : null}
          {list.data && !list.data.audits.length ? <p className="small muted">No audits yet.</p> : null}
          {list.data && list.data.audits.length ? (
            <TableWrap label="Audits">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">Website</th>
                    <th scope="col">Score</th>
                    <th scope="col">When</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.audits.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link to={`/tools/audit/${a.id}`}>{siteName(a.final_url || a.url)}</Link>
                        {a.lead_name ? <div className="small muted">{a.lead_name}</div> : null}
                      </td>
                      <td className="nowrap">{a.status === 'done' ? <ScoreBadge score={a.score} /> : <Badge tone={a.status === 'failed' ? 'red' : 'blue'}>{STATUS_LABEL[a.status]}</Badge>}</td>
                      <td className="nowrap small">{formatDateTime(a.fetched_at ?? a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : null}
        </section>
      </div>
    </div>
  );
}
