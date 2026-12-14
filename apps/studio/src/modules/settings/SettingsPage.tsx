// Settings: security (password, recovery codes, authenticator), signed-in sessions, backups (with restore
// steps), the audit log, data export and about. Every change here asks for a fresh 6-digit code where it
// matters and is written to the audit log by the server.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi } from '../../hooks.ts';
import { del, download, errorMessage, fieldErrors, post, saveBlob } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { Badge, ErrorNotice, Loading, Notice, PageHeader, SelectField, TableWrap, TextField, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { fileSize, formatDateTime, plural } from '../../format.ts';
import type { AuthStatus } from '../../types.ts';
import type { PageProps } from '../types.ts';

const SECTIONS = [
  ['security', 'Security'],
  ['sessions', 'Sessions'],
  ['backups', 'Backups'],
  ['audit', 'Audit log'],
  ['data', 'Data export'],
  ['about', 'About']
] as const;
type Section = (typeof SECTIONS)[number][0];

function CodeField({ value, onChange, error, label = '6-digit code from your authenticator app' }: { value: string; onChange: (v: string) => void; error?: string; label?: string }) {
  return (
    <TextField
      label={label}
      value={value}
      onChange={(v) => onChange(v.replace(/[^0-9]/g, '').slice(0, 6))}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      error={error}
    />
  );
}

function RecoveryCodesList({ codes }: { codes: string[] }) {
  const save = () => saveBlob(new Blob([`A&A Studio recovery codes\nEach code works once.\n\n${codes.join('\n')}\n`], { type: 'text/plain' }), 'studio-recovery-codes.txt');
  return (
    <Notice tone="warn" title="Save these new recovery codes now">
      <p>Your old codes no longer work. Each code signs you in once if you lose your phone. They are not shown again.</p>
      <ul className="codes" data-testid="new-recovery-codes">
        {codes.map((c) => (
          <li key={c}>
            <code>{c}</code>
          </li>
        ))}
      </ul>
      <button type="button" className="btn small" onClick={save}>
        <Icon name="download" /> Download as text
      </button>
    </Notice>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (next !== again) {
      setErrors({ again: 'The two new passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      const res = await post<{ otherSessionsSignedOut: number }>('/api/auth/password', { currentPassword: current, newPassword: next, code });
      setCurrent('');
      setNext('');
      setAgain('');
      setCode('');
      setErrors({});
      toast(`Password changed.${res.otherSessionsSignedOut ? ` ${plural(res.otherSessionsSignedOut, 'other session')} signed out.` : ''}`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="h-password">
      <h2 className="section-title" id="h-password">
        Change password
      </h2>
      <div className="form-grid">
        <TextField label="Current password" type="password" value={current} onChange={setCurrent} autoComplete="current-password" error={errors.currentPassword} />
        <CodeField value={code} onChange={setCode} error={errors.code} />
        <TextField label="New password" type="password" value={next} onChange={setNext} autoComplete="new-password" hint="At least 12 characters. A short sentence works well." error={errors.newPassword} />
        <TextField label="New password again" type="password" value={again} onChange={setAgain} autoComplete="new-password" error={errors.again} />
      </div>
      <ErrorNotice error={Object.keys(errors).length ? '' : error} />
      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={busy || !current || !next || code.length !== 6}>
          Change password
        </button>
        <span className="small muted">Other signed-in sessions are signed out.</span>
      </div>
    </form>
  );
}

function RecoveryForm({ remaining }: { remaining: number | null }) {
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await post<{ recoveryCodes: string[] }>('/api/auth/recovery-codes', { code });
      setCodes(res.recoveryCodes);
      setCode('');
    } catch (err) {
      setError(fieldErrors(err).code ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="h-recovery">
      <h2 className="section-title" id="h-recovery">
        Recovery codes
      </h2>
      <p>
        {remaining === null ? '' : <Badge tone={remaining <= 3 ? 'red' : 'green'}>{plural(remaining, 'code')} left</Badge>} Recovery codes let you sign in if you lose
        your phone. Making new ones cancels the old ones.
      </p>
      {codes ? <RecoveryCodesList codes={codes} /> : null}
      <div className="inline-form">
        <CodeField value={code} onChange={setCode} error={error} />
        <button type="submit" className="btn" disabled={busy || code.length !== 6}>
          <Icon name="refresh" /> Make new codes
        </button>
      </div>
    </form>
  );
}

interface TotpStart {
  resetId: string;
  secret: string;
  secretFormatted: string;
  qrDataUrl: string;
}

function TotpReset() {
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<TotpStart | null>(null);
  const [newCode, setNewCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const start = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setPending(await post<TotpStart>('/api/auth/totp/start', { code }));
      setCode('');
    } catch (err) {
      setError(fieldErrors(err).code ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const finish = async (e: FormEvent) => {
    e.preventDefault();
    if (!pending) return;
    setBusy(true);
    setError('');
    try {
      const res = await post<{ otherSessionsSignedOut: number }>('/api/auth/totp/finish', { resetId: pending.resetId, code: newCode });
      setPending(null);
      setNewCode('');
      toast(`Authenticator changed.${res.otherSessionsSignedOut ? ` ${plural(res.otherSessionsSignedOut, 'other session')} signed out.` : ''}`);
    } catch (err) {
      setError(fieldErrors(err).code ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card" aria-labelledby="h-totp">
      <h2 className="section-title" id="h-totp">
        Authenticator app
      </h2>
      {!pending ? (
        <form onSubmit={start} noValidate aria-label="Start moving to a new authenticator">
          <p className="small muted">Moving to a new phone? Confirm with a code from the current app, then scan the new QR code.</p>
          <div className="inline-form">
            <CodeField value={code} onChange={setCode} error={error} label="Code from the current app" />
            <button type="submit" className="btn" disabled={busy || code.length !== 6}>
              Set up a new authenticator
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={finish} noValidate aria-label="Finish moving to a new authenticator">
          <div className="qr-box">
            <img src={pending.qrDataUrl} alt="QR code for the new authenticator" width={180} height={180} />
            <div>
              <p className="small">Or type this key into the app:</p>
              <code className="secret">{pending.secretFormatted}</code>
            </div>
          </div>
          <div className="inline-form">
            <CodeField value={newCode} onChange={setNewCode} error={error} label="Code from the new app" />
            <button type="submit" className="btn primary" disabled={busy || newCode.length !== 6}>
              Switch to the new app
            </button>
            <button type="button" className="btn ghost" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function SecuritySection() {
  const { data } = useApi<AuthStatus>('/api/auth/status');
  return (
    <div className="stack">
      {data ? (
        <Notice tone="info" title="How Studio protects your data">
          Studio only listens on this computer (127.0.0.1). Sign-in needs your password and a 6-digit code. You are signed out after {data.idleTimeoutMinutes} minutes
          without activity and after {data.absoluteTimeoutHours} hours in any case. Five wrong tries lock sign-in for 15 minutes.
        </Notice>
      ) : null}
      <PasswordForm />
      <RecoveryForm remaining={data?.recoveryCodesRemaining ?? null} />
      <TotpReset />
    </div>
  );
}

interface SessionInfo {
  id: number;
  created_at: number;
  last_seen_at: number;
  user_agent: string;
  current: boolean;
  expires_at: number;
}

function browserName(ua: string): string {
  const m = /(Edg|Chrome|Firefox|Safari)\/[\d.]+/.exec(ua);
  const os = /Windows|Mac OS X|Android|iPhone|Linux/.exec(ua)?.[0] ?? '';
  const name = m ? ({ Edg: 'Edge', Chrome: 'Chrome', Firefox: 'Firefox', Safari: 'Safari' } as Record<string, string>)[m[1] ?? ''] : 'Browser';
  return `${name}${os ? ` on ${os.replace('Mac OS X', 'macOS')}` : ''}`;
}

function SessionsSection() {
  const { data, error, loading } = useApi<{ sessions: SessionInfo[] }>('/api/auth/sessions');
  const [confirmDialog, confirm] = useConfirm();
  const others = (data?.sessions ?? []).filter((s) => !s.current).length;
  const revokeOthers = async () => {
    const ok = await confirm({ title: 'Sign out everywhere else?', body: 'Every other browser signed in to Studio is signed out.', confirmLabel: 'Sign out others' });
    if (!ok) return;
    try {
      const res = await post<{ signedOut: number }>('/api/auth/sessions/revoke-others');
      toast(`${plural(res.signedOut, 'session')} signed out.`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const revoke = async (s: SessionInfo) => {
    try {
      await del(`/api/auth/sessions/${s.id}`);
      toast('Session signed out.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <section className="card" aria-labelledby="h-sessions">
      <div className="card-head">
        <h2 id="h-sessions">Signed-in sessions</h2>
        <button type="button" className="btn small" disabled={!others} onClick={() => void revokeOthers()}>
          <Icon name="logout" /> Sign out all others
        </button>
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <TableWrap label="Sessions">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Browser</th>
                <th scope="col">Signed in</th>
                <th scope="col">Last active</th>
                <th scope="col">Ends</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.sessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    {browserName(s.user_agent)} {s.current ? <Badge tone="green">This browser</Badge> : null}
                  </td>
                  <td className="nowrap">{formatDateTime(s.created_at)}</td>
                  <td className="nowrap">{formatDateTime(s.last_seen_at)}</td>
                  <td className="nowrap">{formatDateTime(s.expires_at)}</td>
                  <td>
                    {!s.current ? (
                      <button type="button" className="btn small" onClick={() => void revoke(s)}>
                        Sign out
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
      {confirmDialog}
    </section>
  );
}

interface BackupInfo {
  file: string;
  size: number;
  created_at: string;
}

function BackupsSection() {
  const { data, error, loading } = useApi<{ backups: BackupInfo[]; keep: number; dir: string }>('/api/settings/backups');
  const about = useApi<{ dataDir: string }>('/api/settings/about', { live: false });
  const [busy, setBusy] = useState(false);
  const backupNow = async () => {
    setBusy(true);
    try {
      const res = await post<{ backup: BackupInfo }>('/api/settings/backups');
      toast(`Backup saved: ${res.backup.file}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <section className="card" aria-labelledby="h-backups">
        <div className="card-head">
          <h2 id="h-backups">Backups</h2>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void backupNow()}>
            <Icon name="backup" /> Back up now
          </button>
        </div>
        <p className="small muted">
          Studio makes a backup every day while it runs and keeps the newest {data?.keep ?? 30}. Copy the backups folder to a USB drive or cloud folder now and then.
        </p>
        <ErrorNotice error={error} />
        {loading && !data ? <Loading /> : null}
        {data ? (
          <>
            <p className="small">
              Folder: <code>{data.dir}</code>
            </p>
            {data.backups.length ? (
              <TableWrap label="Backups">
                <table className="data" data-testid="backups-table">
                  <thead>
                    <tr>
                      <th scope="col">File</th>
                      <th scope="col">Made</th>
                      <th scope="col" className="num">
                        Size
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.backups.map((b) => (
                      <tr key={b.file}>
                        <td>
                          <code>{b.file}</code>
                        </td>
                        <td className="nowrap">{formatDateTime(b.created_at)}</td>
                        <td className="num">{fileSize(b.size)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <p className="muted">No backups yet.</p>
            )}
          </>
        ) : null}
      </section>
      <section className="card" aria-labelledby="h-restore">
        <h2 className="section-title" id="h-restore">
          Restore a backup
        </h2>
        <ol className="steps-list">
          <li>Stop Studio (close the terminal window, or press Ctrl+C in it).</li>
          <li>
            Open the data folder{about.data ? (
              <>
                {' '}
                <code>{about.data.dataDir}</code>
              </>
            ) : null}
            . Move <code>studio.sqlite</code> and any <code>studio.sqlite-wal</code> / <code>studio.sqlite-shm</code> files somewhere safe.
          </li>
          <li>
            Copy the backup you want from <code>backups</code> into the data folder and rename it to <code>studio.sqlite</code>.
          </li>
          <li>Start Studio again and sign in. The audit log shows what happened before the backup was made.</li>
        </ol>
      </section>
    </div>
  );
}

interface AuditEntry {
  id: number;
  at: string;
  actor_type: string;
  actor_id: number | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  result: string;
  details: string | null;
}

function AuditSection() {
  const [action, setAction] = useState('');
  const [result, setResult] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
  const qs = new URLSearchParams(Object.entries({ action, result, from, to, page: page ? String(page) : '' }).filter(([, v]) => v)).toString();
  const { data, error, loading } = useApi<{ entries: AuditEntry[]; total: number; page: number; size: number; actions: string[] }>(`/api/settings/audit${qs ? `?${qs}` : ''}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  const filter = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(0);
  };
  return (
    <section className="card" aria-labelledby="h-audit">
      <h2 className="section-title" id="h-audit">
        Audit log
      </h2>
      <p className="small muted">Every sign-in, change, export and backup. Entries cannot be edited or deleted, even by Studio itself.</p>
      <div className="toolbar" role="search" aria-label="Filter the audit log">
        <SelectField label="Action" value={action} onChange={filter(setAction)} placeholder="All actions" options={(data?.actions ?? []).map((a) => ({ value: a, label: a.replace(/_/g, ' ') }))} />
        <SelectField
          label="Result"
          value={result}
          onChange={filter(setResult)}
          placeholder="Any result"
          options={[
            { value: 'ok', label: 'OK' },
            { value: 'denied', label: 'Denied' },
            { value: 'failed', label: 'Failed' }
          ]}
        />
        <TextField label="From" type="date" value={from} onChange={filter(setFrom)} />
        <TextField label="To" type="date" value={to} onChange={filter(setTo)} />
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <>
          <TableWrap label="Audit log entries">
            <table className="data audit">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Action</th>
                  <th scope="col">Result</th>
                  <th scope="col">Target</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.id}>
                    <td className="nowrap">{formatDateTime(e.at)}</td>
                    <td className="nowrap">{e.action.replace(/_/g, ' ')}</td>
                    <td>
                      <Badge tone={e.result === 'ok' ? 'green' : 'red'}>{e.result}</Badge>
                    </td>
                    <td className="nowrap">{e.target_type ? `${e.target_type}${e.target_id ? ` #${e.target_id}` : ''}` : ''}</td>
                    <td className="mono small details-cell">{e.details && e.details !== '{}' ? e.details : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <div className="pager">
            <span className="small muted">
              {plural(data.total, 'entry', 'entries')} · page {data.page + 1} of {pages}
            </span>
            <button type="button" className="btn small" disabled={page === 0} onClick={() => setPage(page - 1)}>
              <Icon name="left" /> Newer
            </button>
            <button type="button" className="btn small" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
              Older <Icon name="right" />
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

function DataSection() {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await download('POST', '/api/settings/export', {}, 'studio-export.json');
      toast('Export downloaded.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card" aria-labelledby="h-export">
      <h2 className="section-title" id="h-export">
        Export all data
      </h2>
      <p>
        One JSON file with every lead, client, quote, invoice, project and the audit log, for your own records or to move to another tool. Passwords, authenticator
        secrets, recovery codes and session tokens are left out.
      </p>
      <Notice tone="warn" title="Keep the file private">
        It contains client names, phone numbers and your bank details. Do not email it or put it in a shared folder.
      </Notice>
      <div className="form-actions">
        <button type="button" className="btn primary" disabled={busy} onClick={() => void run()}>
          <Icon name="download" /> Download JSON export
        </button>
      </div>
    </section>
  );
}

function AboutSection() {
  const { data, error, loading } = useApi<{ version: string; node: string; sqlite: string; dataDir: string; businessJson: string; migrations: Array<{ id: number; name: string; applied_at: string }>; listening: string; remote: { address: string; logins: string[] } | null }>(
    '/api/settings/about',
    { live: false }
  );
  if (loading && !data) return <Loading />;
  if (!data) return <ErrorNotice error={error} />;
  return (
    <section className="card" aria-labelledby="h-about">
      <h2 className="section-title" id="h-about">
        About Studio
      </h2>
      <dl className="kv">
        <dt>Version</dt>
        <dd>{data.version}</dd>
        <dt>Address</dt>
        <dd>
          <code>{data.listening}</code> (this computer only)
        </dd>
        <dt>Remote access</dt>
        <dd>
          {data.remote ? (
            <>
              On: <code>{data.remote.address}</code> through Tailscale, for {data.remote.logins.join(', ')} only
            </>
          ) : (
            'Off. Studio opens on this computer only.'
          )}
        </dd>
        <dt>Data folder</dt>
        <dd>
          <code>{data.dataDir}</code>
        </dd>
        <dt>Business profile file</dt>
        <dd>
          <code>{data.businessJson}</code>
        </dd>
        <dt>Node.js</dt>
        <dd>{data.node}</dd>
        <dt>SQLite</dt>
        <dd>{data.sqlite}</dd>
        <dt>Database migrations</dt>
        <dd>
          <ul className="list-plain small">
            {data.migrations.map((m) => (
              <li key={m.id}>
                <code>{m.name}</code> <span className="muted">{formatDateTime(m.applied_at)}</span>
              </li>
            ))}
          </ul>
        </dd>
      </dl>
    </section>
  );
}

export function SettingsPage({ query }: PageProps) {
  const initial = query.get('tab');
  const [section, setSection] = useState<Section>(SECTIONS.some(([id]) => id === initial) ? (initial as Section) : 'security');
  return (
    <div className="page">
      <PageHeader eyebrow="Studio" title="Settings" subtitle="Security, sessions, backups, the audit log and your data." />
      <nav className="inline-tabs" aria-label="Settings sections">
        {SECTIONS.map(([id, label]) => (
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)} data-testid={`settings-${id}`}>
            {label}
          </button>
        ))}
      </nav>
      {section === 'security' ? <SecuritySection /> : null}
      {section === 'sessions' ? <SessionsSection /> : null}
      {section === 'backups' ? <BackupsSection /> : null}
      {section === 'audit' ? <AuditSection /> : null}
      {section === 'data' ? <DataSection /> : null}
      {section === 'about' ? <AboutSection /> : null}
    </div>
  );
}
