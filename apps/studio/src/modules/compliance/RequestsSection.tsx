// Rights requests: the list (30-day clock on each) and logging one that arrived by email, WhatsApp, a call or
// in person. Website requests arrive with the Netlify Forms import. Each opens its own page to work through.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, SelectField, TableWrap, TextArea, TextField, options, toast } from '../../components/ui.tsx';
import type { Tone } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorMessage, fieldErrors, post } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { formatDate } from '../../format.ts';
import { DSR_CHANNELS, DSR_CHANNEL_LABEL, DSR_STATUS_LABEL, DSR_TYPES, DSR_TYPE_LABEL } from '../../../shared/compliance.ts';
import type { DsrChannel, DsrStatus, DsrType } from '../../../shared/compliance.ts';
import type { DsrListRow } from './complianceTypes.ts';
import { DateTimeField, nowIso } from './DateTimeField.tsx';
import { daysLeftBadge } from './OverviewSection.tsx';

export const DSR_TONE: Record<DsrStatus, Tone> = { open: 'amber', in_progress: 'blue', done: 'green', rejected: 'ink' };
const FILTERS = [
  { value: 'active', label: 'Open and in progress' },
  { value: 'done', label: 'Done' },
  { value: 'rejected', label: 'Refused' },
  { value: 'all', label: 'All requests' }
];

export function RequestsSection() {
  const [status, setStatus] = useState('active');
  const [adding, setAdding] = useState(false);
  const { data, error, loading } = useApi<{ requests: DsrListRow[]; open: number }>(`/api/data-requests?status=${status}`);
  return (
    <div className="stack" data-testid="compliance-requests">
      <div className="toolbar">
        <SelectField label="Show" value={status} onChange={setStatus} options={FILTERS} />
        <span className="grow" />
        <button type="button" className="btn primary" onClick={() => setAdding((v) => !v)} aria-expanded={adding} data-testid="dsr-new">
          <Icon name="plus" /> Log a request
        </button>
      </div>
      {adding ? <NewRequestForm onCancel={() => setAdding(false)} /> : null}
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.requests.length ? (
        <Empty title={status === 'active' ? 'No open requests' : 'No requests here'}>
          Requests from the website's data-request form come in with the Netlify Forms import. Log the ones that arrive by email, WhatsApp or phone here.
        </Empty>
      ) : null}
      {data && data.requests.length ? (
        <TableWrap label="Rights requests">
          <table className="data" data-testid="dsr-table">
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">From</th>
                <th scope="col">Via</th>
                <th scope="col">Received</th>
                <th scope="col">Status</th>
                <th scope="col">Due</th>
              </tr>
            </thead>
            <tbody>
              {data.requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`/tools/compliance/requests/${r.id}`}>
                      #{r.id} {r.label}
                    </Link>
                  </td>
                  <td>{r.scrubbed_at ? <span className="muted">Details removed (retention)</span> : r.name || r.email || r.phone || 'No name given'}</td>
                  <td>{DSR_CHANNEL_LABEL[r.channel]}</td>
                  <td className="nowrap">{formatDate(r.received_at)}</td>
                  <td>
                    <Badge tone={DSR_TONE[r.status]}>{DSR_STATUS_LABEL[r.status]}</Badge>
                  </td>
                  <td className="nowrap">{r.status === 'open' || r.status === 'in_progress' ? daysLeftBadge(r.days_left) : <span className="small muted">Closed {formatDate(r.resolved_at)}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </div>
  );
}

function NewRequestForm({ onCancel }: { onCancel: () => void }) {
  const [type, setType] = useState<DsrType>('access');
  const [channel, setChannel] = useState<DsrChannel>('whatsapp');
  const [received, setReceived] = useState(nowIso());
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await post<{ id: number; withdrawn: { leads: number; clients: number } }>('/api/data-requests', { request_type: type, channel, received_at: received, name, phone, email, message });
      const w = res.withdrawn.leads + res.withdrawn.clients;
      toast(w ? `Request #${res.id} logged; marketing consent withdrawn on ${w} record${w === 1 ? '' : 's'}.` : `Request #${res.id} logged.`);
      navigate(`/tools/compliance/requests/${res.id}`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="h-new-dsr" data-testid="dsr-form">
      <h2 className="section-title" id="h-new-dsr">
        Log a rights request
      </h2>
      <div className="form-grid">
        <SelectField label="What they asked for" value={type} onChange={(v) => setType(v as DsrType)} options={options(DSR_TYPES, DSR_TYPE_LABEL)} error={errors.request_type} required />
        <SelectField label="How it arrived" value={channel} onChange={(v) => setChannel(v as DsrChannel)} options={options(DSR_CHANNELS, DSR_CHANNEL_LABEL)} error={errors.channel} required />
        <DateTimeField label="Received" value={received} onChange={setReceived} error={errors.received_at} hint="The 30-day clock starts on this date." required />
        <TextField label="Name" value={name} onChange={setName} maxLength={100} error={errors.name} />
        <TextField label="Phone it came from" type="tel" value={phone} onChange={setPhone} maxLength={20} placeholder="+91 98200 00000" error={errors.phone} />
        <TextField label="Email it came from" type="email" value={email} onChange={setEmail} maxLength={254} error={errors.email} />
      </div>
      <TextArea label="What they said" value={message} onChange={setMessage} rows={3} maxLength={2000} hint="A short summary is enough. Never ask for or store ID documents." />
      <ErrorNotice error={error} />
      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={busy} data-testid="dsr-save">
          Log request
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
