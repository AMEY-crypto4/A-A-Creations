// Lead record: edit form (incl. priority, tags, finder reference, website score, WhatsApp opt-in and
// do-not-contact), Open WhatsApp + Log contact, outreach summary, convert to client, delete (confirmed and
// logged), consent records and the activity timeline with notes.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useCatalog, useSeed, useTab, useTabTitle } from '../../hooks.ts';
import type { Catalog } from '../../hooks.ts';
import { del, errorMessage, fieldErrors, post, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import {
  Badge,
  Checkbox,
  ErrorNotice,
  Link,
  Loading,
  NoteForm,
  Notice,
  PageHeader,
  SelectField,
  TextArea,
  TextField,
  Timeline,
  WhatsAppButton,
  options,
  toast,
  useConfirm
} from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { LogContactButton, contactSummary } from '../../components/LogContact.tsx';
import { formatDate, formatDateTime, todayIso } from '../../format.ts';
import { introMessage, leadMessage } from '../../messages.ts';
import { LEAD_SOURCES, LEAD_SOURCE_LABEL, LEAD_STATUSES, LEAD_STATUS_LABEL, STAGE_LABEL } from '../../../shared/constants.ts';
import type { LeadSource, LeadStatus, PipelineStage } from '../../../shared/constants.ts';
import { LEAD_PRIORITIES, LEAD_PRIORITY_LABEL } from '../../../shared/cadence.ts';
import type { LeadPriority } from '../../../shared/cadence.ts';
import type { Activity, Lead } from '../../types.ts';
import type { PageProps } from '../types.ts';
import { STATUS_TONE } from './LeadsPage.tsx';
import { PRIORITY_TONE } from '../home/TodayList.tsx';
import { LeadAuditCard } from '../audit/LeadAuditCard.tsx';

interface LeadValues {
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  industry: string;
  website: string;
  instagram: string;
  source: LeadSource;
  status: LeadStatus;
  follow_up_date: string;
  notes: string;
  priority: LeadPriority;
  tags: string;
  source_ref: string;
  website_score: string;
  whatsapp_opt_in_at: string;
  do_not_contact: boolean;
  lost_reason: string;
}

const EMPTY: LeadValues = {
  business_name: '',
  contact_name: '',
  phone: '',
  email: '',
  city: '',
  industry: '',
  website: '',
  instagram: '',
  source: 'walk_in',
  status: 'new',
  follow_up_date: '',
  notes: '',
  priority: 'warm',
  tags: '',
  source_ref: '',
  website_score: '',
  whatsapp_opt_in_at: '',
  do_not_contact: false,
  lost_reason: ''
};

function fromLead(l: Lead): LeadValues {
  return {
    business_name: l.business_name,
    contact_name: l.contact_name,
    phone: l.phone,
    email: l.email,
    city: l.city,
    industry: l.industry,
    website: l.website,
    instagram: l.instagram,
    source: l.source,
    status: l.status,
    follow_up_date: l.follow_up_date ?? '',
    notes: l.notes,
    priority: l.priority,
    tags: l.tags,
    source_ref: l.source_ref,
    website_score: l.website_score === null ? '' : String(l.website_score),
    whatsapp_opt_in_at: l.whatsapp_opt_in_at ?? '',
    do_not_contact: !!l.do_not_contact,
    lost_reason: l.lost_reason
  };
}

function toBody(v: LeadValues) {
  const score = v.website_score.trim();
  return {
    ...v,
    follow_up_date: v.do_not_contact ? null : v.follow_up_date || null,
    whatsapp_opt_in_at: v.whatsapp_opt_in_at || null,
    // A non-number is sent as typed so the server explains the problem.
    website_score: score === '' ? null : /^\d+$/.test(score) ? Number(score) : score,
    lost_reason: v.status === 'lost' ? v.lost_reason : ''
  };
}

export function industryOptions(catalog: Catalog | null) {
  return [...(catalog?.industries ?? []).map((i) => ({ value: i.id, label: i.name })), { value: 'other', label: 'Other' }];
}

function LeadFields({ values, set, errors, catalog }: { values: LeadValues; set: (v: LeadValues) => void; errors: FieldErrors; catalog: Catalog | null }) {
  const f =
    <K extends keyof LeadValues>(k: K) =>
    (value: LeadValues[K]) =>
      set({ ...values, [k]: value });
  return (
    <div className="form-grid">
      <TextField label="Business name" value={values.business_name} onChange={f('business_name')} error={errors.business_name} required maxLength={120} />
      <TextField label="Contact person" value={values.contact_name} onChange={f('contact_name')} error={errors.contact_name} maxLength={100} />
      <TextField label="Phone / WhatsApp" type="tel" value={values.phone} onChange={f('phone')} error={errors.phone} hint="With country code, e.g. +91 98200 00000" maxLength={20} />
      <TextField label="Email" type="email" value={values.email} onChange={f('email')} error={errors.email} maxLength={254} />
      <TextField label="City / area" value={values.city} onChange={f('city')} error={errors.city} maxLength={80} />
      <SelectField label="Industry" value={values.industry} onChange={f('industry')} error={errors.industry} placeholder="Choose…" options={industryOptions(catalog)} />
      <TextField label="Website" type="url" value={values.website} onChange={f('website')} error={errors.website} placeholder="https://" maxLength={300} />
      <TextField label="Instagram" value={values.instagram} onChange={f('instagram')} error={errors.instagram} placeholder="@handle or link" maxLength={200} />
      <SelectField label="Source" value={values.source} onChange={(v) => f('source')(v as LeadSource)} error={errors.source} options={options(LEAD_SOURCES, LEAD_SOURCE_LABEL)} />
      <SelectField label="Status" value={values.status} onChange={(v) => f('status')(v as LeadStatus)} error={errors.status} options={options(LEAD_STATUSES, LEAD_STATUS_LABEL)} />
      <SelectField label="Priority" value={values.priority} onChange={(v) => f('priority')(v as LeadPriority)} error={errors.priority} options={options(LEAD_PRIORITIES, LEAD_PRIORITY_LABEL)} />
      {values.status === 'lost' ? (
        <TextField label="Lost reason" value={values.lost_reason} onChange={f('lost_reason')} error={errors.lost_reason} maxLength={100} placeholder="e.g. no response, price, has a website" />
      ) : (
        <TextField
          label="Next follow-up"
          type="date"
          value={values.do_not_contact ? '' : values.follow_up_date}
          readOnly={values.do_not_contact}
          onChange={f('follow_up_date')}
          error={errors.follow_up_date}
          hint={values.do_not_contact ? 'Off: marked do not contact.' : undefined}
        />
      )}
      <TextField label="Tags" value={values.tags} onChange={f('tags')} error={errors.tags} maxLength={300} hint="Comma separated, e.g. retail, wholesale-mfg" />
      <TextField label="WhatsApp opt-in date" type="date" value={values.whatsapp_opt_in_at} onChange={f('whatsapp_opt_in_at')} error={errors.whatsapp_opt_in_at} hint="The day they agreed to WhatsApp messages." />
      <TextField label="Website score (0-100)" inputMode="numeric" value={values.website_score} onChange={f('website_score')} error={errors.website_score} maxLength={3} hint="Filled by the website audit tool, or by hand." />
      <TextField label="Finder reference" value={values.source_ref} onChange={f('source_ref')} error={errors.source_ref} maxLength={200} hint="e.g. google:place_id or osm:node/123" spellCheck={false} />
      <TextArea className="span-2" label="Notes" value={values.notes} onChange={f('notes')} error={errors.notes} maxLength={2000} rows={3} />
      <div className="span-2">
        <Checkbox
          label="Do not contact"
          checked={values.do_not_contact}
          onChange={(v) => set({ ...values, do_not_contact: v })}
          hint="They asked not to be contacted. Blocks WhatsApp buttons and follow-ups."
        />
      </div>
    </div>
  );
}

export function LeadNewPage() {
  const catalog = useCatalog();
  const tab = useTab();
  const [values, setValues] = useState<LeadValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tab.setDirty(JSON.stringify(values) !== JSON.stringify(EMPTY));
  }, [values, tab.setDirty]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await post<{ lead: Lead }>('/api/leads', toBody(values));
      tab.setDirty(false);
      toast('Lead added.');
      navigate(`/leads/${res.lead.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Leads" title="New lead" subtitle="Only what you know now. You can add the rest later." />
      <form className="card" onSubmit={submit} noValidate aria-label="New lead">
        <LeadFields values={values} set={setValues} errors={errors} catalog={catalog} />
        <ErrorNotice error={Object.keys(errors).length ? '' : error} />
        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={busy}>
            Save lead
          </button>
          <button type="button" className="btn ghost" onClick={() => tab.close()}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

interface LeadDetail {
  lead: Lead;
  activities: Activity[];
  consents: Array<{ id: number; given_at: string; notice_version: string; purpose: string; channel: string; form_name: string; source_page: string }>;
  client: { id: number; business_name: string; stage: PipelineStage } | null;
  today?: string;
}

export function LeadDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const catalog = useCatalog();
  const tab = useTab();
  const { data, error, loading } = useApi<LeadDetail>(`/api/leads/${encodeURIComponent(id)}`);
  const [values, setValues] = useState<LeadValues>(EMPTY);
  const [seed, setSeed] = useState<LeadValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDialog, confirm] = useConfirm();

  useTabTitle(data?.lead.business_name);
  useSeed(data?.lead ?? null, id, (lead) => {
    setValues(fromLead(lead));
    setSeed(fromLead(lead));
  });
  // A logged contact changes the record on the server: take the new values unless the form has edits.
  const serverValues = data ? JSON.stringify(fromLead(data.lead)) : '';
  const dirty = JSON.stringify(values) !== JSON.stringify(seed);
  useEffect(() => {
    if (!data || dirty) return;
    if (serverValues !== JSON.stringify(seed)) {
      setValues(fromLead(data.lead));
      setSeed(fromLead(data.lead));
    }
    // Runs only when the server copy changes.
  }, [serverValues]);
  useEffect(() => {
    tab.setDirty(dirty);
  }, [dirty, tab.setDirty]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Lead not found.'} /></div>;
  const lead = data.lead;
  const today = data.today ?? todayIso();
  const dnc = !!lead.do_not_contact;
  const closed = lead.status === 'won' || lead.status === 'lost';

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await put<{ lead: Lead }>(`/api/leads/${lead.id}`, toBody(values));
      setValues(fromLead(res.lead));
      setSeed(fromLead(res.lead));
      setErrors({});
      setSaveError('');
      toast('Lead saved.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const convert = async () => {
    const ok = await confirm({
      title: 'Convert to a client?',
      body: `${lead.business_name} becomes a client in the pipeline and this lead is marked Won. Its contact history moves to the client page.`,
      confirmLabel: 'Convert to client'
    });
    if (!ok) return;
    try {
      const res = await post<{ clientId: number }>(`/api/leads/${lead.id}/convert`);
      toast('Client created.');
      navigate(`/clients/${res.clientId}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this lead?',
      body: `${lead.business_name}, its notes and timeline are deleted for good. Consent records stay as evidence. The deletion is written to the audit log.`,
      confirmLabel: 'Delete lead',
      danger: true
    });
    if (!ok) return;
    try {
      await del(`/api/leads/${lead.id}`);
      toast('Lead deleted.');
      tab.setDirty(false);
      tab.close();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const name = lead.contact_name || lead.business_name;
  const subtitle = [
    LEAD_SOURCE_LABEL[lead.source],
    `added ${formatDate(lead.created_at)}`,
    contactSummary(lead, today),
    lead.follow_up_date ? `follow up ${formatDate(lead.follow_up_date)}` : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="page">
      <PageHeader
        eyebrow="Lead"
        title={lead.business_name}
        badge={
          <>
            <Badge tone={STATUS_TONE[lead.status]}>{LEAD_STATUS_LABEL[lead.status]}</Badge>{' '}
            <Badge tone={PRIORITY_TONE[lead.priority]}>{LEAD_PRIORITY_LABEL[lead.priority]}</Badge>
            {dnc ? (
              <>
                {' '}
                <Badge tone="red">Do not contact</Badge>
              </>
            ) : null}
          </>
        }
        subtitle={subtitle}
        actions={
          <>
            <WhatsAppButton blocked={dnc} phone={lead.phone} message={lead.contact_count ? leadMessage(catalog, name) : introMessage(catalog, name)} />
            <LogContactButton
              subject={{
                type: 'lead',
                id: lead.id,
                name: lead.business_name,
                status: lead.status,
                first_contacted_on: lead.first_contacted_on,
                whatsapp_opt_in_at: lead.whatsapp_opt_in_at,
                do_not_contact: lead.do_not_contact,
                contact_count: lead.contact_count,
                marketing_withdrawn_at: lead.marketing_withdrawn_at
              }}
            />
            {data.client ? (
              <Link to={`/clients/${data.client.id}`} className="btn">
                <Icon name="clients" /> Open client
              </Link>
            ) : (
              <button type="button" className="btn primary" onClick={() => void convert()}>
                <Icon name="clients" /> Convert to client
              </button>
            )}
          </>
        }
      />
      {dnc ? (
        <Notice tone="warn" title="Do not contact">
          This person asked not to be contacted. WhatsApp buttons and follow-ups are off. Untick Do not contact below only if they contact you again and agree.
        </Notice>
      ) : null}
      <div className="grid-2">
        <form className="card" onSubmit={save} noValidate aria-label="Lead details">
          <div className="card-head">
            <h2>Details</h2>
            {dirty ? <Badge tone="amber">Unsaved</Badge> : null}
          </div>
          <LeadFields values={values} set={setValues} errors={errors} catalog={catalog} />
          <ErrorNotice error={Object.keys(errors).length ? '' : saveError} />
          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={busy || !dirty}>
              Save changes
            </button>
            {dirty ? (
              <button type="button" className="btn ghost" onClick={() => setValues(seed)}>
                Undo changes
              </button>
            ) : null}
            <span className="spacer" />
            <button type="button" className="btn danger" onClick={() => void remove()}>
              <Icon name="trash" /> Delete lead
            </button>
          </div>
        </form>
        <div className="stack">
          {data.client ? (
            <section className="card">
              <h2 className="section-title">Client</h2>
              <Link to={`/clients/${data.client.id}`}>{data.client.business_name}</Link> <Badge tone="blue">{STAGE_LABEL[data.client.stage]}</Badge>
            </section>
          ) : null}
          <section className="card" aria-labelledby="h-outreach">
            <h2 className="section-title" id="h-outreach">
              Outreach
            </h2>
            <dl className="kv small">
              <dt>Contacts</dt>
              <dd data-testid="lead-contact-count">{lead.contact_count}</dd>
              <dt>First contact</dt>
              <dd>{lead.first_contacted_on ? formatDate(lead.first_contacted_on) : 'Not yet'}</dd>
              <dt>Last contact</dt>
              <dd>{lead.last_contacted_at ? formatDateTime(lead.last_contacted_at) : 'Not yet'}</dd>
              <dt>Next follow-up</dt>
              <dd>{dnc ? 'Off (do not contact)' : lead.follow_up_date ? formatDate(lead.follow_up_date) : closed ? 'Closed' : 'None set'}</dd>
              <dt>WhatsApp opt-in</dt>
              <dd>{lead.whatsapp_opt_in_at ? formatDate(lead.whatsapp_opt_in_at) : 'Not logged'}</dd>
              {lead.website_score !== null ? (
                <>
                  <dt>Website score</dt>
                  <dd>{lead.website_score} / 100</dd>
                </>
              ) : null}
              {lead.tags ? (
                <>
                  <dt>Tags</dt>
                  <dd>{lead.tags}</dd>
                </>
              ) : null}
              {lead.status === 'lost' && lead.lost_reason ? (
                <>
                  <dt>Lost because</dt>
                  <dd>{lead.lost_reason}</dd>
                </>
              ) : null}
            </dl>
          </section>
          <LeadAuditCard leadId={lead.id} website={lead.website} />
          <section className="card" aria-labelledby="h-consent">
            <h2 className="section-title" id="h-consent">
              Consent
            </h2>
            {lead.marketing_withdrawn_at ? (
              <p>
                <Badge tone="red">Marketing consent withdrawn</Badge> <span className="small muted">on {formatDate(lead.marketing_withdrawn_at.slice(0, 10))}</span>
              </p>
            ) : null}
            {lead.consent_service === null && lead.consent_marketing === null ? (
              <p className="small muted">No website form consent. Leads added by hand come from a direct conversation; log their WhatsApp opt-in above.</p>
            ) : (
              <dl className="kv small">
                <dt>Service enquiry</dt>
                <dd>{lead.consent_service ? 'Given' : 'Not given'}</dd>
                <dt>Marketing</dt>
                <dd>{lead.consent_marketing ? 'Given' : 'Not given'}</dd>
                {lead.notice_version ? (
                  <>
                    <dt>Notice version</dt>
                    <dd>{lead.notice_version}</dd>
                  </>
                ) : null}
                {lead.submitted_at ? (
                  <>
                    <dt>Submitted</dt>
                    <dd>{formatDateTime(lead.submitted_at)}</dd>
                  </>
                ) : null}
              </dl>
            )}
            {data.consents.length ? (
              <ul className="list-plain small">
                {data.consents.map((c) => (
                  <li key={c.id}>
                    <span>
                      {c.purpose.replace(/_/g, ' ')} · notice {c.notice_version}
                    </span>
                    <span className="muted">{formatDateTime(c.given_at)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
          <section className="card" aria-labelledby="h-timeline">
            <h2 className="section-title" id="h-timeline">
              Timeline
            </h2>
            <NoteForm endpoint={`/api/leads/${lead.id}/notes`} />
            <Timeline items={data.activities} />
          </section>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
