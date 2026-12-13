// What's due: open rights requests (days left of 30), open incidents with their live notice clocks, retention
// removals waiting and the quarterly ISMS self-review (docs/security/ISMS.md §8) with last-done dates.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Checkbox, Empty, ErrorNotice, Link, Loading, TextArea, TextField, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorMessage, fieldErrors, post } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { formatDate, formatDateTime, plural, todayIso } from '../../format.ts';
import { DSR_CHANNEL_LABEL } from '../../../shared/compliance.ts';
import type { Overview, ReviewStatus } from './complianceTypes.ts';
import type { ComplianceSection } from './CompliancePage.tsx';
import { Countdown } from './Countdown.tsx';

export function daysLeftBadge(days: number) {
  if (days < 0) return <Badge tone="red">{plural(-days, 'day')} late</Badge>;
  if (days <= 7) return <Badge tone="amber">{plural(days, 'day')} left</Badge>;
  return <Badge tone="blue">{plural(days, 'day')} left</Badge>;
}

function Stat({ label, value, note, onClick, testId }: { label: string; value: string; note: string; onClick: () => void; testId: string }) {
  return (
    <button type="button" className="card stat-card cc-stat" onClick={onClick} data-testid={testId}>
      <span className="stat">
        <span className="stat-label">{label}</span>
        <span className="stat-value">{value}</span>
        <span className="small muted">{note}</span>
      </span>
    </button>
  );
}

export function OverviewSection({ go }: { go: (s: ComplianceSection) => void }) {
  const { data, error, loading } = useApi<Overview>('/api/compliance/overview');
  if (loading && !data) return <Loading />;
  if (!data) return <ErrorNotice error={error} />;
  const nextDue = data.requests.slice().sort((a, b) => a.days_left - b.days_left)[0];
  return (
    <div className="stack" data-testid="compliance-overview">
      <section className="grid-cards stats" aria-label="What's due">
        <Stat label="Open rights requests" value={String(data.requests.length)} note={nextDue ? `Next due ${formatDate(nextDue.due_on)}` : 'Nothing waiting'} onClick={() => go('requests')} testId="stat-requests" />
        <Stat label="Open incidents" value={String(data.breaches.length)} note={data.breaches.length ? 'Check the notice clocks below' : 'None recorded'} onClick={() => go('breaches')} testId="stat-breaches" />
        <Stat label="Due for removal" value={String(data.retention.total)} note={data.retention.last_purge_at ? `Last purge ${formatDate(data.retention.last_purge_at)}` : 'No purge run yet'} onClick={() => go('retention')} testId="stat-retention" />
        <Stat label="Consent records" value={`${data.consent.given} given`} note={`${data.consent.withdrawn} withdrawn`} onClick={() => go('consent')} testId="stat-consent" />
      </section>

      <div className="grid-2">
        <div className="stack">
          <section className="card" aria-labelledby="h-due-requests">
            <div className="card-head">
              <h2 id="h-due-requests">Rights requests</h2>
              <button type="button" className="btn small" onClick={() => go('requests')}>
                All requests
              </button>
            </div>
            {data.requests.length ? (
              <ul className="list-plain cc-links" aria-label="Open rights requests">
                {data.requests.map((r) => (
                  <li key={r.id}>
                    <span>
                      <Link to={`/tools/compliance/requests/${r.id}`}>
                        #{r.id} {r.label}
                      </Link>{' '}
                      <span className="small muted">via {DSR_CHANNEL_LABEL[r.channel]}, due {formatDate(r.due_on)}</span>
                    </span>
                    {daysLeftBadge(r.days_left)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">No open requests. Answer each within 30 days of receiving it.</p>
            )}
          </section>

          <section className="card" aria-labelledby="h-due-breaches">
            <div className="card-head">
              <h2 id="h-due-breaches">Open incidents</h2>
              <button type="button" className="btn small" onClick={() => go('breaches')}>
                Breach log
              </button>
            </div>
            {data.breaches.length ? (
              data.breaches.map((b) => (
                <div key={b.id} className="cc-incident">
                  <Link to={`/tools/compliance/breaches/${b.id}`}>
                    #{b.id} {b.title}
                  </Link>
                  <div className="small muted">Became aware {formatDateTime(b.aware_at)}</div>
                  <ul className="list-plain" aria-label={`Notice clocks for incident ${b.id}`}>
                    {b.clocks
                      .filter((c) => c.applies)
                      .map((c) => (
                        <li key={c.kind}>
                          <span>{c.label}</span>
                          <Countdown clock={c} />
                        </li>
                      ))}
                  </ul>
                </div>
              ))
            ) : (
              <p className="small muted">No open incidents. Record one as soon as you become aware: the clocks start then.</p>
            )}
          </section>

          <section className="card" aria-labelledby="h-due-retention">
            <div className="card-head">
              <h2 id="h-due-retention">Retention</h2>
              <button type="button" className="btn small" onClick={() => go('retention')}>
                Dry run
              </button>
            </div>
            {data.retention.rules.length ? (
              <ul className="list-plain" aria-label="Records past their retention period">
                {data.retention.rules.map((r) => (
                  <li key={r.id}>
                    <span>{r.label}</span>
                    <Badge tone="amber">{r.count}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">Nothing is past its retention period.</p>
            )}
          </section>
        </div>
        <ReviewCard status={data.review} />
      </div>
    </div>
  );
}

function ReviewCard({ status }: { status: ReviewStatus }) {
  const [open, setOpen] = useState(false);
  const [doneOn, setDoneOn] = useState(todayIso());
  const [items, setItems] = useState<string[]>([]);
  const [restore, setRestore] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await post('/api/compliance/reviews', { done_on: doneOn, items, restore_tested_on: restore || null, notes });
      toast('Quarterly review recorded.');
      setOpen(false);
      setItems([]);
      setNotes('');
      setErrors({});
      setError('');
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card" aria-labelledby="h-review" data-testid="review-card">
      <div className="card-head">
        <h2 id="h-review">Quarterly self-review</h2>
        {status.overdue ? <Badge tone="red">Due {formatDate(status.next_due_on)}</Badge> : <Badge tone="green">Next {formatDate(status.next_due_on)}</Badge>}
      </div>
      <p className="small muted">
        ISMS §8 checklist, every three months. Last done: {status.last_done_on ? formatDate(status.last_done_on) : 'never'}.{' '}
        <Link to="/tools/compliance/documents/isms-review/print">Printable sheet</Link>
      </p>
      {!open ? (
        <>
          <ul className="list-plain" aria-label="Review items and when each was last done">
            {status.items.map((i) => (
              <li key={i.id}>
                <span>{i.label}</span>
                <span className="small muted nowrap">{i.last_done ? formatDate(i.last_done) : 'never'}</span>
              </li>
            ))}
          </ul>
          <div className="form-actions">
            <button type="button" className="btn primary" onClick={() => setOpen(true)}>
              <Icon name="check" /> Record a review
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} noValidate className="stack">
          <fieldset className="cc-fieldset">
            <legend>Done this quarter</legend>
            {status.items.map((i) => (
              <Checkbox key={i.id} label={i.label} checked={items.includes(i.id)} onChange={(on) => setItems((xs) => (on ? [...xs, i.id] : xs.filter((x) => x !== i.id)))} />
            ))}
          </fieldset>
          <div className="form-grid">
            <TextField label="Review date" type="date" value={doneOn} onChange={setDoneOn} max={todayIso()} error={errors.done_on} required />
            <TextField label="Backup restore tested on" type="date" value={restore} onChange={setRestore} max={todayIso()} error={errors.restore_tested_on} />
          </div>
          <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} maxLength={2000} hint="Risks or incidents to follow up. No personal data." />
          <ErrorNotice error={error} />
          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={busy}>
              Save review
            </button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
