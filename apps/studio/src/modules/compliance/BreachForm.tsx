// Incident form (new and edit): what happened, when it was detected and when A&A became aware (the clocks
// start then), A&A's role, the data and systems involved and how many people. Never a list of people.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi } from '../../hooks.ts';
import { Checkbox, ErrorNotice, SelectField, TextArea, TextField } from '../../components/ui.tsx';
import { errorMessage, fieldErrors } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { BREACH_DATA, BREACH_DATA_LABEL, BREACH_ROLES, BREACH_ROLE_LABEL, BREACH_SYSTEMS, BREACH_SYSTEM_LABEL } from '../../../shared/compliance.ts';
import type { BreachData, BreachRole, BreachSystem } from '../../../shared/compliance.ts';
import { DateTimeField, nowIso } from './DateTimeField.tsx';
import type { Breach } from './complianceTypes.ts';

export interface BreachValues {
  title: string;
  description: string;
  detected_at: string;
  aware_at: string;
  role: BreachRole;
  client_id: string;
  data_categories: BreachData[];
  systems: BreachSystem[];
  people_affected: string;
  cert_in_applies: boolean;
  extension_requested_at: string;
  cause: string;
  mitigation: string;
  remediation: string;
  lessons: string;
}

export function emptyBreach(): BreachValues {
  const now = nowIso();
  return { title: '', description: '', detected_at: now, aware_at: now, role: 'fiduciary', client_id: '', data_categories: [], systems: [], people_affected: '0', cert_in_applies: true, extension_requested_at: '', cause: '', mitigation: '', remediation: '', lessons: '' };
}

export function breachValues(b: Breach): BreachValues {
  return {
    title: b.title, description: b.description, detected_at: b.detected_at, aware_at: b.aware_at, role: b.role, client_id: b.client_id ? String(b.client_id) : '',
    data_categories: b.data_categories, systems: b.systems, people_affected: String(b.people_affected), cert_in_applies: !!b.cert_in_applies,
    extension_requested_at: b.extension_requested_at ?? '', cause: b.cause, mitigation: b.mitigation, remediation: b.remediation, lessons: b.lessons
  };
}

export function breachBody(v: BreachValues) {
  return { ...v, client_id: v.client_id ? Number(v.client_id) : null, people_affected: Number(v.people_affected) || 0, extension_requested_at: v.extension_requested_at || null };
}

function toggle<T>(list: T[], item: T, on: boolean): T[] {
  return on ? [...list.filter((x) => x !== item), item] : list.filter((x) => x !== item);
}

export function BreachForm({ initial, submitLabel, onSubmit, onCancel, showFollowUp }: { initial: BreachValues; submitLabel: string; onSubmit: (v: BreachValues) => Promise<void>; onCancel?: () => void; showFollowUp?: boolean }) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const clients = useApi<{ clients: Array<{ id: number; business_name: string }> }>('/api/clients', { live: false });
  const set = <K extends keyof BreachValues>(k: K, value: BreachValues[K]) => setV((x) => ({ ...x, [k]: value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(v);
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
    <form onSubmit={submit} noValidate className="stack" data-testid="breach-form">
      <div className="form-grid">
        <TextField label="What happened (short title)" value={v.title} onChange={(x) => set('title', x)} maxLength={120} error={errors.title} required className="span-2" />
        <DateTimeField label="Detected" value={v.detected_at} onChange={(x) => set('detected_at', x)} error={errors.detected_at} hint="When something first looked wrong." required testId="breach-detected" />
        <DateTimeField label="Became aware of a personal data breach" value={v.aware_at} onChange={(x) => set('aware_at', x)} error={errors.aware_at} hint="All notice clocks start here." required testId="breach-aware" />
        <SelectField label="A&A's role" value={v.role} onChange={(x) => set('role', x as BreachRole)} options={BREACH_ROLES.map((r) => ({ value: r, label: BREACH_ROLE_LABEL[r] }))} error={errors.role} />
        {v.role === 'processor' ? (
          <SelectField
            label="Client affected"
            value={v.client_id}
            onChange={(x) => set('client_id', x)}
            placeholder="Choose a client…"
            options={(clients.data?.clients ?? []).map((c) => ({ value: String(c.id), label: c.business_name }))}
            error={errors.client_id}
            required
          />
        ) : null}
        <TextField label="People affected (number)" type="number" inputMode="numeric" min="0" value={v.people_affected} onChange={(x) => set('people_affected', x)} error={errors.people_affected} hint="A count only, never a list of names." />
      </div>
      <TextArea label="Description" value={v.description} onChange={(x) => set('description', x)} rows={3} maxLength={4000} error={errors.description} hint="Nature, extent, timing and location. No personal data of the people affected." />
      <fieldset className="cc-fieldset">
        <legend>Data involved</legend>
        <div className="cc-checks">
          {BREACH_DATA.map((d) => (
            <Checkbox key={d} label={BREACH_DATA_LABEL[d]} checked={v.data_categories.includes(d)} onChange={(on) => set('data_categories', toggle(v.data_categories, d, on))} />
          ))}
        </div>
      </fieldset>
      <fieldset className="cc-fieldset">
        <legend>Systems involved (DATA-MAP §2)</legend>
        <div className="cc-checks">
          {BREACH_SYSTEMS.map((s) => (
            <Checkbox key={s} label={BREACH_SYSTEM_LABEL[s]} checked={v.systems.includes(s)} onChange={(on) => set('systems', toggle(v.systems, s, on))} />
          ))}
        </div>
      </fieldset>
      <Checkbox label="Report to CERT-In (6 hours)" checked={v.cert_in_applies} onChange={(x) => set('cert_in_applies', x)} hint="Leave ticked unless the incident is clearly not a reportable cyber incident under the CERT-In Directions 2022." />
      <TextArea label="What you have done to contain it" value={v.mitigation} onChange={(x) => set('mitigation', x)} rows={2} maxLength={4000} error={errors.mitigation} />
      {showFollowUp ? (
        <>
          <TextArea label="Cause (events, circumstances, reasons)" value={v.cause} onChange={(x) => set('cause', x)} rows={2} maxLength={4000} error={errors.cause} />
          <TextArea label="Remedial steps to prevent a repeat" value={v.remediation} onChange={(x) => set('remediation', x)} rows={2} maxLength={4000} error={errors.remediation} />
          <DateTimeField label="Extension of the 72-hour report asked for (if any)" value={v.extension_requested_at} onChange={(x) => set('extension_requested_at', x)} error={errors.extension_requested_at} />
        </>
      ) : null}
      <ErrorNotice error={error} />
      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={busy} data-testid="breach-save">
          {submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
