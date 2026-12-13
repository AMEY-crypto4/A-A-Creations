// One incident: live notice clocks with a tick box per notice (time recorded), the record itself, templates A
// to D filled from it (copy into email or WhatsApp; Studio never sends anything) and lessons + close.
import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useTabTitle } from '../../hooks.ts';
import { Badge, ErrorNotice, Link, Loading, PageHeader, TextArea, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorMessage, post, put } from '../../api.ts';
import { formatDateTime } from '../../format.ts';
import { BREACH_DATA_LABEL, BREACH_ROLE_LABEL, BREACH_SYSTEM_LABEL } from '../../../shared/compliance.ts';
import type { BreachClock } from '../../../shared/compliance.ts';
import type { PageProps } from '../types.ts';
import type { Breach, BreachTemplate } from './complianceTypes.ts';
import { BreachForm, breachBody, breachValues } from './BreachForm.tsx';
import { Countdown } from './Countdown.tsx';
import { DateTimeField } from './DateTimeField.tsx';
import './compliance.css';

export function BreachDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const { data, error, loading } = useApi<{ now: string; breach: Breach; templates: BreachTemplate[] }>(`/api/compliance/breaches/${encodeURIComponent(id)}`);
  useTabTitle(data ? `Incident #${data.breach.id}` : null);
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  const b = data.breach;
  const base = `/api/compliance/breaches/${b.id}`;
  const open = b.status === 'open';
  return (
    <div className="page wide" data-testid="breach-detail">
      <PageHeader
        eyebrow="Compliance · Breach log"
        title={`#${b.id} ${b.title}`}
        badge={open ? <Badge tone="red">Open</Badge> : <Badge tone="green">Closed</Badge>}
        subtitle={
          <>
            Became aware {formatDateTime(b.aware_at)} · {BREACH_ROLE_LABEL[b.role]}
            {b.client_name ? ` · ${b.client_name}` : ''}
          </>
        }
        actions={
          <Link to="/tools/compliance?tab=breaches" className="btn">
            <Icon name="left" /> Breach log
          </Link>
        }
      />
      <div className="grid-2">
        <div className="stack">
          <section className="card" aria-labelledby="h-clocks">
            <h2 className="section-title" id="h-clocks">
              Notices and their clocks
            </h2>
            <ul className="cc-notices" data-testid="breach-clocks">
              {b.clocks.map((c) => (
                <NoticeRow key={c.kind} clock={c} base={base} open={open} />
              ))}
            </ul>
          </section>
          <section className="card" aria-labelledby="h-incident">
            <h2 className="section-title" id="h-incident">
              The incident
            </h2>
            {open ? (
              <BreachForm
                key={b.updated_at}
                initial={breachValues(b)}
                submitLabel="Save changes"
                showFollowUp
                onSubmit={async (v) => {
                  await put(base, breachBody(v));
                  toast('Incident saved.');
                }}
              />
            ) : (
              <dl className="kv">
                <dt>Detected</dt>
                <dd>{formatDateTime(b.detected_at)}</dd>
                <dt>Description</dt>
                <dd className="cc-pre">{b.description || '-'}</dd>
                <dt>Data</dt>
                <dd>{b.data_categories.map((d) => BREACH_DATA_LABEL[d]).join(', ') || '-'}</dd>
                <dt>Systems</dt>
                <dd>{b.systems.map((s) => BREACH_SYSTEM_LABEL[s]).join(', ') || '-'}</dd>
                <dt>People affected</dt>
                <dd>{b.people_affected}</dd>
                <dt>Contained by</dt>
                <dd className="cc-pre">{b.mitigation || '-'}</dd>
                <dt>Cause</dt>
                <dd className="cc-pre">{b.cause || '-'}</dd>
                <dt>Remedial steps</dt>
                <dd className="cc-pre">{b.remediation || '-'}</dd>
              </dl>
            )}
          </section>
          <CloseCard breach={b} base={base} />
        </div>
        <section className="card" aria-labelledby="h-templates">
          <h2 className="section-title" id="h-templates">
            Templates (docs/INCIDENT-RESPONSE.md §4)
          </h2>
          <p className="small muted">Filled from this record. Replace every {'{{…}}'} before sending. Copy the text into email or WhatsApp; Studio sends nothing.</p>
          <div className="stack">
            {data.templates.map((t) => (
              <Template key={t.id} t={t} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function NoticeRow({ clock, base, open }: { clock: BreachClock; base: string; open: boolean }) {
  const [at, setAt] = useState('');
  const [error, setError] = useState('');
  const id = useId();
  const set = async (sent: boolean) => {
    try {
      await post(`${base}/notice`, { kind: clock.kind, sent, at: sent && at ? at : null });
      setAt('');
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const disabled = !open || (!clock.applies && !clock.sentAt);
  return (
    <li className="cc-notice">
      <div className="cc-notice-main">
        <label className="check" htmlFor={id}>
          <input id={id} type="checkbox" checked={!!clock.sentAt} disabled={disabled} onChange={(e) => void set(e.target.checked)} data-testid={`notice-${clock.kind}`} />
          <span>
            <strong>{clock.label}</strong>
            <span className="small muted"> · {clock.deadline} · {clock.basis}</span>
          </span>
        </label>
        <Countdown clock={clock} />
      </div>
      {open && !clock.sentAt && clock.applies ? (
        <details className="cc-sent-at">
          <summary>Sent earlier? Set the time first</summary>
          <DateTimeField label="Sent at" value={at} onChange={setAt} hint="Then tick the box. Left empty, the time is now." />
        </details>
      ) : null}
      <ErrorNotice error={error} />
    </li>
  );
}

function Template({ t }: { t: BreachTemplate }) {
  const id = useId();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(t.text);
      toast(`Template ${t.id} copied.`);
    } catch {
      toast('Copy failed: select the text and copy it by hand.', 'error');
    }
  };
  return (
    <div className="cc-template">
      <div className="card-head">
        <label htmlFor={id}>
          <strong>
            {t.id}. {t.title}
          </strong>
          <span className="small muted"> · {t.when}</span>
        </label>
        <button type="button" className="btn small" onClick={() => void copy()} data-testid={`copy-template-${t.id}`}>
          Copy text
        </button>
      </div>
      <textarea id={id} className="cc-template-text" readOnly rows={8} value={t.text} />
    </div>
  );
}

function CloseCard({ breach, base }: { breach: Breach; base: string }) {
  const [lessons, setLessons] = useState(breach.lessons);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await post(`${base}/close`, { lessons, remediation: '' });
      toast('Incident closed.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const reopen = async () => {
    try {
      await post(`${base}/reopen`);
      toast('Incident reopened.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  if (breach.status === 'closed') {
    return (
      <section className="card" aria-labelledby="h-lessons">
        <h2 className="section-title" id="h-lessons">
          Lessons
        </h2>
        <p className="cc-pre">{breach.lessons}</p>
        <p className="small muted">Closed {formatDateTime(breach.closed_at)}.</p>
        <ErrorNotice error={error} />
        <button type="button" className="btn small" onClick={() => void reopen()}>
          Reopen
        </button>
      </section>
    );
  }
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="h-lessons" data-testid="breach-close">
      <h2 className="section-title" id="h-lessons">
        Lessons and close
      </h2>
      <TextArea label="What we learned and changed" value={lessons} onChange={setLessons} rows={3} maxLength={4000} hint="Add new risks to docs/security/RISK-REGISTER.md. Review at the next quarterly review." required />
      <ErrorNotice error={error} />
      <div className="form-actions">
        <button type="submit" className="btn primary" data-testid="breach-close-save">
          Close incident
        </button>
      </div>
    </form>
  );
}
