// Consent register (read-only): who, purpose, notice version, when, source, withdrawn when. Built from the
// consent fields on leads and clients and the hashed website evidence. Filter, export to CSV (formula-safe on
// the server) and record a withdrawal that someone asked for by WhatsApp, email, phone or in person.
import { useEffect, useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Dialog, Empty, ErrorNotice, Link, Loading, SelectField, TableWrap, TextField, options, toast } from '../../components/ui.tsx';
import type { Tone } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { download, errorMessage, post } from '../../api.ts';
import { formatDateTime } from '../../format.ts';
import {
  CONSENT_PURPOSES,
  CONSENT_PURPOSE_LABEL,
  CONSENT_STATUSES,
  CONSENT_STATUS_LABEL,
  WITHDRAW_CHANNELS,
  WITHDRAW_CHANNEL_LABEL,
  WITHDRAW_SCOPES,
  WITHDRAW_SCOPE_LABEL
} from '../../../shared/compliance.ts';
import type { ConsentStatus, WithdrawChannel, WithdrawScope } from '../../../shared/compliance.ts';
import type { ConsentRow } from './complianceTypes.ts';
import { DateTimeField, nowIso } from './DateTimeField.tsx';

const TONE: Record<ConsentStatus, Tone> = { given: 'green', withdrawn: 'red', not_given: 'plain' };
const SUBJECTS = [
  { value: 'lead', label: 'Leads' },
  { value: 'client', label: 'Clients' },
  { value: 'erased', label: 'Erased records (evidence only)' }
];

export function ConsentSection() {
  const [purpose, setPurpose] = useState('');
  const [status, setStatus] = useState('');
  const [subject, setSubject] = useState('');
  const [q, setQ] = useState('');
  const [target, setTarget] = useState<ConsentRow | null>(null);
  const [error, setError] = useState('');
  const qs = new URLSearchParams({ purpose, status, subject, q: q.trim() }).toString();
  const { data, error: loadError, loading } = useApi<{ rows: ConsentRow[]; total: number; all: number }>(`/api/compliance/consent?${qs}`);

  const exportCsv = async () => {
    try {
      await download('POST', '/api/compliance/consent/export', { purpose, status, subject, q: q.trim() }, 'consent-register.csv');
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="stack" data-testid="compliance-consent">
      <p className="small muted">
        One row per person and purpose. Website consent is backed by hashed evidence (notice version and time) that outlives an erased record. Changes happen on the lead or client
        page, or with Record withdrawal here.
      </p>
      <div className="toolbar">
        <SelectField label="Purpose" value={purpose} onChange={setPurpose} placeholder="All purposes" options={options(CONSENT_PURPOSES, CONSENT_PURPOSE_LABEL)} />
        <SelectField label="Status" value={status} onChange={setStatus} placeholder="Any status" options={options(CONSENT_STATUSES, CONSENT_STATUS_LABEL)} />
        <SelectField label="Records" value={subject} onChange={setSubject} placeholder="All records" options={SUBJECTS} />
        <TextField className="grow" label="Search" type="search" value={q} onChange={setQ} placeholder="Name, business, source or notice version" maxLength={100} />
        <button type="button" className="btn" onClick={() => void exportCsv()} data-testid="consent-export">
          <Icon name="download" /> Export CSV
        </button>
      </div>
      <ErrorNotice error={error || loadError} />
      {loading && !data ? <Loading /> : null}
      {data && !data.rows.length ? <Empty title={data.all ? 'No records match these filters' : 'No consent records yet'}>Website enquiries imported from Netlify Forms bring their consent with them.</Empty> : null}
      {data && data.rows.length ? (
        <TableWrap label="Consent register">
          <table className="data" data-testid="consent-table">
            <thead>
              <tr>
                <th scope="col">Who</th>
                <th scope="col">Purpose</th>
                <th scope="col">Status</th>
                <th scope="col">Given</th>
                <th scope="col">Notice</th>
                <th scope="col">Source</th>
                <th scope="col">Withdrawn</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.key}>
                  <td>
                    {r.subject_type === 'erased' || !r.subject_id ? r.who : <Link to={`/${r.subject_type === 'lead' ? 'leads' : 'clients'}/${r.subject_id}`}>{r.who}</Link>}
                    {r.do_not_contact ? (
                      <>
                        {' '}
                        <Badge tone="red">Do not contact</Badge>
                      </>
                    ) : null}
                  </td>
                  <td>{CONSENT_PURPOSE_LABEL[r.purpose]}</td>
                  <td>
                    <Badge tone={TONE[r.status]}>{CONSENT_STATUS_LABEL[r.status]}</Badge>
                  </td>
                  <td className="nowrap">{formatDateTime(r.given_at)}</td>
                  <td className="mono small">{r.notice_version}</td>
                  <td className="small">{r.source}</td>
                  <td className="nowrap">{formatDateTime(r.withdrawn_at)}</td>
                  <td>
                    {r.subject_type !== 'erased' && r.status !== 'withdrawn' && r.purpose !== 'service_enquiry' ? (
                      <button type="button" className="btn small" onClick={() => setTarget(r)} aria-label={`Record withdrawal for ${r.who}`}>
                        Record withdrawal
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
      {data && data.total > data.rows.length ? <p className="small muted table-foot">Showing {data.rows.length} of {data.total}. Narrow the filters to see the rest.</p> : null}
      <WithdrawDialog row={target} onClose={() => setTarget(null)} />
    </div>
  );
}

function WithdrawDialog({ row, onClose }: { row: ConsentRow | null; onClose: () => void }) {
  const [scope, setScope] = useState<WithdrawScope>('marketing');
  const [channel, setChannel] = useState<WithdrawChannel>('whatsapp');
  const [at, setAt] = useState(nowIso());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (row) {
      setAt(nowIso());
      setError('');
    }
  }, [row]);
  const save = async () => {
    if (!row || !row.subject_id) return;
    setBusy(true);
    try {
      const res = await post<{ changed: number }>('/api/compliance/consent/withdraw', { subject_type: row.subject_type, subject_id: row.subject_id, scope, channel, at: at || null });
      toast(res.changed ? 'Withdrawal recorded on the timeline.' : 'Already withdrawn: nothing changed.');
      setError('');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={!!row}
      title="Record withdrawal"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save()} data-testid="withdraw-save">
            Record withdrawal
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="small">{row?.who}. Withdrawing is as easy as giving consent: record it the same day and stop the messages it covers.</p>
        <SelectField label="What they asked" value={scope} onChange={(v) => setScope(v as WithdrawScope)} options={options(WITHDRAW_SCOPES, WITHDRAW_SCOPE_LABEL)} />
        <SelectField label="How they asked" value={channel} onChange={(v) => setChannel(v as WithdrawChannel)} options={options(WITHDRAW_CHANNELS, WITHDRAW_CHANNEL_LABEL)} />
        <DateTimeField label="When they asked" value={at} onChange={setAt} />
        <ErrorNotice error={error} />
      </div>
    </Dialog>
  );
}
