// Client record: stage, quotes, invoices, projects, details form, outreach (Log contact, follow-up, WhatsApp
// opt-in, do-not-contact) and the timeline, which includes the history of the lead it came from.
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
  Empty,
  ErrorNotice,
  Link,
  Loading,
  NoteForm,
  Notice,
  PageHeader,
  SelectField,
  TableWrap,
  TextArea,
  TextField,
  Timeline,
  WhatsAppButton,
  toast,
  useConfirm
} from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, formatDateTime, formatPaise, todayIso } from '../../format.ts';
import { LogContactButton, contactSummary } from '../../components/LogContact.tsx';
import { leadMessage } from '../../messages.ts';
import { ClientWebsiteLink } from '../sitegen/ClientWebsiteLink.tsx';
import {
  INDIAN_STATES,
  INVOICE_KIND_LABEL,
  INVOICE_STATUS_LABEL,
  PIPELINE_STAGES,
  PROJECT_STATUS_LABEL,
  PROJECT_TYPE_LABEL,
  QUOTE_STATUS_LABEL,
  STAGE_LABEL
} from '../../../shared/constants.ts';
import type { InvoiceKind, InvoiceStatus, PipelineStage, ProjectStatus, ProjectType, QuoteStatus } from '../../../shared/constants.ts';
import type { Activity, Client } from '../../types.ts';
import type { PageProps } from '../types.ts';
import { industryOptions } from '../leads/LeadDetailPage.tsx';
import { stageTone } from './ClientsPage.tsx';
import { invoiceTone, quoteTone } from '../quotes/QuotesPage.tsx';
import { ClientProposalsCard } from '../proposals/ClientProposalsCard.tsx';

interface ClientValues {
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  industry: string;
  gstin: string;
  website: string;
  instagram: string;
  notes: string;
  follow_up_date: string;
  whatsapp_opt_in_at: string;
  do_not_contact: boolean;
}

const EMPTY: ClientValues = {
  business_name: '',
  contact_name: '',
  phone: '',
  email: '',
  city: '',
  state: '',
  industry: '',
  gstin: '',
  website: '',
  instagram: '',
  notes: '',
  follow_up_date: '',
  whatsapp_opt_in_at: '',
  do_not_contact: false
};

function fromClient(c: Client): ClientValues {
  return {
    business_name: c.business_name,
    contact_name: c.contact_name,
    phone: c.phone,
    email: c.email,
    city: c.city,
    state: c.state,
    industry: c.industry,
    gstin: c.gstin,
    website: c.website,
    instagram: c.instagram,
    notes: c.notes,
    follow_up_date: c.follow_up_date ?? '',
    whatsapp_opt_in_at: c.whatsapp_opt_in_at ?? '',
    do_not_contact: !!c.do_not_contact
  };
}

function toBody(v: ClientValues) {
  return { ...v, follow_up_date: v.do_not_contact ? null : v.follow_up_date || null, whatsapp_opt_in_at: v.whatsapp_opt_in_at || null };
}

function ClientFields({ values, set, errors, catalog }: { values: ClientValues; set: (v: ClientValues) => void; errors: FieldErrors; catalog: Catalog | null }) {
  const f =
    <K extends keyof ClientValues>(k: K) =>
    (value: ClientValues[K]) =>
      set({ ...values, [k]: value });
  return (
    <div className="form-grid">
      <TextField label="Business name" value={values.business_name} onChange={f('business_name')} error={errors.business_name} required maxLength={120} />
      <TextField label="Contact person" value={values.contact_name} onChange={f('contact_name')} error={errors.contact_name} maxLength={100} />
      <TextField label="Phone / WhatsApp" type="tel" value={values.phone} onChange={f('phone')} error={errors.phone} hint="With country code, e.g. +91 98200 00000" maxLength={20} />
      <TextField label="Email" type="email" value={values.email} onChange={f('email')} error={errors.email} maxLength={254} />
      <TextField label="City / area" value={values.city} onChange={f('city')} error={errors.city} maxLength={80} />
      <SelectField
        label="State"
        value={values.state}
        onChange={f('state')}
        error={errors.state}
        placeholder="Choose…"
        hint="Sets CGST+SGST or IGST once you are GST-registered."
        options={INDIAN_STATES.map((s) => ({ value: s.name, label: s.name }))}
      />
      <SelectField label="Industry" value={values.industry} onChange={f('industry')} error={errors.industry} placeholder="Choose…" options={industryOptions(catalog)} />
      <TextField label="Client GSTIN" value={values.gstin} onChange={f('gstin')} error={errors.gstin} hint="Only if the client is GST-registered." maxLength={15} />
      <TextField label="Website" type="url" value={values.website} onChange={f('website')} error={errors.website} placeholder="https://" maxLength={300} />
      <TextField label="Instagram" value={values.instagram} onChange={f('instagram')} error={errors.instagram} maxLength={200} />
      <TextField
        label="Next follow-up"
        type="date"
        value={values.do_not_contact ? '' : values.follow_up_date}
        readOnly={values.do_not_contact}
        onChange={f('follow_up_date')}
        error={errors.follow_up_date}
        hint={values.do_not_contact ? 'Off: marked do not contact.' : undefined}
      />
      <TextField label="WhatsApp opt-in date" type="date" value={values.whatsapp_opt_in_at} onChange={f('whatsapp_opt_in_at')} error={errors.whatsapp_opt_in_at} hint="The day they agreed to WhatsApp messages." />
      <TextArea className="span-2" label="Notes" value={values.notes} onChange={f('notes')} error={errors.notes} maxLength={2000} />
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

export function ClientNewPage() {
  const catalog = useCatalog();
  const tab = useTab();
  const [values, setValues] = useState<ClientValues>(EMPTY);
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
      const res = await post<{ client: Client }>('/api/clients', toBody(values));
      tab.setDirty(false);
      toast('Client added.');
      navigate(`/clients/${res.client.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Clients" title="New client" subtitle="Most clients start as a lead. Add one here when someone comes straight to you." />
      <form className="card" onSubmit={submit} noValidate aria-label="New client">
        <ClientFields values={values} set={setValues} errors={errors} catalog={catalog} />
        <ErrorNotice error={Object.keys(errors).length ? '' : error} />
        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={busy}>
            Save client
          </button>
          <button type="button" className="btn ghost" onClick={() => tab.close()}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

interface ClientDetail {
  client: Client;
  activities: Activity[];
  quotes: Array<{ id: number; number: string; status: QuoteStatus; title: string; issue_date: string; valid_until: string; total: number }>;
  invoices: Array<{ id: number; number: string | null; kind: InvoiceKind; status: InvoiceStatus; issue_date: string | null; due_date: string | null; total: number; amount_paid: number }>;
  projects: Array<{ id: number; name: string; type: ProjectType; status: ProjectStatus; start_date: string | null; due_date: string | null }>;
  leads: Array<{ id: number; business_name: string; source: string; created_at: string }>;
  today?: string;
}

export function ClientDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const catalog = useCatalog();
  const tab = useTab();
  const { data, error, loading } = useApi<ClientDetail>(`/api/clients/${encodeURIComponent(id)}`);
  const [values, setValues] = useState<ClientValues>(EMPTY);
  const [seed, setSeed] = useState<ClientValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [moveTo, setMoveTo] = useState('');
  const [confirmDialog, confirm] = useConfirm();

  useTabTitle(data?.client.business_name);
  useSeed(data?.client ?? null, id, (c) => {
    setValues(fromClient(c));
    setSeed(fromClient(c));
  });
  const dirty = JSON.stringify(values) !== JSON.stringify(seed);
  // A logged contact changes the record on the server: take the new values unless the form has edits.
  const serverValues = data ? JSON.stringify(fromClient(data.client)) : '';
  useEffect(() => {
    if (!data || dirty) return;
    if (serverValues !== JSON.stringify(seed)) {
      setValues(fromClient(data.client));
      setSeed(fromClient(data.client));
    }
    // Runs only when the server copy changes.
  }, [serverValues]);
  useEffect(() => {
    tab.setDirty(dirty);
  }, [dirty, tab.setDirty]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Client not found.'} /></div>;
  const c = data.client;
  const today = data.today ?? todayIso();
  const dnc = !!c.do_not_contact;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await put<{ client: Client }>(`/api/clients/${c.id}`, toBody(values));
      setValues(fromClient(res.client));
      setSeed(fromClient(res.client));
      setErrors({});
      setSaveError('');
      toast('Client saved.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const move = async (stage: PipelineStage) => {
    try {
      await post(`/api/clients/${c.id}/stage`, { stage });
      toast(`Moved to ${STAGE_LABEL[stage]}.`);
      setMoveTo('');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this client?',
      body: 'Only clients without quotes, invoices or projects can be deleted. Otherwise mark them Lost. The deletion is written to the audit log.',
      confirmLabel: 'Delete client',
      danger: true
    });
    if (!ok) return;
    try {
      await del(`/api/clients/${c.id}`);
      toast('Client deleted.');
      tab.setDirty(false);
      tab.close();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Client"
        title={c.business_name}
        badge={
          <>
            <Badge tone={stageTone(c.stage)}>{STAGE_LABEL[c.stage]}</Badge>
            {dnc ? (
              <>
                {' '}
                <Badge tone="red">Do not contact</Badge>
              </>
            ) : null}
          </>
        }
        subtitle={[c.contact_name, c.city, c.state].filter(Boolean).join(' · ') || 'No contact details yet'}
        actions={
          <>
            <WhatsAppButton blocked={dnc} phone={c.phone} message={leadMessage(catalog, c.contact_name || c.business_name)} />
            <LogContactButton
              subject={{
                type: 'client',
                id: c.id,
                name: c.business_name,
                status: null,
                first_contacted_on: c.first_contacted_on,
                whatsapp_opt_in_at: c.whatsapp_opt_in_at,
                do_not_contact: c.do_not_contact,
                contact_count: c.contact_count,
                marketing_withdrawn_at: c.marketing_withdrawn_at
              }}
            />
            <Link to={`/quotes/new?client=${c.id}`} className="btn primary">
              <Icon name="quotes" /> New quote
            </Link>
            <Link to={`/invoices/new?client=${c.id}`} className="btn">
              <Icon name="invoices" /> New invoice
            </Link>
            <Link to={`/projects/new?client=${c.id}`} className="btn">
              <Icon name="projects" /> New project
            </Link>
            <ClientWebsiteLink clientId={c.id} />
          </>
        }
      />
      {dnc ? (
        <Notice tone="warn" title="Do not contact">
          This client asked not to be contacted with follow-ups. WhatsApp buttons and follow-up reminders are off.
        </Notice>
      ) : null}
      <div className="grid-2">
        <div className="stack">
          <section className="card" aria-labelledby="h-quotes">
            <div className="card-head">
              <h2 id="h-quotes">Quotes</h2>
            </div>
            {data.quotes.length ? (
              <TableWrap label="Quotes for this client">
                <table className="data">
                  <thead>
                    <tr>
                      <th scope="col">Number</th>
                      <th scope="col">Title</th>
                      <th scope="col">Status</th>
                      <th scope="col">Valid until</th>
                      <th scope="col" className="num">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.quotes.map((q) => (
                      <tr key={q.id}>
                        <td>
                          <Link to={`/quotes/${q.id}`}>{q.number}</Link>
                        </td>
                        <td>{q.title}</td>
                        <td>
                          <Badge tone={quoteTone(q.status)}>{QUOTE_STATUS_LABEL[q.status]}</Badge>
                        </td>
                        <td className="nowrap">{formatDate(q.valid_until)}</td>
                        <td className="num">{formatPaise(q.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <p className="muted small">No quotes yet.</p>
            )}
          </section>
          <ClientProposalsCard clientId={c.id} />
          <section className="card" aria-labelledby="h-invoices">
            <div className="card-head">
              <h2 id="h-invoices">Invoices</h2>
            </div>
            {data.invoices.length ? (
              <TableWrap label="Invoices for this client">
                <table className="data">
                  <thead>
                    <tr>
                      <th scope="col">Number</th>
                      <th scope="col">Kind</th>
                      <th scope="col">Status</th>
                      <th scope="col">Due</th>
                      <th scope="col" className="num">
                        Total
                      </th>
                      <th scope="col" className="num">
                        Paid
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link to={`/invoices/${i.id}`}>{i.number ?? 'Draft'}</Link>
                        </td>
                        <td>{INVOICE_KIND_LABEL[i.kind]}</td>
                        <td>
                          <Badge tone={invoiceTone(i.status)}>{INVOICE_STATUS_LABEL[i.status]}</Badge>
                        </td>
                        <td className="nowrap">{formatDate(i.due_date)}</td>
                        <td className="num">{formatPaise(i.total)}</td>
                        <td className="num">{formatPaise(i.amount_paid)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <p className="muted small">No invoices yet.</p>
            )}
          </section>
          <section className="card" aria-labelledby="h-projects">
            <div className="card-head">
              <h2 id="h-projects">Projects</h2>
            </div>
            {data.projects.length ? (
              <ul className="list-plain">
                {data.projects.map((p) => (
                  <li key={p.id}>
                    <span>
                      <Link to={`/projects/${p.id}`}>{p.name}</Link> <span className="small muted">{PROJECT_TYPE_LABEL[p.type]}</span>
                    </span>
                    <span className="actions">
                      {p.due_date ? <span className="small muted">due {formatDate(p.due_date)}</span> : null}
                      <Badge tone={p.status === 'done' ? 'green' : p.status === 'active' ? 'blue' : 'plain'}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No projects yet.</p>
            )}
          </section>
          <form className="card" onSubmit={save} noValidate aria-label="Client details">
            <div className="card-head">
              <h2>Details</h2>
              {dirty ? <Badge tone="amber">Unsaved</Badge> : null}
            </div>
            <ClientFields values={values} set={setValues} errors={errors} catalog={catalog} />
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
                <Icon name="trash" /> Delete client
              </button>
            </div>
          </form>
        </div>
        <div className="stack">
          <section className="card" aria-labelledby="h-stage">
            <h2 className="section-title" id="h-stage">
              Pipeline stage
            </h2>
            <p className="small muted">
              In {STAGE_LABEL[c.stage]} since {formatDate(c.stage_changed_at)}. Quotes, payments and projects move clients forward automatically.
            </p>
            <div className="toolbar">
              <div className="grow">
                <SelectField
                  label="Move to"
                  value={moveTo}
                  onChange={setMoveTo}
                  placeholder="Choose a stage…"
                  options={PIPELINE_STAGES.filter((s) => s !== c.stage).map((s) => ({ value: s, label: STAGE_LABEL[s] }))}
                />
              </div>
              <button type="button" className="btn" disabled={!moveTo} onClick={() => void move(moveTo as PipelineStage)}>
                Move
              </button>
            </div>
          </section>
          <section className="card" aria-labelledby="h-coutreach">
            <h2 className="section-title" id="h-coutreach">
              Contact
            </h2>
            <dl className="kv small">
              <dt>History</dt>
              <dd data-testid="client-contact-summary">{contactSummary(c, today)}</dd>
              <dt>Last contact</dt>
              <dd>{c.last_contacted_at ? formatDateTime(c.last_contacted_at) : 'Not yet'}</dd>
              <dt>Next follow-up</dt>
              <dd>{dnc ? 'Off (do not contact)' : c.follow_up_date ? formatDate(c.follow_up_date) : 'None set'}</dd>
              <dt>WhatsApp opt-in</dt>
              <dd>{c.whatsapp_opt_in_at ? formatDate(c.whatsapp_opt_in_at) : 'Not logged'}</dd>
              {c.marketing_withdrawn_at ? (
                <>
                  <dt>Marketing</dt>
                  <dd>
                    <Badge tone="red">Consent withdrawn</Badge> {formatDate(c.marketing_withdrawn_at.slice(0, 10))}
                  </dd>
                </>
              ) : null}
            </dl>
          </section>
          {data.leads.length ? (
            <section className="card">
              <h2 className="section-title">Came from</h2>
              {data.leads.map((l) => (
                <div key={l.id}>
                  <Link to={`/leads/${l.id}`}>Lead: {l.business_name}</Link> <span className="small muted">added {formatDate(l.created_at)}</span>
                </div>
              ))}
            </section>
          ) : null}
          <section className="card" aria-labelledby="h-ctimeline">
            <h2 className="section-title" id="h-ctimeline">
              Timeline
            </h2>
            {data.leads.length ? <p className="small muted">Includes the history of the lead this client came from.</p> : null}
            <NoteForm endpoint={`/api/clients/${c.id}/notes`} />
            {data.activities.length ? <Timeline items={data.activities} /> : <Empty title="No activity yet" />}
          </section>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
