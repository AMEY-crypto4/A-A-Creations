// New proposal: pick the client and (optionally) one of their quotes; the text is pre-filled from the quote
// lines, the package and the price list, then saved as draft version 1 with the next AA-P number.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useSeed, useTab } from '../../hooks.ts';
import { ErrorNotice, Link, Loading, Notice, PageHeader, SelectField, toast } from '../../components/ui.tsx';
import { errorMessage, fieldErrors, post } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { formatPaise } from '../../format.ts';
import type { PageProps } from '../types.ts';
import type { ProposalDefaults } from './proposalTypes.ts';
import { ProposalEditor, fromEditor, toEditor } from './ProposalEditor.tsx';
import type { EditorValues } from './ProposalEditor.tsx';
import { PriceSummary } from './PriceSummary.tsx';
import './proposals.css';

export function ProposalNewPage({ query }: PageProps) {
  const tab = useTab();
  const [clientId, setClientId] = useState(query.get('client') ?? '');
  const [quoteId, setQuoteId] = useState(query.get('quote') ?? '');
  const clients = useApi<{ clients: Array<{ id: number; business_name: string; city: string }> }>('/api/clients', { live: false });
  const quotes = useApi<{ quotes: Array<{ id: number; number: string; title: string; status: string; total: number }> }>(clientId ? `/api/quotes?client_id=${clientId}` : null, { live: false });
  const defaults = useApi<ProposalDefaults>(clientId ? `/api/proposals/defaults?client_id=${clientId}${quoteId ? `&quote_id=${quoteId}` : ''}` : null, { live: false });
  const [values, setValues] = useState<EditorValues | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Keyed on the client and quote the defaults were made for (useApi keeps old data while the next loads).
  useSeed(defaults.data, defaults.data ? `${defaults.data.client.id}:${defaults.data.quote?.id ?? ''}` : null, (d) => setValues(toEditor(d.input)));
  useEffect(() => {
    tab.setDirty(!!values);
  }, [values, tab.setDirty]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!values) return;
    setBusy(true);
    try {
      const res = await post<{ proposal: { id: number; number: string } }>('/api/proposals', { client_id: Number(clientId), quote_id: quoteId ? Number(quoteId) : null, ...fromEditor(values) });
      tab.setDirty(false);
      toast(`Proposal ${res.proposal.number} saved as a draft.`);
      navigate(`/tools/proposals/${res.proposal.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (clients.loading && !clients.data) return <div className="page"><Loading /></div>;
  const list = clients.data?.clients ?? [];
  const d = defaults.data;
  return (
    <form className="page wide" onSubmit={submit} noValidate data-testid="proposal-new">
      <PageHeader
        eyebrow="Proposals"
        title="New proposal"
        subtitle="Saved as draft version 1 with the next AA-P number. The price is copied from the quote when you save."
        actions={
          <button type="submit" className="btn primary" disabled={busy || !values || !clientId} data-testid="proposal-create">
            Save draft
          </button>
        }
      />
      {!list.length ? (
        <Notice tone="warn" title="Add a client first">
          Proposals belong to a client. <Link to="/clients/new">Add a client</Link>.
        </Notice>
      ) : null}
      <section className="card">
        <div className="form-grid">
          <SelectField
            label="Client"
            value={clientId}
            onChange={(v) => {
              setClientId(v);
              setQuoteId('');
              setValues(null);
            }}
            placeholder="Choose a client…"
            options={list.map((c) => ({ value: String(c.id), label: c.city ? `${c.business_name} (${c.city})` : c.business_name }))}
            error={errors.client_id}
            required
          />
          <SelectField
            label="Quote (sets the price)"
            value={quoteId}
            onChange={(v) => {
              setQuoteId(v);
              setValues(null);
            }}
            placeholder={clientId ? 'No quote: type one fee' : 'Choose a client first'}
            options={(quotes.data?.quotes ?? []).map((q) => ({ value: String(q.id), label: `${q.number} · ${q.title || 'Untitled'} · ${formatPaise(q.total)} (${q.status})` }))}
            error={errors.quote_id}
          />
        </div>
      </section>
      <ErrorNotice error={defaults.error} />
      {clientId && !values ? <Loading label="Filling in from the quote" /> : null}
      {d?.price ? <PriceSummary price={d.price} /> : null}
      {values && d ? <ProposalEditor values={values} set={setValues} carePlans={d.carePlans} hasQuote={!!d.quote} errors={errors} /> : null}
      <ErrorNotice error={Object.keys(errors).length ? 'Please fix the highlighted fields.' : error} />
    </form>
  );
}
