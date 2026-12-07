// New invoice and invoice record: edit while draft, issue (gets the next AA-INV number and locks), record
// payments (no overpayment), void with a reason, print view and WhatsApp.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useCatalog, useSeed, useTab, useTabTitle } from '../../hooks.ts';
import { del, errorMessage, fieldErrors, post, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { Badge, Dialog, ErrorNotice, Link, Loading, Notice, PageHeader, SelectField, TableWrap, TextArea, TextField, WhatsAppButton, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { DocForm, docBody, taxModeFor } from '../../components/DocForm.tsx';
import type { DocValues } from '../../components/DocForm.tsx';
import { fromLines } from '../../components/LinesEditor.tsx';
import { dueLabel, formatDate, formatPaise, paiseToInput, parseRupees, todayIso } from '../../format.ts';
import { invoiceMessage } from '../../messages.ts';
import { INVOICE_KIND_LABEL, INVOICE_STATUS_LABEL, PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from '../../../shared/constants.ts';
import type { PaymentMethod } from '../../../shared/constants.ts';
import type { Client, DocClient, Invoice, Line, Payment } from '../../types.ts';
import type { PageProps } from '../types.ts';
import { invoiceTone } from '../quotes/QuotesPage.tsx';

export function InvoiceNewPage({ query }: PageProps) {
  const catalog = useCatalog();
  const tab = useTab();
  const clients = useApi<{ clients: Client[] }>('/api/clients', { live: false });
  const [clientId, setClientId] = useState(query.get('client') ?? '');
  const [doc, setDoc] = useState<DocValues>({ lines: [], discount: '0', taxRate: '18', notes: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    tab.setDirty(doc.lines.length > 0);
  }, [doc.lines.length, tab.setDirty]);

  if (!catalog || (clients.loading && !clients.data)) return <div className="page"><Loading /></div>;
  const list = clients.data?.clients ?? [];
  const client = list.find((c) => String(c.id) === clientId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await post<{ invoice: Invoice }>('/api/invoices', { client_id: Number(clientId) || null, ...docBody(doc) });
      tab.setDirty(false);
      toast('Draft invoice saved.');
      navigate(`/invoices/${res.invoice.id}`, { replace: true });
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
        eyebrow="Invoices"
        title="New invoice"
        subtitle="For work without a quote (care plans, one-off jobs). Deposit and balance invoices come from the quote."
        actions={
          <button type="submit" className="btn primary" disabled={busy || !doc.lines.length}>
            Save draft
          </button>
        }
      />
      <section className="card">
        <div className="form-grid">
          <SelectField
            label="Client"
            value={clientId}
            onChange={setClientId}
            placeholder="Choose a client…"
            options={list.map((c) => ({ value: String(c.id), label: c.business_name }))}
            error={errors.client_id}
            required
          />
        </div>
      </section>
      <DocForm values={doc} set={setDoc} errors={errors} catalog={catalog} taxMode={taxModeFor(catalog, client?.state ?? '')} showPicker />
      <ErrorNotice error={Object.keys(errors).length ? 'Please fix the highlighted fields.' : error} />
    </form>
  );
}

interface InvoiceDetail {
  invoice: Invoice;
  lines: Line[];
  payments: Payment[];
  client: DocClient;
  quote: { id: number; number: string; title: string; total: number; taxable: number } | null;
  balanceDue: number;
  today: string;
  dueDays: number;
}

function PaymentForm({ inv, balance, today }: { inv: Invoice; balance: number; today: string }) {
  const [paidOn, setPaidOn] = useState(today);
  const [amount, setAmount] = useState(paiseToInput(balance));
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setAmount(paiseToInput(balance)), [balance]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const paise = parseRupees(amount);
    if (paise === null || paise <= 0) {
      setErrors({ amount_paise: 'Enter the amount received in rupees.' });
      return;
    }
    setBusy(true);
    try {
      await post(`/api/invoices/${inv.id}/payments`, { paid_on: paidOn, amount_paise: paise, method, reference });
      setErrors({});
      setError('');
      setReference('');
      toast(`Payment of ${formatPaise(paise)} recorded.`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Record a payment" className="stack">
      <div className="form-grid">
        <TextField label="Received on" type="date" value={paidOn} onChange={setPaidOn} max={today} error={errors.paid_on} required />
        <TextField label="Amount (₹)" value={amount} onChange={setAmount} inputMode="decimal" error={errors.amount_paise} hint={`Balance due ${formatPaise(balance)}`} required />
        <SelectField label="Method" value={method} onChange={(v) => setMethod(v as PaymentMethod)} options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
        <TextField
          label="Reference (last 4 only)"
          value={reference}
          onChange={(v) => setReference(v.replace(/[^A-Za-z0-9]/g, '').slice(-4))}
          maxLength={4}
          error={errors.reference}
          hint="Last 4 characters of the UPI or bank reference. Never the full number."
        />
      </div>
      {error && !Object.keys(errors).length ? <Notice tone="error">{error}</Notice> : null}
      <div>
        <button type="submit" className="btn primary" disabled={busy}>
          Record payment
        </button>
      </div>
    </form>
  );
}

export function InvoiceDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const catalog = useCatalog();
  const tab = useTab();
  const { data, error, loading } = useApi<InvoiceDetail>(`/api/invoices/${encodeURIComponent(id)}`);
  const [doc, setDoc] = useState<DocValues>({ lines: [], discount: '0', taxRate: '18', notes: '' });
  const [seed, setSeed] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');
  const [confirmDialog, confirm] = useConfirm();

  const snapshot = (d: DocValues) => JSON.stringify({ l: d.lines.map(({ key: _k, ...rest }) => rest), d: d.discount, r: d.taxRate, n: d.notes });
  const seedFrom = (inv: Invoice, lines: Line[]) => {
    const d: DocValues = { lines: fromLines(lines), discount: String(inv.discount_percent), taxRate: String(inv.tax_rate), notes: inv.notes };
    setDoc(d);
    setSeed(snapshot(d));
  };
  useTabTitle(data ? (data.invoice.number ? `Invoice ${data.invoice.number}` : `Draft ${INVOICE_KIND_LABEL[data.invoice.kind].toLowerCase()}`) : null);
  useSeed(data, `${id}:${data?.invoice.updated_at ?? ''}`, (d) => seedFrom(d.invoice, d.lines));
  const dirty = !!seed && snapshot(doc) !== seed;
  useEffect(() => {
    tab.setDirty(dirty);
  }, [dirty, tab.setDirty]);

  if ((loading && !data) || !catalog) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Invoice not found.'} /></div>;
  const { invoice: inv, client } = data;
  const draft = inv.status === 'draft';
  const open = inv.status === 'issued' || inv.status === 'part_paid';
  const due = open ? dueLabel(inv.due_date, data.today) : null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await put(`/api/invoices/${inv.id}`, docBody(doc));
      setErrors({});
      setSaveError('');
      setSeed(snapshot(doc));
      toast('Draft saved.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const issue = async () => {
    const ok = await confirm({
      title: 'Issue this invoice?',
      body: `It gets the next AA-INV number, is dated today and is due in ${data.dueDays} days. Issued invoices cannot be edited or deleted, only voided with a reason.`,
      confirmLabel: 'Issue invoice'
    });
    if (!ok) return;
    try {
      const res = await post<{ invoice: Invoice }>(`/api/invoices/${inv.id}/issue`, {});
      toast(`Invoice ${res.invoice.number ?? ''} issued.`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: 'Delete this draft?', body: 'Drafts have no number yet, so nothing is lost from the series. This is written to the audit log.', confirmLabel: 'Delete draft', danger: true });
    if (!ok) return;
    try {
      await del(`/api/invoices/${inv.id}`);
      toast('Draft deleted.');
      tab.setDirty(false);
      tab.close();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const doVoid = async () => {
    try {
      await post(`/api/invoices/${inv.id}/void`, { reason: voidReason });
      setVoidOpen(false);
      setVoidReason('');
      setVoidError('');
      toast(`Invoice ${inv.number ?? ''} voided.`);
    } catch (err) {
      setVoidError(fieldErrors(err).reason ?? errorMessage(err));
    }
  };

  const name = client.contact_name || client.business_name;

  return (
    <div className="page wide">
      <PageHeader
        eyebrow={`${INVOICE_KIND_LABEL[inv.kind]} · ${client.business_name}`}
        title={inv.number ?? `Draft ${INVOICE_KIND_LABEL[inv.kind].toLowerCase()}`}
        badge={<Badge tone={invoiceTone(inv.status)}>{INVOICE_STATUS_LABEL[inv.status]}</Badge>}
        subtitle={
          <>
            For <Link to={`/clients/${client.id}`}>{client.business_name}</Link>
            {data.quote ? (
              <>
                {' '}
                · from quote <Link to={`/quotes/${data.quote.id}`}>{data.quote.number}</Link>
              </>
            ) : null}
            {inv.issue_date ? ` · issued ${formatDate(inv.issue_date)}` : ''}
            {inv.due_date ? ` · due ${formatDate(inv.due_date)}` : ''}
          </>
        }
        actions={
          <>
            <Link to={`/invoices/${inv.id}/print`} className="btn">
              <Icon name="print" /> Print / PDF
            </Link>
            {!draft && inv.number ? (
              <WhatsAppButton
                phone={client.phone}
                label="Send on WhatsApp"
                message={invoiceMessage(catalog, { name, number: inv.number, total: inv.total, balance: data.balanceDue, dueDate: inv.due_date })}
              />
            ) : null}
            {draft ? (
              <button type="button" className="btn primary" disabled={dirty} onClick={() => void issue()} title={dirty ? 'Save your changes first' : undefined}>
                <Icon name="check" /> Issue invoice
              </button>
            ) : null}
          </>
        }
      />

      {inv.status === 'void' ? (
        <Notice tone="error" title="This invoice is void.">
          Reason: {inv.void_reason}. It stays in the records with its number.
        </Notice>
      ) : null}
      {due && due.tone === 'red' ? <Notice tone="warn">Payment is late: {due.text}.</Notice> : null}

      {!draft ? (
        <section className="card" aria-labelledby="h-pay">
          <div className="card-head">
            <h2 id="h-pay">Payments</h2>
            <span className="small">
              Paid {formatPaise(inv.amount_paid)} of {formatPaise(inv.total)} · <strong>Balance {formatPaise(data.balanceDue)}</strong>
            </span>
          </div>
          {data.payments.length ? (
            <TableWrap label="Payments">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Method</th>
                    <th scope="col">Reference</th>
                    <th scope="col" className="num">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{formatDate(p.paid_on)}</td>
                      <td>{PAYMENT_METHOD_LABEL[p.method]}</td>
                      <td className="mono">{p.reference ? `…${p.reference}` : ''}</td>
                      <td className="num">{formatPaise(p.amount_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <p className="small muted">No payments yet.</p>
          )}
          {open && data.balanceDue > 0 ? <PaymentForm inv={inv} balance={data.balanceDue} today={data.today || todayIso()} /> : null}
          {open && inv.amount_paid === 0 ? (
            <div className="form-actions">
              <button type="button" className="btn danger small" onClick={() => setVoidOpen(true)}>
                Void invoice
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      <form onSubmit={save} noValidate aria-label="Invoice lines">
      <DocForm
        values={doc}
        set={setDoc}
        errors={errors}
        catalog={catalog}
        taxMode={draft ? (inv.kind === 'standard' ? taxModeFor(catalog, client.state ?? '') : inv.tax_mode) : inv.tax_mode}
        showPicker={draft && inv.kind === 'standard'}
        readOnly={!draft}
        showMargin={inv.kind === 'standard'}
      />
      {draft ? (
        <>
          <ErrorNotice error={Object.keys(errors).length ? 'Please fix the highlighted fields.' : saveError} />
          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={busy || !dirty}>
              Save draft
            </button>
            {dirty ? (
              <button type="button" className="btn ghost" onClick={() => seedFrom(inv, data.lines)}>
                Undo changes
              </button>
            ) : null}
            <span className="spacer" />
            <button type="button" className="btn danger" onClick={() => void remove()}>
              <Icon name="trash" /> Delete draft
            </button>
          </div>
        </>
      ) : null}
      </form>

      <Dialog
        open={voidOpen}
        title={`Void ${inv.number ?? 'invoice'}?`}
        onClose={() => setVoidOpen(false)}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setVoidOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn danger solid" disabled={voidReason.trim().length < 3} onClick={() => void doVoid()}>
              Void invoice
            </button>
          </>
        }
      >
        <p>The invoice keeps its number and is marked void. Issue a new invoice if the client still owes money.</p>
        <TextArea label="Reason" value={voidReason} onChange={setVoidReason} error={voidError} maxLength={300} rows={2} required />
      </Dialog>
      {confirmDialog}
    </div>
  );
}
