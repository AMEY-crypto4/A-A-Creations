// One rights request: who and what, the 30-day clock, the identity check (never ID documents), matching
// leads and clients, the actions (access export, correction, erasure with an exact preview, consent
// withdrawal), closing with a resolution, and the action log.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useTabTitle } from '../../hooks.ts';
import { Badge, ErrorNotice, Link, Loading, PageHeader, SelectField, TableWrap, TextArea, options, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorMessage, fieldErrors, post } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { formatDate, formatDateTime, plural } from '../../format.ts';
import { DSR_CHANNEL_LABEL, DSR_STATUS_LABEL, VERIFY_METHODS, VERIFY_METHOD_LABEL } from '../../../shared/compliance.ts';
import type { VerifyMethod } from '../../../shared/compliance.ts';
import { STAGE_LABEL } from '../../../shared/constants.ts';
import type { PageProps } from '../types.ts';
import type { DsrDetail } from './complianceTypes.ts';
import { DSR_TONE } from './RequestsSection.tsx';
import { daysLeftBadge } from './OverviewSection.tsx';
import { CorrectionCard, ErasureCard, ExportCard, WithdrawCard } from './RequestActions.tsx';
import './compliance.css';

export function RequestDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const { data, error, loading } = useApi<DsrDetail>(`/api/data-requests/${encodeURIComponent(id)}`);
  useTabTitle(data ? `Request #${data.request.id}` : null);
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  const r = data.request;
  const open = r.status === 'open' || r.status === 'in_progress';
  const base = `/api/data-requests/${r.id}`;
  return (
    <div className="page wide" data-testid="dsr-detail">
      <PageHeader
        eyebrow="Compliance · Rights request"
        title={`#${r.id} ${r.label}`}
        badge={<Badge tone={DSR_TONE[r.status]}>{DSR_STATUS_LABEL[r.status]}</Badge>}
        subtitle={
          <>
            Received {formatDateTime(r.received_at)} via {DSR_CHANNEL_LABEL[r.channel]} · answer by {formatDate(data.clock.due_on)} {open ? daysLeftBadge(data.clock.days_left) : null}
          </>
        }
        actions={
          <Link to="/tools/compliance?tab=requests" className="btn">
            <Icon name="left" /> All requests
          </Link>
        }
      />
      <div className="grid-2">
        <div className="stack">
          <section className="card" aria-labelledby="h-dsr-who">
            <h2 className="section-title" id="h-dsr-who">
              Request
            </h2>
            {r.scrubbed_at ? <p className="small muted">Contact details removed on {formatDate(r.scrubbed_at)} under the retention rules.</p> : null}
            <dl className="kv">
              <dt>Name</dt>
              <dd>{r.name || '-'}</dd>
              <dt>Phone</dt>
              <dd>{r.phone || '-'}</dd>
              <dt>Email</dt>
              <dd>{r.email || '-'}</dd>
              <dt>Message</dt>
              <dd className="cc-pre">{r.message || '-'}</dd>
              {r.notice_version ? (
                <>
                  <dt>Notice version</dt>
                  <dd className="mono">{r.notice_version}</dd>
                </>
              ) : null}
            </dl>
            <VerifyBlock detail={data} base={base} open={open} />
          </section>
          <MatchesCard detail={data} />
          {open ? (
            <>
              <ExportCard detail={data} base={base} />
              <CorrectionCard detail={data} base={base} />
              <ErasureCard detail={data} base={base} />
              <WithdrawCard detail={data} base={base} />
            </>
          ) : null}
          <CloseCard detail={data} base={base} />
        </div>
        <section className="card" aria-labelledby="h-dsr-log">
          <h2 className="section-title" id="h-dsr-log">
            What was done
          </h2>
          {data.actions.length ? (
            <ol className="timeline" data-testid="dsr-actions">
              {data.actions.map((a) => (
                <li key={a.id}>
                  <span className="dot stage" aria-hidden="true" />
                  <div>
                    <div className="when">
                      {formatDateTime(a.at)} · {a.action}
                    </div>
                    <div className="what">{a.summary}</div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="small muted">Nothing yet.</p>
          )}
          <p className="small muted">The log keeps record ids and counts only, never the person's details.</p>
        </section>
      </div>
    </div>
  );
}

function VerifyBlock({ detail, base, open }: { detail: DsrDetail; base: string; open: boolean }) {
  const r = detail.request;
  const [method, setMethod] = useState<VerifyMethod>('reply_from_contact');
  const [error, setError] = useState('');
  if (r.verified_at) {
    return (
      <p className="small cc-verified">
        <Icon name="check" /> Identity checked {formatDateTime(r.verified_at)}: {r.verification_label.toLowerCase()}.
      </p>
    );
  }
  if (!open) return null;
  const save = async () => {
    try {
      await post(`${base}/verify`, { method });
      toast('Identity check recorded.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <div className="inline-form" data-testid="dsr-verify">
      <SelectField label="How you checked who is asking" value={method} onChange={(v) => setMethod(v as VerifyMethod)} options={options(VERIFY_METHODS, VERIFY_METHOD_LABEL)} hint="Needed before export, correction or erasure. Never ask for ID documents." />
      <button type="button" className="btn" onClick={() => void save()}>
        Record check
      </button>
      <ErrorNotice error={error} />
    </div>
  );
}

function MatchesCard({ detail }: { detail: DsrDetail }) {
  const { leads, clients } = detail.matches;
  return (
    <section className="card" aria-labelledby="h-dsr-matches">
      <h2 className="section-title" id="h-dsr-matches">
        Matching records (same phone or email)
      </h2>
      {!leads.length && !clients.length ? <p className="small muted">No lead or client has this phone number or email.</p> : null}
      {leads.length || clients.length ? (
        <TableWrap label="Matching records">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Record</th>
                <th scope="col">Contact</th>
                <th scope="col">Status</th>
                <th scope="col">Linked documents</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={`l${l.id}`}>
                  <td>
                    <Link to={`/leads/${l.id}`} className="inline-link">Lead #{l.id}</Link> {l.business_name}
                  </td>
                  <td>{[l.contact_name, l.phone, l.email].filter(Boolean).join(' · ')}</td>
                  <td>{l.status.replace(/_/g, ' ')}</td>
                  <td className="small muted">{l.client_id ? `Converted to client #${l.client_id}` : '-'}</td>
                </tr>
              ))}
              {clients.map((c) => (
                <tr key={`c${c.id}`}>
                  <td>
                    <Link to={`/clients/${c.id}`} className="inline-link">Client #{c.id}</Link> {c.business_name}
                  </td>
                  <td>{[c.contact_name, c.phone, c.email].filter(Boolean).join(' · ')}</td>
                  <td>{STAGE_LABEL[c.stage as keyof typeof STAGE_LABEL] ?? c.stage}</td>
                  <td className="small">{[c.quotes && plural(c.quotes, 'quote'), c.invoices && plural(c.invoices, 'invoice'), c.projects && plural(c.projects, 'project'), c.proposals && plural(c.proposals, 'proposal')].filter(Boolean).join(', ') || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </section>
  );
}

function CloseCard({ detail, base }: { detail: DsrDetail; base: string }) {
  const r = detail.request;
  const open = r.status === 'open' || r.status === 'in_progress';
  const [status, setStatus] = useState<'done' | 'rejected'>('done');
  const [resolution, setResolution] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await post(`${base}/close`, { status, resolution });
      toast(`Request #${r.id} closed.`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };
  const reopen = async () => {
    try {
      await post(`${base}/status`, { status: 'in_progress' });
      toast('Request reopened.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  if (!open) {
    return (
      <section className="card" aria-labelledby="h-dsr-close">
        <h2 className="section-title" id="h-dsr-close">
          Resolution
        </h2>
        <p className="cc-pre">{r.resolution}</p>
        <p className="small muted">Closed {formatDateTime(r.resolved_at)}.</p>
        <ErrorNotice error={error} />
        {!r.scrubbed_at ? (
          <button type="button" className="btn small" onClick={() => void reopen()}>
            Reopen
          </button>
        ) : null}
      </section>
    );
  }
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="h-dsr-close" data-testid="dsr-close">
      <h2 className="section-title" id="h-dsr-close">
        Close with a resolution
      </h2>
      <div className="form-grid">
        <SelectField label="Outcome" value={status} onChange={(v) => setStatus(v as 'done' | 'rejected')} options={[{ value: 'done', label: 'Done' }, { value: 'rejected', label: 'Refused (say why)' }]} />
      </div>
      <TextArea label="Resolution" value={resolution} onChange={setResolution} rows={3} maxLength={2000} error={errors.resolution} hint="What you did and how you told them (for example: export sent by email on 8 Dec). Shown to no one else." required />
      <ErrorNotice error={error} />
      <div className="form-actions">
        <button type="submit" className="btn primary" data-testid="dsr-close-save">
          Close request
        </button>
      </div>
    </form>
  );
}
