// Retention (docs/DATA-MAP.md §4): the rules and their periods, a dry run that lists exactly what each rule
// would remove, then a confirmed purge of that same list. Invoices, payments, accepted quotes, projects,
// accepted agreements and the audit log are never purged here. Runs are logged with counts only.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, ErrorNotice, Loading, Notice, TableWrap, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorMessage, post, put } from '../../api.ts';
import { formatDate, formatDateTime, plural } from '../../format.ts';
import type { RetentionPlan } from './complianceTypes.ts';

interface RetentionData {
  plan: RetentionPlan;
  runs: Array<{ id: number; at: string; mode: 'dry_run' | 'purge'; counts: Record<string, number>; total: number }>;
}

export function RetentionSection() {
  const { data, error, loading } = useApi<RetentionData>('/api/compliance/retention');
  const [dry, setDry] = useState<{ plan: RetentionPlan; confirm: { token: string; expiresAt: string } | null } | null>(null);
  const [editing, setEditing] = useState(false);
  const [months, setMonths] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [dialog, confirm] = useConfirm();
  if (loading && !data) return <Loading />;
  if (!data) return <ErrorNotice error={error} />;

  const runDry = async () => {
    setBusy(true);
    try {
      setDry(await post<NonNullable<typeof dry>>('/api/compliance/retention/preview'));
      setActionError('');
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const purge = async () => {
    if (!dry?.confirm) return;
    const ok = await confirm({
      title: `Remove ${plural(dry.plan.total, 'record')}?`,
      body: 'Exactly the records listed in the dry run are deleted (or have their contact details cleared). This cannot be undone; older Studio backups age out on their own.',
      confirmLabel: 'Purge now',
      danger: true
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await post<{ total: number }>('/api/compliance/retention/purge', { token: dry.confirm.token });
      toast(`Retention purge done: ${plural(res.total, 'record')} removed.`);
      setDry(null);
      setActionError('');
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const startEdit = () => {
    setMonths(Object.fromEntries(data.plan.rules.map((r) => [r.id, String(r.months)])));
    setEditing(true);
  };
  const saveMonths = async () => {
    try {
      await put('/api/compliance/retention/rules', { months: Object.fromEntries(Object.entries(months).map(([k, v]) => [k, Number(v)])) });
      toast('Retention periods saved.');
      setEditing(false);
      setDry(null);
      setActionError('');
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  const plan = dry?.plan ?? data.plan;
  return (
    <div className="stack" data-testid="compliance-retention">
      <p className="small muted">
        Periods follow docs/DATA-MAP.md §4 and are yours to confirm. Run a dry run first: it lists exactly what would go. The purge removes that same list and nothing else.
      </p>
      <div className="toolbar">
        <button type="button" className="btn primary" disabled={busy} onClick={() => void runDry()} data-testid="retention-dry-run">
          <Icon name="refresh" /> Dry run
        </button>
        {dry?.confirm ? (
          <button type="button" className="btn danger" disabled={busy} onClick={() => void purge()} data-testid="retention-purge">
            <Icon name="trash" /> Purge {plural(dry.plan.total, 'record')}
          </button>
        ) : null}
        <span className="grow" />
        {editing ? (
          <>
            <button type="button" className="btn primary" onClick={() => void saveMonths()}>
              Save periods
            </button>
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={startEdit}>
            <Icon name="edit" /> Change periods
          </button>
        )}
      </div>
      {dry ? (
        <Notice tone={dry.plan.total ? 'warn' : 'ok'} title={dry.plan.total ? `Dry run: ${plural(dry.plan.total, 'record')} would be removed` : 'Dry run: nothing to remove'}>
          Nothing has been removed yet.{dry.confirm ? ` The purge button works for 10 minutes (until ${formatDateTime(dry.confirm.expiresAt)}).` : ''}
        </Notice>
      ) : null}
      <ErrorNotice error={actionError} />
      <TableWrap label="Retention rules">
        <table className="data" data-testid="retention-table">
          <thead>
            <tr>
              <th scope="col">Rule</th>
              <th scope="col">What it covers</th>
              <th scope="col" className="num">
                Months
              </th>
              <th scope="col" className="num">
                {dry ? 'Would remove' : 'Due now'}
              </th>
            </tr>
          </thead>
          <tbody>
            {plan.rules.map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="mono small">{r.code}</span>
                  <div>{r.label}</div>
                </td>
                <td className="small">
                  {r.explain}
                  {dry && r.count ? (
                    <details className="cc-sample">
                      <summary>Show {plural(r.count, 'record')}</summary>
                      <ul>
                        {r.sample.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                        {r.count > r.sample.length ? <li className="muted">and {r.count - r.sample.length} more</li> : null}
                      </ul>
                    </details>
                  ) : null}
                </td>
                <td className="num">
                  {editing ? (
                    <input
                      className="cc-months"
                      type="number"
                      min={r.min}
                      max={r.max}
                      value={months[r.id] ?? ''}
                      onChange={(e) => setMonths((m) => ({ ...m, [r.id]: e.target.value }))}
                      aria-label={`${r.label}: months (${r.min} to ${r.max})`}
                    />
                  ) : (
                    r.months
                  )}
                </td>
                <td className="num">{r.count ? <Badge tone="amber">{r.count}</Badge> : <span className="muted">0</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <section className="card" aria-labelledby="h-kept">
        <h2 className="section-title" id="h-kept">
          Always kept
        </h2>
        <ul className="list-plain">
          {plan.kept.map((k) => (
            <li key={k.what}>
              <span>
                <strong>{k.what}</strong> <span className="small muted">{k.reason}</span>
              </span>
              <span className="nowrap">{k.count}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card" aria-labelledby="h-runs">
        <h2 className="section-title" id="h-runs">
          Recent runs (counts only)
        </h2>
        {data.runs.length ? (
          <ul className="list-plain">
            {data.runs.map((x) => (
              <li key={x.id}>
                <span>
                  {formatDate(x.at)} · {x.mode === 'purge' ? <Badge tone="red">Purge</Badge> : <Badge>Dry run</Badge>}
                </span>
                <span className="small muted">{plural(x.total, 'record')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">No runs yet.</p>
        )}
      </section>
      {dialog}
    </div>
  );
}
