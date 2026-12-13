// New quote and quote record: lines from the price list, status flow (draft -> sent -> accepted / declined),
// deposit and balance invoices, print view, WhatsApp and the internal margin panel.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useCatalog, useSeed, useTab, useTabTitle } from '../../hooks.ts';
import { del, errorMessage, fieldErrors, post, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { Badge, ErrorNotice, Link, Loading, Notice, PageHeader, SelectField, TableWrap, TextField, WhatsAppButton, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { DocForm, docBody, taxModeFor } from '../../components/DocForm.tsx';
import type { DocValues } from '../../components/DocForm.tsx';
import { fromLines } from '../../components/LinesEditor.tsx';
import { formatDate, formatPaise } from '../../format.ts';
import { quoteMessage } from '../../messages.ts';
import { INVOICE_KIND_LABEL, INVOICE_STATUS_LABEL, QUOTE_STATUS_LABEL, STAGE_LABEL } from '../../../shared/constants.ts';
import type { InvoiceKind, InvoiceStatus, QuoteStatus } from '../../../shared/constants.ts';
import type { Client, DocClient, Line, Quote } from '../../types.ts';
import type { PageProps } from '../types.ts';
import { invoiceTone, quoteTone } from './QuotesPage.tsx';

export function QuoteNewPage({ query }: PageProps) {
  const catalog = useCatalog();
  const tab = useTab();
  const clients = useApi<{ clients: Client[] }>('/api/clients', { live: false });
  const [clientId, setClientId] = useState(query.get('client') ?? '');
  const [title, setTitle] = useState('');
  const [doc, setDoc] = useState<DocValues>({ lines: [], discount: '0', taxRate: '18', notes: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tab.setDirty(doc.lines.length > 0 || !!title);
  }, [doc.lines.length, title, tab.setDirty]);

  if (!catalog || (clients.loading && !clients.data)) return <div className="page"><Loading /></div>;
  const list = clients.data?.clients ?? [];
  const client = list.find((c) => String(c.id) === clientId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await post<{ quote: Quote }>('/api/quotes', { client_id: Number(clientId) || null, title, ...docBody(doc) });
      tab.setDirty(false);
      toast(`Quote ${res.quote.number} saved as a draft.`);
      navigate(`/quotes/${res.quote.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="page wide" onSubmit={submit} noValidate>
      <PageHeader
        eyebrow="Quotes"
        title="New quote"
        subtitle="Saved as a draft with the next AA-Q number. Prices come from the price list; you can change any line."
        actions={
          <button type="submit" className="btn primary" disabled={busy || !doc.lines.length}>
            Save draft
          </button>
        }
      />
      {!list.length ? (
        <Notice tone="warn" title="Add a client first">
          Quotes belong to a client. <Link to="/clients/new">Add a client</Link> or convert a lead.
        </Notice>
      ) : null}
      <section className="card">
        <div className="form-grid">
          <SelectField
            label="Client"
            value={clientId}
            onChange={setClientId}
            placeholder="Choose a client…"
            options={list.map((c) => ({ value: String(c.id), label: c.city ? `${c.business_name} (${c.city})` : c.business_name }))}
            error={errors.client_id}
            required
          />
          <TextField label="Title" value={title} onChange={setTitle} placeholder="e.g. Website for Sharma Sweets" maxLength={120} error={errors.title} />
        </div>
      </section>
      <DocForm values={doc} set={setDoc} errors={errors} catalog={catalog} taxMode={taxModeFor(catalog, client?.state ?? '')} showPicker />
      <ErrorNotice error={Object.keys(errors).length ? 'Please fix the highlighted fields.' : error} />
    </form>
  );
}

interface QuoteDetail {
  quote: Quote;
  lines: Line[];
  client: DocClient;
  invoices: Array<{ id: number; number: string | null; kind: InvoiceKind; status: InvoiceStatus; total: number; amount_paid: number; taxable: number }>;
  editable: boolean;
  transitions: QuoteStatus[];
  depositPercent: number;
}

const ACTION_LABEL: Record<QuoteStatus, string> = {
  sent: 'Mark as sent',
  accepted: 'Mark accepted',
  declined: 'Mark declined',
  draft: 'Back to draft',
  expired: 'Expired'
};

export function QuoteDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const catalog = useCatalog();
  const tab = useTab();
  const { data, error, loading } = useApi<QuoteDetail>(`/api/quotes/${encodeURIComponent(id)}`);
  const [title, setTitle] = useState('');
  const [doc, setDoc] = useState<DocValues>({ lines: [], discount: '0', taxRate: '18', notes: '' });
  const [seed, setSeed] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDialog, confirm] = useConfirm();

  const snapshot = (t: string, d: DocValues) => JSON.stringify({ t, l: d.lines.map(({ key: _k, ...rest }) => rest), d: d.discount, r: d.taxRate, n: d.notes });
  const seedFrom = (q: Quote, lines: Line[]) => {
    const d: DocValues = { lines: fromLines(lines), discount: String(q.discount_percent), taxRate: String(q.tax_rate), notes: q.notes };
    setTitle(q.title);
    setDoc(d);
    setSeed(snapshot(q.title, d));
  };
  useTabTitle(data ? `Quote ${data.quote.number}` : null);
  useSeed(data, `${id}:${data?.quote.updated_at ?? ''}:${data?.quote.status ?? ''}`, (d) => seedFrom(d.quote, d.lines));
  const dirty = !!seed && snapshot(title, doc) !== seed;
  useEffect(() => {
    tab.setDirty(dirty);
  }, [dirty, tab.setDirty]);

  if ((loading && !data) || !catalog) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Quote not found.'} /></div>;
  const { quote: q, client } = data;
  const activeInvoices = data.invoices.filter((i) => i.status !== 'void');
  const canDeposit = q.status === 'accepted' && !activeInvoices.some((i) => i.kind === 'deposit' || i.kind === 'balance');
  const canBalance = q.status === 'accepted' && !activeInvoices.some((i) => i.kind === 'balance');

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await put<{ quote: Quote }>(`/api/quotes/${q.id}`, { title, ...docBody(doc) });
      setErrors({});
      setSaveError('');
      setSeed(snapshot(title, doc));
      toast('Quote saved.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status: QuoteStatus) => {
    if (status === 'declined') {
      const ok = await confirm({ title: `Mark ${q.number} declined?`, body: 'You can move it back to draft later.', confirmLabel: 'Mark declined', danger: true });
      if (!ok) return;
    }
    try {
      await post(`/api/quotes/${q.id}/status`, { status });
      toast(`Quote ${QUOTE_STATUS_LABEL[status].toLowerCase()}.`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const makeInvoice = async (kind: 'deposit' | 'balance') => {
    try {
      const res = await post<{ invoiceId: number }>(`/api/quotes/${q.id}/${kind}-invoice`);
      toast(`${kind === 'deposit' ? 'Deposit' : 'Balance'} invoice drafted.`);
      navigate(`/invoices/${res.invoiceId}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: `Delete draft ${q.number}?`, body: 'The number is not reused. This is written to the audit log.', confirmLabel: 'Delete draft', danger: true });
    if (!ok) return;
    try {
      await del(`/api/quotes/${q.id}`);
      toast('Draft deleted.');
      tab.setDirty(false);
      tab.close();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const name = client.contact_name || client.business_name;

  return (
    <form className="page wide" onSubmit={save} noValidate>
      <PageHeader
        eyebrow={`Quote · ${client.business_name}`}
        title={q.number}
        badge={<Badge tone={quoteTone(q.status)}>{QUOTE_STATUS_LABEL[q.status]}</Badge>}
        subtitle={
          <>
            For <Link to={`/clients/${client.id}`}>{client.business_name}</Link> ({STAGE_LABEL[client.stage]}) · dated {formatDate(q.issue_date)} · valid until {formatDate(q.valid_until)}
          </>
        }
        actions={
          <>
            <Link to={`/quotes/${q.id}/print`} className="btn">
              <Icon name="print" /> Print / PDF
            </Link>
            <Link to={`/tools/proposals/new?client=${client.id}&quote=${q.id}`} className="btn">
              <Icon name="proposals" /> Proposal
            </Link>
            <WhatsAppButton phone={client.phone} label="Send on WhatsApp" message={quoteMessage(catalog, { name, number: q.number, title: q.title, total: q.total, validUntil: q.valid_until })} />
          </>
        }
      />

      <section className="card status-card" aria-label="Quote status">
        <div className="actions">
          <span className="small muted">Next step:</span>
          {data.transitions.map((s) => (
            <button key={s} type="button" className={`btn small ${s === 'accepted' || (s === 'sent' && q.status === 'draft') ? 'primary' : ''}`} disabled={dirty} onClick={() => void setStatus(s)}>
              {ACTION_LABEL[s]}
            </button>
          ))}
          {dirty ? <span className="small muted">Save your changes first.</span> : null}
          <span className="spacer" />
          {canDeposit ? (
            <button type="button" className="btn small primary" onClick={() => void makeInvoice('deposit')}>
              <Icon name="invoices" /> Create {data.depositPercent}% deposit invoice
            </button>
          ) : null}
          {canBalance ? (
            <button type="button" className="btn small" onClick={() => void makeInvoice('balance')}>
              <Icon name="invoices" /> Create balance invoice
            </button>
          ) : null}
          {q.status === 'accepted' ? (
            <Link to={`/projects/new?client=${client.id}&quote=${q.id}`} className="btn small">
              <Icon name="projects" /> Start project
            </Link>
          ) : null}
        </div>
      </section>

      {data.invoices.length ? (
        <section className="card" aria-labelledby="h-qinv">
          <h2 className="section-title" id="h-qinv">
            Invoices from this quote
          </h2>
          <TableWrap label="Invoices from this quote">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Status</th>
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
                    <td className="num">{formatPaise(i.total)}</td>
                    <td className="num">{formatPaise(i.amount_paid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </section>
      ) : null}

      {data.editable ? (
        <>
          <section className="card">
            <TextField label="Title" value={title} onChange={setTitle} maxLength={120} error={errors.title} />
          </section>
          <DocForm values={doc} set={setDoc} errors={errors} catalog={catalog} taxMode={taxModeFor(catalog, client.state ?? '')} showPicker />
          <ErrorNotice error={Object.keys(errors).length ? 'Please fix the highlighted fields.' : saveError} />
          <div className="form-actions sticky-actions">
            <button type="submit" className="btn primary" disabled={busy || !dirty}>
              Save quote
            </button>
            {dirty ? (
              <button type="button" className="btn ghost" onClick={() => seedFrom(q, data.lines)}>
                Undo changes
              </button>
            ) : null}
            <span className="spacer" />
            {q.status === 'draft' ? (
              <button type="button" className="btn danger" onClick={() => void remove()}>
                <Icon name="trash" /> Delete draft
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <Notice>
            {q.status === 'accepted' ? 'Accepted quotes are locked. Move it back to draft to change it (only while it has no invoices).' : 'Move this quote back to draft to edit it.'}
          </Notice>
          <DocForm
            values={doc}
            set={() => undefined}
            errors={{}}
            catalog={catalog}
            taxMode={q.tax_mode}
            showPicker={false}
            readOnly
          />
        </>
      )}
      {confirmDialog}
    </form>
  );
}
