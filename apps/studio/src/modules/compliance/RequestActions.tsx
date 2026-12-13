// Actions on one rights request: access export (JSON), correction of a matching record, erasure (preview
// exactly what is deleted, cleared and kept, then confirm with the preview's token) and consent withdrawal.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Checkbox, ErrorNotice, Notice, SelectField, TextField, options, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { CHANGED_EVENT, download, errorMessage, fieldErrors, post } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { plural } from '../../format.ts';
import { WITHDRAW_SCOPES, WITHDRAW_SCOPE_LABEL } from '../../../shared/compliance.ts';
import type { WithdrawScope } from '../../../shared/compliance.ts';
import type { DsrDetail, ErasurePreview } from './complianceTypes.ts';

const needsCheck = (d: DsrDetail) => (!d.request.verified_at ? <p className="small muted">Record the identity check first.</p> : null);

export function ExportCard({ detail, base }: { detail: DsrDetail; base: string }) {
  const [error, setError] = useState('');
  const run = async () => {
    try {
      await download('POST', `${base}/export`, {}, `data-request-${detail.request.id}-export.json`);
      toast('Access export downloaded. Send it to the person, then close the request.');
      window.dispatchEvent(new CustomEvent(CHANGED_EVENT));
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <section className="card" aria-labelledby="h-dsr-export">
      <h2 className="section-title" id="h-dsr-export">
        Access: everything Studio holds
      </h2>
      <p className="small muted">One JSON file with the matching records, their timeline, consent evidence, documents and where else their data lives (Gmail, WhatsApp, Netlify Forms).</p>
      {needsCheck(detail)}
      <ErrorNotice error={error} />
      <button type="button" className="btn" disabled={!detail.request.verified_at} onClick={() => void run()} data-testid="dsr-export">
        <Icon name="download" /> Download access export
      </button>
    </section>
  );
}

export function CorrectionCard({ detail, base }: { detail: DsrDetail; base: string }) {
  const records = [...detail.matches.leads.map((l) => ({ key: `lead:${l.id}`, ...l })), ...detail.matches.clients.map((c) => ({ key: `client:${c.id}`, ...c }))];
  const [key, setKey] = useState(records[0]?.key ?? '');
  const rec = records.find((x) => x.key === key);
  const [values, setValues] = useState({ business_name: '', contact_name: '', phone: '', email: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  useEffect(() => {
    if (rec) setValues({ business_name: rec.business_name, contact_name: rec.contact_name, phone: rec.phone, email: rec.email });
  }, [key]);
  if (!records.length) return null;
  const set = (k: keyof typeof values) => (v: string) => setValues((x) => ({ ...x, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rec) return;
    const changed = Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== (rec as unknown as Record<string, string>)[k]));
    if (!Object.keys(changed).length) {
      setError('Nothing changed.');
      return;
    }
    const [type, id] = key.split(':');
    try {
      await post(`${base}/correct`, { target_type: type, target_id: Number(id), ...changed });
      toast('Correction saved and logged.');
      setError('');
      setErrors({});
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="h-dsr-correct">
      <h2 className="section-title" id="h-dsr-correct">
        Correction
      </h2>
      {needsCheck(detail)}
      <div className="form-grid">
        <SelectField label="Record" value={key} onChange={setKey} options={records.map((x) => ({ value: x.key, label: `${x.key.startsWith('lead') ? 'Lead' : 'Client'} #${x.id} ${x.business_name}` }))} />
        <TextField label="Business name" value={values.business_name} onChange={set('business_name')} maxLength={120} error={errors.business_name} />
        <TextField label="Contact name" value={values.contact_name} onChange={set('contact_name')} maxLength={100} error={errors.contact_name} />
        <TextField label="Phone" type="tel" value={values.phone} onChange={set('phone')} maxLength={20} error={errors.phone} />
        <TextField label="Email" type="email" value={values.email} onChange={set('email')} maxLength={254} error={errors.email} />
      </div>
      <ErrorNotice error={error} />
      <div className="form-actions">
        <button type="submit" className="btn" disabled={!detail.request.verified_at}>
          Save correction
        </button>
      </div>
    </form>
  );
}

export function ErasureCard({ detail, base }: { detail: DsrDetail; base: string }) {
  const [preview, setPreview] = useState<ErasurePreview | null>(null);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    try {
      setPreview(await post<ErasurePreview>(`${base}/erasure/preview`));
      setSure(false);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const erase = async () => {
    if (!preview?.confirm) return;
    setBusy(true);
    try {
      const res = await post<{ summary: ErasurePreview['summary'] }>(`${base}/erasure`, { token: preview.confirm.token });
      toast(`Erased ${plural(res.summary.leads, 'lead')} and ${plural(res.summary.clients, 'client')}; cleared ${plural(res.summary.restricted, 'client')}.`);
      setPreview(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const p = preview?.plan;
  return (
    <section className="card" aria-labelledby="h-dsr-erase" data-testid="dsr-erasure">
      <h2 className="section-title" id="h-dsr-erase">
        Erasure
      </h2>
      {needsCheck(detail)}
      {!p ? (
        <button type="button" className="btn" disabled={!detail.request.verified_at || busy} onClick={() => void load()} data-testid="dsr-erasure-preview">
          Preview erasure
        </button>
      ) : (
        <div className="stack">
          <div className="cc-plan">
            <h3>Deleted</h3>
            {p.leads.length || p.clients.length ? (
              <ul>
                {p.leads.map((x) => (
                  <li key={`l${x.id}`}>
                    Lead #{x.id} {x.label} and {plural(x.timeline, 'timeline entry', 'timeline entries')}
                  </li>
                ))}
                {p.clients.map((x) => (
                  <li key={`c${x.id}`}>
                    Client #{x.id} {x.label} and {plural(x.timeline, 'timeline entry', 'timeline entries')}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">Nothing.</p>
            )}
            <h3>Personal details cleared, business record kept</h3>
            {p.restricted.length ? (
              <ul>
                {p.restricted.map((x) => (
                  <li key={x.id}>
                    Client #{x.id} {x.label}: {x.fields.join(', ') || 'no contact fields'} cleared, {plural(x.timeline, 'timeline note')} removed, marked do not contact. {x.reason}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">Nothing.</p>
            )}
            <h3>Kept</h3>
            <ul>
              {p.kept.map((k) => (
                <li key={k.what}>
                  {k.what} ({k.count}): {k.reason}
                </li>
              ))}
            </ul>
          </div>
          {preview?.confirm ? (
            <>
              <Notice tone="warn" title="This cannot be undone">
                Studio backups still hold the old data until they age out. Tell the person what was kept and why.
              </Notice>
              <Checkbox label="I have checked this list and want to erase these records" checked={sure} onChange={setSure} />
              <div className="form-actions">
                <button type="button" className="btn danger solid" disabled={!sure || busy} onClick={() => void erase()} data-testid="dsr-erasure-confirm">
                  Erase now
                </button>
                <button type="button" className="btn ghost" onClick={() => setPreview(null)}>
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <p className="small muted">No lead or client matches, so there is nothing to erase in Studio.</p>
          )}
        </div>
      )}
      <ErrorNotice error={error} />
    </section>
  );
}

export function WithdrawCard({ detail, base }: { detail: DsrDetail; base: string }) {
  const [scope, setScope] = useState<WithdrawScope>('marketing');
  const [error, setError] = useState('');
  const n = detail.matches.leads.length + detail.matches.clients.length;
  if (!n) return null;
  const apply = async () => {
    try {
      const res = await post<{ changed: number }>(`${base}/withdraw`, { scope });
      toast(res.changed ? `Withdrawal applied to ${plural(res.changed, 'record')}.` : 'Already withdrawn on every matching record.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <section className="card" aria-labelledby="h-dsr-withdraw">
      <h2 className="section-title" id="h-dsr-withdraw">
        Withdraw consent
      </h2>
      <div className="inline-form">
        <SelectField label={`Apply to the ${plural(n, 'matching record')}`} value={scope} onChange={(v) => setScope(v as WithdrawScope)} options={options(WITHDRAW_SCOPES, WITHDRAW_SCOPE_LABEL)} />
        <button type="button" className="btn" onClick={() => void apply()}>
          Apply withdrawal
        </button>
      </div>
      <ErrorNotice error={error} />
    </section>
  );
}
