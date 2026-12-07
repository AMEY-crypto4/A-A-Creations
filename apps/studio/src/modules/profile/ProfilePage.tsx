// Business profile. Public details live in content/business.json (the website, documents and this Studio all
// read it); private details (registered address, bank, UPI) live only in Studio's local database.
// Placeholders ("TODO(real-content)...") show as empty fields with a "To confirm" badge; leaving one empty
// keeps the placeholder.
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { isPlaceholder } from '@aa/core';
import { useApi, useSeed, useTab } from '../../hooks.ts';
import { errorMessage, fieldErrors, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { Badge, Checkbox, ErrorNotice, Link, Loading, Notice, PageHeader, TextArea, TextField, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDateTime, plural } from '../../format.ts';

type FieldKind = 'text' | 'textarea' | 'email' | 'url' | 'tel' | 'number' | 'bool';

interface FieldDef {
  key: string;
  label: string;
  kind?: FieldKind;
  hint?: string;
  required?: boolean;
  max?: number;
}

interface SectionDef {
  id: string;
  title: string;
  intro: string;
  fields: FieldDef[];
}

const SECTIONS: SectionDef[] = [
  {
    id: 'brand',
    title: 'Brand',
    intro: 'How the business is named and described on the website and documents.',
    fields: [
      { key: 'name', label: 'Brand name', required: true, max: 80 },
      { key: 'shortName', label: 'Short name', required: true, max: 30 },
      { key: 'tagline', label: 'Tagline', max: 140 },
      { key: 'description', label: 'Description', kind: 'textarea', max: 500 }
    ]
  },
  {
    id: 'owner',
    title: 'Owner',
    intro: 'Shown on the About and Grievance pages and in messages.',
    fields: [
      { key: 'displayName', label: 'Display name', required: true, max: 60 },
      { key: 'fullName', label: 'Full name', required: true, max: 100 },
      { key: 'role', label: 'Role', max: 80 }
    ]
  },
  {
    id: 'contact',
    title: 'Contact',
    intro: 'Public contact details. The WhatsApp number powers every WhatsApp button on the site.',
    fields: [
      { key: 'email', label: 'Email', kind: 'email', required: true, max: 254 },
      { key: 'phoneE164', label: 'Phone (international format)', kind: 'tel', required: true, max: 16, hint: 'No spaces, e.g. +919800000000' },
      { key: 'phoneDisplay', label: 'Phone as shown', required: true, max: 30, hint: 'e.g. +91 98000 00000' },
      { key: 'whatsapp', label: 'WhatsApp number', required: true, max: 15, hint: 'Digits only with country code, e.g. 919800000000' },
      { key: 'whatsappDefaultMessage', label: 'WhatsApp first message', kind: 'textarea', max: 300 },
      { key: 'hours', label: 'Working hours', max: 80 },
      { key: 'replyPromise', label: 'Reply promise', max: 140 }
    ]
  },
  {
    id: 'location',
    title: 'Location',
    intro: 'City and state appear on the site. A street address is never published unless you tick the box and add it under Private.',
    fields: [
      { key: 'city', label: 'City', required: true, max: 60 },
      { key: 'region', label: 'State', required: true, max: 60 },
      { key: 'country', label: 'Country code', required: true, max: 2, hint: 'Two letters, e.g. IN' },
      { key: 'areaServed', label: 'Area served', max: 80 },
      { key: 'publishStreetAddress', label: 'Publish the street address', kind: 'bool' }
    ]
  },
  {
    id: 'site',
    title: 'Website',
    intro: 'The canonical address. Sitemap, social previews and structured data all use it.',
    fields: [{ key: 'url', label: 'Website address', kind: 'url', required: true, max: 300 }]
  },
  {
    id: 'legal',
    title: 'Legal and registration',
    intro: 'Shown on invoices and the Terms page. Keep the formats exact.',
    fields: [
      { key: 'tradeName', label: 'Trade name', required: true, max: 120 },
      { key: 'legalName', label: 'Legal name (as on Udyam)', required: true, max: 160 },
      { key: 'entityType', label: 'Entity type', required: true, max: 60 },
      { key: 'udyamNumber', label: 'Udyam registration number', max: 19, hint: 'Format UDYAM-MH-00-0000000' },
      { key: 'gstRegistered', label: 'GST registered', kind: 'bool' },
      { key: 'gstin', label: 'GSTIN', max: 15, hint: 'Only when GST registered. 15 characters.' },
      { key: 'jurisdictionCity', label: 'Jurisdiction city', required: true, max: 60 }
    ]
  },
  {
    id: 'grievance',
    title: 'Grievance officer',
    intro: 'Required on the Grievance page. Response times must meet the SPDI and DPDP rules.',
    fields: [
      { key: 'officerName', label: 'Officer name', required: true, max: 100 },
      { key: 'officerRole', label: 'Officer role', max: 80 },
      { key: 'email', label: 'Grievance email', kind: 'email', required: true, max: 254 },
      { key: 'acknowledgeWithinDays', label: 'Acknowledge within (days)', kind: 'number', hint: '1 to 30' },
      { key: 'resolveWithinDays', label: 'Resolve within (days)', kind: 'number', hint: '1 to 90 (30 meets both rules)' }
    ]
  },
  {
    id: 'social',
    title: 'Social profiles',
    intro: 'Leave empty until the profile exists. Empty links are never shown.',
    fields: [
      { key: 'instagram', label: 'Instagram', kind: 'url', max: 300 },
      { key: 'facebook', label: 'Facebook', kind: 'url', max: 300 },
      { key: 'linkedin', label: 'LinkedIn', kind: 'url', max: 300 },
      { key: 'googleBusinessProfile', label: 'Google Business Profile', kind: 'url', max: 300 }
    ]
  }
];

type FormValue = string | boolean;
type PublicValues = Record<string, Record<string, FormValue>>;
type Raw = Record<string, unknown>;

interface PrivateProfile {
  registered_address: string;
  bank_account_name: string;
  bank_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  upi_id: string;
  updated_at?: string | null;
}

interface ProfileData {
  public: Raw;
  placeholders: string[];
  comments: Record<string, string>;
  private: PrivateProfile;
  file: string;
  lastPublicChange: string | null;
}

function section(raw: Raw, id: string): Record<string, unknown> {
  const s = raw[id];
  return s && typeof s === 'object' ? (s as Record<string, unknown>) : {};
}

/** Form values: placeholders become empty strings (the placeholder text is shown as a hint instead). */
function toForm(raw: Raw): PublicValues {
  const out: PublicValues = {};
  for (const s of SECTIONS) {
    const src = section(raw, s.id);
    out[s.id] = {};
    for (const f of s.fields) {
      const v = src[f.key];
      if (f.kind === 'bool') out[s.id]![f.key] = v === true;
      else if (typeof v === 'number') out[s.id]![f.key] = String(v);
      else out[s.id]![f.key] = typeof v === 'string' && !isPlaceholder(v) ? v : '';
    }
  }
  return out;
}

/** Request body: empty fields that held a placeholder send the placeholder back unchanged. */
function toBody(values: PublicValues, raw: Raw): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const s of SECTIONS) {
    const src = section(raw, s.id);
    out[s.id] = {};
    for (const f of s.fields) {
      const v = values[s.id]?.[f.key];
      const original = src[f.key];
      if (f.kind === 'bool') out[s.id]![f.key] = v === true;
      else if (f.kind === 'number') {
        const t = String(v ?? '').trim();
        out[s.id]![f.key] = /^\d+$/.test(t) ? Number(t) : t;
      } else {
        const t = String(v ?? '');
        out[s.id]![f.key] = !t.trim() && typeof original === 'string' && isPlaceholder(original) ? original : t;
      }
    }
  }
  return out;
}

const FIELD_LABELS: Record<string, string> = Object.fromEntries(SECTIONS.flatMap((s) => s.fields.map((f) => [`${s.id}.${f.key}`, `${s.title}: ${f.label}`])));

function placeholderHint(v: unknown): string {
  return typeof v === 'string' ? v.replace(/^TODO\(real-content\):?\s*/i, '') : '';
}

const EMPTY_PRIVATE: PrivateProfile = { registered_address: '', bank_account_name: '', bank_name: '', bank_account_number: '', bank_ifsc: '', upi_id: '' };

function privateValues(p: PrivateProfile): PrivateProfile {
  return {
    registered_address: p.registered_address ?? '',
    bank_account_name: p.bank_account_name ?? '',
    bank_name: p.bank_name ?? '',
    bank_account_number: p.bank_account_number ?? '',
    bank_ifsc: p.bank_ifsc ?? '',
    upi_id: p.upi_id ?? ''
  };
}

export function ProfilePage() {
  const tab = useTab();
  const { data, error, loading } = useApi<ProfileData>('/api/profile', { live: false });
  const [raw, setRaw] = useState<Raw>({});
  const [values, setValues] = useState<PublicValues>({});
  const [seed, setSeed] = useState<PublicValues>({});
  const [placeholders, setPlaceholders] = useState<string[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState('');
  const [rebuild, setRebuild] = useState(false);
  const [busy, setBusy] = useState(false);
  const [priv, setPriv] = useState<PrivateProfile>(EMPTY_PRIVATE);
  const [privSeed, setPrivSeed] = useState<PrivateProfile>(EMPTY_PRIVATE);
  const [privErrors, setPrivErrors] = useState<FieldErrors>({});
  const [privError, setPrivError] = useState('');
  const [privBusy, setPrivBusy] = useState(false);

  useSeed(data, 'profile', (d) => {
    setRaw(d.public);
    setValues(toForm(d.public));
    setSeed(toForm(d.public));
    setPlaceholders(d.placeholders);
    setPriv(privateValues(d.private));
    setPrivSeed(privateValues(d.private));
  });

  const dirty = JSON.stringify(values) !== JSON.stringify(seed);
  const privDirty = JSON.stringify(priv) !== JSON.stringify(privSeed);
  useEffect(() => {
    tab.setDirty(dirty || privDirty);
  }, [dirty, privDirty, tab.setDirty]);

  const visiblePlaceholders = useMemo(() => placeholders.filter((p) => FIELD_LABELS[p]), [placeholders]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Could not load the profile.'} /></div>;

  const set = (sec: string, key: string, v: FormValue) => setValues((cur) => ({ ...cur, [sec]: { ...cur[sec], [key]: v } }));

  const savePublic = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSaveError('');
    try {
      const res = await put<{ changed: string[]; rebuildNeeded: boolean; public: Raw; placeholders: string[] }>('/api/profile/public', toBody(values, raw));
      setRaw(res.public);
      setValues(toForm(res.public));
      setSeed(toForm(res.public));
      setPlaceholders(res.placeholders);
      setErrors({});
      if (res.rebuildNeeded) setRebuild(true);
      toast(res.changed.length ? `Saved ${plural(res.changed.length, 'change')} to business.json.` : 'Nothing changed.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const savePrivate = async (e: FormEvent) => {
    e.preventDefault();
    setPrivBusy(true);
    setPrivError('');
    try {
      const res = await put<{ private: PrivateProfile; changed: string[] }>('/api/profile/private', priv);
      setPriv(privateValues(res.private));
      setPrivSeed(privateValues(res.private));
      setPrivErrors({});
      toast(res.changed.length ? 'Private details saved.' : 'Nothing changed.');
    } catch (err) {
      setPrivErrors(fieldErrors(err));
      setPrivError(errorMessage(err));
    } finally {
      setPrivBusy(false);
    }
  };

  const errorCount = Object.keys(errors).length;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Business"
        title="Business profile"
        subtitle={
          <>
            Public details are saved to <code>{data.file.replace(/\\/g, '/').split('/').slice(-2).join('/')}</code>
            {data.lastPublicChange ? `, last changed ${formatDateTime(data.lastPublicChange)}` : ''}. Private details stay in this computer's Studio database.
          </>
        }
      />
      {rebuild ? (
        <Notice tone="warn" title="Rebuild the website to publish these changes">
          The site still shows the old details. In the project folder run <code>npm run build:site</code>, check it, then deploy. Invoices and Studio use the new details
          straight away.
        </Notice>
      ) : null}
      {visiblePlaceholders.length ? (
        <Notice tone="info" title={`Finish your profile: ${plural(visiblePlaceholders.length, 'detail')} to confirm`}>
          <ul className="placeholder-list">
            {visiblePlaceholders.map((p) => (
              <li key={p}>{FIELD_LABELS[p]}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <form onSubmit={savePublic} noValidate aria-label="Public business details" className="stack">
        {SECTIONS.map((s) => {
          const src = section(raw, s.id);
          const comment = data.comments[s.id];
          return (
            <section key={s.id} className="card" aria-labelledby={`h-prof-${s.id}`}>
              <h2 className="section-title" id={`h-prof-${s.id}`}>
                {s.title}
              </h2>
              <p className="small muted">{s.intro}</p>
              {comment ? <p className="small muted comment-note">{comment.replace(/TODO\(real-content\):?\s*/gi, 'To confirm: ')}</p> : null}
              <div className="form-grid">
                {s.fields.map((f) => {
                  const path = `${s.id}.${f.key}`;
                  const orig = src[f.key];
                  const ph = isPlaceholder(orig);
                  const v = values[s.id]?.[f.key];
                  if (f.kind === 'bool') {
                    return (
                      <div key={f.key} className="span-2">
                        <Checkbox label={f.label} checked={v === true} onChange={(c) => set(s.id, f.key, c)} hint={f.hint} />
                        {errors[path] ? <span className="error">{errors[path]}</span> : null}
                      </div>
                    );
                  }
                  const label = ph ? `${f.label} (to confirm)` : f.label;
                  const hint = ph ? `Placeholder: ${placeholderHint(orig)}` : f.hint;
                  if (f.kind === 'textarea') {
                    return (
                      <TextArea
                        key={f.key}
                        className="span-2"
                        label={label}
                        value={String(v ?? '')}
                        onChange={(t) => set(s.id, f.key, t)}
                        maxLength={f.max}
                        rows={3}
                        hint={hint}
                        error={errors[path]}
                      />
                    );
                  }
                  return (
                    <TextField
                      key={f.key}
                      label={label}
                      type={f.kind === 'email' ? 'email' : f.kind === 'url' ? 'url' : f.kind === 'tel' ? 'tel' : 'text'}
                      inputMode={f.kind === 'number' ? 'numeric' : undefined}
                      value={String(v ?? '')}
                      onChange={(t) => set(s.id, f.key, t)}
                      maxLength={f.max}
                      required={f.required && !ph}
                      placeholder={ph ? placeholderHint(orig) : undefined}
                      hint={hint}
                      error={errors[path]}
                      spellCheck={f.kind === 'url' || f.kind === 'email' ? false : undefined}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
        <div className="sticky-actions">
          {errorCount ? <span className="error">{plural(errorCount, 'field')} to fix</span> : saveError ? <span className="error">{saveError}</span> : null}
          {dirty ? <Badge tone="amber">Unsaved</Badge> : null}
          <span className="spacer" />
          {dirty ? (
            <button type="button" className="btn ghost" onClick={() => setValues(seed)}>
              Undo changes
            </button>
          ) : null}
          <button type="submit" className="btn primary" disabled={busy || !dirty}>
            <Icon name="check" /> Save public details
          </button>
        </div>
      </form>

      <form className="card" onSubmit={savePrivate} noValidate aria-label="Private business details">
        <div className="card-head">
          <h2>
            <Icon name="lock" /> Private details
          </h2>
          {privDirty ? <Badge tone="amber">Unsaved</Badge> : null}
        </div>
        <p className="small muted">
          Never written to business.json or the website. Bank and UPI details print on your invoices so clients can pay. PAN is not stored here. Back up Studio to keep
          them safe (<Link to="/settings?tab=backups">Settings, Backups</Link>).
        </p>
        <div className="form-grid">
          <TextArea
            className="span-2"
            label="Registered address"
            value={priv.registered_address}
            onChange={(t) => setPriv({ ...priv, registered_address: t })}
            maxLength={300}
            rows={2}
            error={privErrors.registered_address}
            hint="Printed on invoices. Published on the site only if Publish the street address is ticked."
          />
          <TextField label="Account holder name" value={priv.bank_account_name} onChange={(t) => setPriv({ ...priv, bank_account_name: t })} maxLength={100} error={privErrors.bank_account_name} />
          <TextField label="Bank name" value={priv.bank_name} onChange={(t) => setPriv({ ...priv, bank_name: t })} maxLength={100} error={privErrors.bank_name} />
          <TextField
            label="Account number"
            inputMode="numeric"
            value={priv.bank_account_number}
            onChange={(t) => setPriv({ ...priv, bank_account_number: t.replace(/\s/g, '') })}
            maxLength={18}
            error={privErrors.bank_account_number}
            autoComplete="off"
          />
          <TextField label="IFSC" value={priv.bank_ifsc} onChange={(t) => setPriv({ ...priv, bank_ifsc: t.toUpperCase() })} maxLength={11} error={privErrors.bank_ifsc} spellCheck={false} />
          <TextField label="UPI ID" value={priv.upi_id} onChange={(t) => setPriv({ ...priv, upi_id: t })} maxLength={100} error={privErrors.upi_id} hint="Used for the UPI QR code on invoices." spellCheck={false} />
        </div>
        <ErrorNotice error={Object.keys(privErrors).length ? '' : privError} />
        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={privBusy || !privDirty}>
            Save private details
          </button>
          {privDirty ? (
            <button type="button" className="btn ghost" onClick={() => setPriv(privSeed)}>
              Undo changes
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
