// Lead import wizard: pick a file (or paste), check the column mapping and a preview, choose what to do with
// duplicates, then import. Understands the Studio template (= the sales playbook's LEADS-TEMPLATE.csv), the
// website's Netlify Forms export (with consent records) and phone contacts exported as a vCard (.vcf) file.
import { useEffect, useState } from 'react';
import { download, errorMessage, post } from '../../api.ts';
import { useTab } from '../../hooks.ts';
import { Badge, ErrorNotice, Link, Notice, PageHeader, SelectField, TableWrap, TextArea, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { plural } from '../../format.ts';
import { LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL } from '../../../shared/constants.ts';
import type { LeadSource, LeadStatus } from '../../../shared/constants.ts';

type Format = 'auto' | 'generic' | 'netlify' | 'vcard';
type Dupes = 'skip' | 'update' | 'create';

interface PreviewRow {
  row: number;
  lead: null | {
    business_name: string;
    contact_name: string;
    phone: string;
    email: string;
    source: LeadSource;
    status: LeadStatus;
    tags?: string;
    whatsapp_opt_in_at?: string | null;
    do_not_contact?: boolean;
    consent_service: boolean | null;
    consent_marketing: boolean | null;
  };
  warnings: string[];
  error: string;
  duplicateOf: { id: number; business_name: string } | null;
  dataRequest?: { type: string; label: string; received_at: string; name: string } | null;
}

interface Preview {
  format: 'generic' | 'netlify' | 'vcard';
  headers: string[];
  mapping: Record<string, string>;
  fields: string[];
  total: number;
  errors: number;
  duplicates: number;
  dataRequests?: number;
  rows: PreviewRow[];
}

interface Result {
  format: string;
  created: number;
  updated: number;
  skipped: number;
  consentRecords: number;
  dataRequests?: number;
  dataRequestsKnown?: number;
  consentWithdrawn?: { leads: number; clients: number };
  errors: Array<{ row: number; message: string }>;
}

const FIELD_LABEL: Record<string, string> = {
  business_name: 'Business name',
  contact_name: 'Contact name',
  phone: 'Phone',
  email: 'Email',
  city: 'City',
  industry: 'Industry',
  source: 'Source',
  status: 'Status',
  notes: 'Notes / message',
  website: 'Website',
  instagram: 'Instagram',
  follow_up_date: 'Follow-up date',
  priority: 'Priority (hot, warm, cold)',
  tags: 'Tags',
  source_ref: 'Finder reference',
  website_score: 'Website score (0-100)',
  whatsapp_opt_in_at: 'WhatsApp opt-in date',
  do_not_contact: 'Do not contact (yes/no)',
  consent_service: 'Consent: service enquiry',
  consent_marketing: 'Consent: marketing',
  notice_version: 'Privacy notice version',
  submitted_at: 'Submitted at',
  source_page: 'Source page',
  form_name: 'Form name',
  request_type: 'Data request type'
};

const MAX_BYTES = 2_000_000;

const FORMAT_LABEL: Record<Preview['format'], string> = {
  generic: 'Studio template / playbook CSV',
  netlify: 'Website form export',
  vcard: 'Phone contacts (vCard)'
};

export function LeadImportPage() {
  const tab = useTab();
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [format, setFormat] = useState<Format>('auto');
  const [duplicates, setDuplicates] = useState<Dupes>('skip');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string> | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tab.setDirty(!!csv && !result);
  }, [csv, result, tab.setDirty]);

  const onFile = async (file: File | undefined) => {
    setError('');
    setResult(null);
    setPreview(null);
    setMapping(null);
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError('That file is larger than 2 MB. Split it into smaller files.');
      return;
    }
    setFileName(file.name);
    setCsv(await file.text());
  };

  const runPreview = async (withMapping: boolean) => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const body: Record<string, unknown> = { csv, format };
      if (withMapping && mapping) body.mapping = mapping;
      const p = await post<Preview>('/api/leads/import/preview', body);
      setPreview(p);
      setMapping(p.mapping);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    if (!preview || !mapping) return;
    setBusy(true);
    setError('');
    try {
      const r = await post<Result>('/api/leads/import', { csv, format: preview.format, duplicates, mapping });
      setResult(r);
      toast(`Imported: ${r.created} new, ${r.updated} updated.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const startOver = () => {
    setCsv('');
    setFileName('');
    setPreview(null);
    setMapping(null);
    setResult(null);
    setError('');
  };

  const importable = preview ? preview.total - preview.errors - (duplicates === 'skip' ? preview.duplicates : 0) : 0;

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Leads"
        title="Import leads"
        subtitle="The Studio template (same columns as the playbook's LEADS-TEMPLATE.csv), the website form export (Netlify), or phone contacts saved from business cards (.vcf)."
        actions={
          <button type="button" className="btn" onClick={() => void download('GET', '/api/leads/template.csv', undefined, 'leads-template.csv').catch((e: unknown) => toast(errorMessage(e), 'error'))}>
            <Icon name="download" /> Download template
          </button>
        }
      />

      {result ? (
        <Notice tone="ok" title="Import finished">
          <ul>
            <li>{plural(result.created, 'new lead')} added</li>
            <li>{plural(result.updated, 'existing lead')} updated</li>
            <li>{plural(result.skipped, 'row')} skipped</li>
            <li>{plural(result.consentRecords, 'consent record')} saved</li>
            {result.dataRequests || result.dataRequestsKnown ? (
              <li>
                {plural(result.dataRequests ?? 0, 'data request')} logged for the compliance centre (not leads)
                {result.dataRequestsKnown ? `, ${plural(result.dataRequestsKnown, 'request')} already logged` : ''}
              </li>
            ) : null}
            {result.consentWithdrawn && result.consentWithdrawn.leads + result.consentWithdrawn.clients > 0 ? (
              <li>
                Marketing consent withdrawn on {plural(result.consentWithdrawn.leads, 'lead')} and {plural(result.consentWithdrawn.clients, 'client')}
              </li>
            ) : null}
          </ul>
          {result.errors.length ? (
            <p className="small">
              Rows not imported: {result.errors.slice(0, 20).map((e) => `row ${e.row} (${e.message})`).join(', ')}
            </p>
          ) : null}
          <div className="actions">
            <Link to="/leads" className="btn small primary">
              View leads
            </Link>
            <button type="button" className="btn small" onClick={startOver}>
              Import another file
            </button>
          </div>
        </Notice>
      ) : null}

      <section className="card" aria-labelledby="h-step1">
        <h2 id="h-step1" className="section-title">
          1. Choose the file
        </h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="csv-file">CSV or vCard file</label>
            <input id="csv-file" type="file" accept=".csv,text/csv,.vcf,text/vcard,text/x-vcard" onChange={(e) => void onFile(e.target.files?.[0])} />
            <span className="hint">{fileName ? `Loaded ${fileName}` : 'Up to 2 MB. CSV in UTF-8 (Excel: "CSV UTF-8"), or a .vcf exported from your phone contacts.'}</span>
          </div>
          <SelectField
            label="Format"
            value={format}
            onChange={(v) => setFormat(v as Format)}
            options={[
              { value: 'auto', label: 'Detect automatically' },
              { value: 'generic', label: 'Studio template' },
              { value: 'netlify', label: 'Website form export (Netlify)' },
              { value: 'vcard', label: 'Phone contacts (vCard .vcf)' }
            ]}
          />
          <TextArea
            className="span-2"
            label="Or paste CSV or vCard text"
            value={csv}
            onChange={(v) => {
              setCsv(v);
              setFileName('');
              setPreview(null);
              setMapping(null);
              setResult(null);
            }}
            rows={5}
            placeholder="business_name,contact_name,phone,..."
          />
        </div>
        <div className="form-actions">
          <button type="button" className="btn primary" disabled={!csv.trim() || busy} onClick={() => void runPreview(false)}>
            Preview
          </button>
        </div>
      </section>

      <ErrorNotice error={error} />

      {preview && mapping ? (
        <>
          <section className="card" aria-labelledby="h-step2">
            <div className="card-head">
              <h2 id="h-step2" className="section-title">
                2. Check the columns
              </h2>
              <Badge tone="blue">{FORMAT_LABEL[preview.format]}</Badge>
            </div>
            <p className="small muted">Each Studio field takes one column from your file. Leave a field on "Not imported" to skip it.</p>
            <div className="form-grid three mapping-grid">
              {preview.fields.map((f) => (
                <SelectField
                  key={f}
                  label={FIELD_LABEL[f] ?? f}
                  value={mapping[f] ?? ''}
                  onChange={(v) => setMapping({ ...mapping, [f]: v })}
                  placeholder="Not imported"
                  options={preview.headers.map((h) => ({ value: h, label: h }))}
                />
              ))}
            </div>
            <div className="form-actions">
              <button type="button" className="btn" disabled={busy} onClick={() => void runPreview(true)}>
                <Icon name="refresh" /> Update preview
              </button>
            </div>
          </section>

          <section className="card" aria-labelledby="h-step3">
            <h2 id="h-step3" className="section-title">
              3. Preview and duplicates
            </h2>
            <p>
              {plural(preview.total, 'row')} in the file · {plural(preview.errors, 'row')} with errors · {plural(preview.duplicates, 'possible duplicate')} (same phone or
              email)
              {preview.dataRequests ? ` · ${plural(preview.dataRequests, 'data request')} from the website (logged, not added as leads)` : ''}
            </p>
            <fieldset>
              <legend>When a lead already exists</legend>
              {(
                [
                  ['skip', 'Skip it (keep what is in Studio)'],
                  ['update', 'Update it with the new details (empty cells never overwrite)'],
                  ['create', 'Add it anyway as a separate lead']
                ] as Array<[Dupes, string]>
              ).map(([value, label]) => (
                <label key={value} className="check radio-row">
                  <input type="radio" name="dupes" value={value} checked={duplicates === value} onChange={() => setDuplicates(value)} />
                  {label}
                </label>
              ))}
            </fieldset>
            <TableWrap label="Import preview">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">Row</th>
                    <th scope="col">Business</th>
                    <th scope="col">Contact</th>
                    <th scope="col">Phone</th>
                    <th scope="col">Email</th>
                    <th scope="col">Source</th>
                    <th scope="col">Status</th>
                    <th scope="col">Tags</th>
                    <th scope="col">Consent</th>
                    <th scope="col">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.row}>
                      <td className="num">{r.row}</td>
                      <td>
                        {r.dataRequest ? (
                          <>
                            <Badge tone="ink">Data request: {r.dataRequest.label}</Badge> {r.dataRequest.name}
                          </>
                        ) : (
                          r.lead?.business_name
                        )}
                      </td>
                      <td>{r.lead?.contact_name}</td>
                      <td className="nowrap">{r.lead?.phone}</td>
                      <td>{r.lead?.email}</td>
                      <td>{r.lead ? LEAD_SOURCE_LABEL[r.lead.source] : ''}</td>
                      <td>{r.lead ? LEAD_STATUS_LABEL[r.lead.status] : ''}</td>
                      <td className="small">{r.lead?.tags ?? ''}</td>
                      <td className="small">
                        {r.lead && (r.lead.consent_service !== null || r.lead.consent_marketing !== null)
                          ? `Service ${r.lead.consent_service ? 'yes' : 'no'}, marketing ${r.lead.consent_marketing ? 'yes' : 'no'}`
                          : ''}
                        {r.lead?.whatsapp_opt_in_at ? <div>WhatsApp opt-in {r.lead.whatsapp_opt_in_at}</div> : null}
                        {r.lead?.do_not_contact ? <Badge tone="red">Do not contact</Badge> : null}
                      </td>
                      <td className="small">
                        {r.error ? <Badge tone="red">{r.error}</Badge> : null}
                        {r.duplicateOf ? <Badge tone="amber">Duplicate of {r.duplicateOf.business_name}</Badge> : null}
                        {r.warnings.map((w) => (
                          <div key={w} className="muted">
                            {w}
                          </div>
                        ))}
                        {r.dataRequest ? <div className="muted">Logged for the compliance centre, not added as a lead.</div> : null}
                        {!r.error && !r.duplicateOf && !r.warnings.length && !r.dataRequest ? <Badge tone="green">OK</Badge> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            {preview.total > preview.rows.length ? <p className="small muted">Showing the first {preview.rows.length} rows.</p> : null}
            <div className="form-actions">
              <button type="button" className="btn primary" disabled={busy || !!result || importable <= 0} onClick={() => void runImport()}>
                <Icon name="upload" /> Import {plural(Math.max(importable, 0), 'row')}
              </button>
              <button type="button" className="btn ghost" onClick={startOver}>
                Start over
              </button>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
