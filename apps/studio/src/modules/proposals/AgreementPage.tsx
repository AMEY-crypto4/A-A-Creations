// Service agreement for a proposal: editable terms (late fee, revisions, warranty, notice periods,
// signatory), the full clause text, and acceptance by typed name + date + "I agree" (IT Act 2000 electronic
// record, not Aadhaar e-sign). Once accepted the text is frozen with its SHA-256 and acceptance time.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useSeed, useTabTitle } from '../../hooks.ts';
import { Badge, Checkbox, ErrorNotice, Link, Loading, Notice, PageHeader, SelectField, TextField, options, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorMessage, fieldErrors, post, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { formatDate, formatDateTime, todayIso } from '../../format.ts';
import { ACCEPT_METHODS, ACCEPT_METHOD_LABEL, AGREEMENT_STATUS_LABEL } from '../../../shared/proposals.ts';
import type { AcceptMethod, AgreementTerms } from '../../../shared/proposals.ts';
import type { PageProps } from '../types.ts';
import type { AgreementView } from './proposalTypes.ts';
import { agreementTone } from './ProposalsPage.tsx';
import { Clauses } from './Clauses.tsx';
import './proposals.css';

type TermsText = Record<'late_fee_percent' | 'revision_rounds' | 'warranty_days' | 'feedback_days' | 'cancellation_days' | 'delivery' | 'signatory_name' | 'signatory_role', string>;

export function AgreementPage({ params }: PageProps) {
  const id = params.id ?? '';
  const { data, error, loading } = useApi<AgreementView>(`/api/agreements/${encodeURIComponent(id)}`);
  const [terms, setTerms] = useState<TermsText | null>(null);
  const [portfolio, setPortfolio] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [actionError, setActionError] = useState('');
  useTabTitle(data ? data.agreement.number : null);
  useSeed(data, data ? data.agreement.updated_at : null, (d) => {
    const t = d.terms;
    setTerms({
      late_fee_percent: String(t.late_fee_percent), revision_rounds: String(t.revision_rounds), warranty_days: String(t.warranty_days), feedback_days: String(t.feedback_days),
      cancellation_days: String(t.cancellation_days), delivery: t.delivery, signatory_name: t.signatory_name, signatory_role: t.signatory_role
    });
    setPortfolio(t.portfolio);
  });
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  if (!terms) return <div className="page"><Loading /></div>;
  const a = data.agreement;
  const base = `/api/agreements/${a.id}`;
  const set = (k: keyof TermsText) => (v: string) => setTerms({ ...terms, [k]: v });

  const saveTerms = async (e: FormEvent) => {
    e.preventDefault();
    const body: AgreementTerms = {
      late_fee_percent: Number(terms.late_fee_percent) || 0, revision_rounds: Number(terms.revision_rounds), warranty_days: Number(terms.warranty_days), feedback_days: Number(terms.feedback_days),
      cancellation_days: Number(terms.cancellation_days), delivery: terms.delivery, signatory_name: terms.signatory_name, signatory_role: terms.signatory_role, portfolio
    };
    try {
      await put(base, body);
      toast('Terms saved.');
      setErrors({});
      setActionError('');
    } catch (err) {
      setErrors(fieldErrors(err));
      setActionError(errorMessage(err));
    }
  };
  const markSent = async () => {
    try {
      await post(`${base}/status`, { status: 'sent' });
      toast('Agreement marked sent.');
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  return (
    <div className="page wide" data-testid="agreement-page">
      <PageHeader
        eyebrow={`Agreement · ${data.client.business_name}`}
        title={a.number}
        badge={<Badge tone={agreementTone(a.status)}>{AGREEMENT_STATUS_LABEL[a.status]}</Badge>}
        subtitle={
          <>
            Service agreement for <Link to={`/tools/proposals/${data.proposal.id}`}>{data.proposal.number}</Link>, version {data.proposal.accepted_version ?? data.proposal.current_version}
          </>
        }
        actions={
          <>
            <Link to={`/tools/proposals/agreements/${a.id}/print`} className="btn">
              <Icon name="print" /> Print / PDF
            </Link>
            {!data.locked && a.status === 'draft' ? (
              <button type="button" className="btn" onClick={() => void markSent()} data-testid="agreement-sent">
                Mark sent
              </button>
            ) : null}
          </>
        }
      />
      <Notice tone="warn" title="Lawyer review needed">
        {data.doc.notice} Acceptance by typed name, date and "I agree" is an electronic record under the IT Act 2000; Aadhaar e-sign is not used.
      </Notice>
      <ErrorNotice error={actionError} />
      {data.locked && data.acceptance ? (
        <Notice tone="ok" title={`Accepted by ${data.acceptance.name} on ${formatDate(data.acceptance.on)}`}>
          {ACCEPT_METHOD_LABEL[data.acceptance.method]}. Recorded {formatDateTime(data.acceptance.at)}. The text below is frozen (SHA-256 <span className="mono pp-hash">{a.snapshot_sha256}</span>).
        </Notice>
      ) : null}
      <div className="grid-2">
        <section className="card" aria-labelledby="h-clauses">
          <h2 className="section-title" id="h-clauses">
            Agreement text
          </h2>
          <Clauses doc={data.doc} />
        </section>
        <div className="stack">
          {!data.locked ? (
            <form className="card" onSubmit={saveTerms} noValidate aria-labelledby="h-terms" data-testid="agreement-terms">
              <h2 className="section-title" id="h-terms">
                Terms
              </h2>
              <div className="form-grid">
                <TextField label="Revision rounds" type="number" min="0" value={terms.revision_rounds} onChange={set('revision_rounds')} error={errors.revision_rounds} />
                <TextField label="Bug-fix warranty (days)" type="number" min="0" value={terms.warranty_days} onChange={set('warranty_days')} error={errors.warranty_days} />
                <TextField label="Feedback within (days)" type="number" min="1" value={terms.feedback_days} onChange={set('feedback_days')} error={errors.feedback_days} />
                <TextField label="Notice to end (days)" type="number" min="0" value={terms.cancellation_days} onChange={set('cancellation_days')} error={errors.cancellation_days} />
                <TextField label="Late fee (% per month, 0 for none)" type="number" min="0" step="0.5" value={terms.late_fee_percent} onChange={set('late_fee_percent')} error={errors.late_fee_percent} hint="Optional. At most 3%." />
                <TextField label="Delivery time" value={terms.delivery} onChange={set('delivery')} maxLength={80} error={errors.delivery} />
                <TextField label="Client signatory" value={terms.signatory_name} onChange={set('signatory_name')} maxLength={100} error={errors.signatory_name} />
                <TextField label="Signatory role" value={terms.signatory_role} onChange={set('signatory_role')} maxLength={60} error={errors.signatory_role} />
              </div>
              <Checkbox label="A&A may show the finished site in its portfolio" checked={portfolio} onChange={setPortfolio} />
              <div className="form-actions">
                <button type="submit" className="btn primary">
                  Save terms
                </button>
              </div>
            </form>
          ) : null}
          {!data.locked ? <AcceptForm base={base} defaultName={terms.signatory_name} /> : null}
        </div>
      </div>
    </div>
  );
}

function AcceptForm({ base, defaultName }: { base: string; defaultName: string }) {
  const [name, setName] = useState(defaultName);
  const [on, setOn] = useState(todayIso());
  const [agree, setAgree] = useState(false);
  const [method, setMethod] = useState<AcceptMethod>('whatsapp');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await post(`${base}/accept`, { accepted_name: name, accepted_on: on, agree, method });
      toast('Agreement accepted. The text is now frozen.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="h-accept" data-testid="agreement-accept">
      <h2 className="section-title" id="h-accept">
        Record acceptance
      </h2>
      <p className="small muted">The client types their name and the date and ticks "I agree" (here, in person), or sends the same in a WhatsApp or email reply. Accepting also accepts the proposal version it refers to.</p>
      <div className="form-grid">
        <TextField label="Name typed by the client" value={name} onChange={setName} maxLength={100} error={errors.accepted_name} required />
        <TextField label="Date" type="date" value={on} onChange={setOn} max={todayIso()} error={errors.accepted_on} required />
        <SelectField label="How it was given" value={method} onChange={(v) => setMethod(v as AcceptMethod)} options={options(ACCEPT_METHODS, ACCEPT_METHOD_LABEL)} />
      </div>
      <Checkbox label="I agree to this agreement and the proposal it refers to" checked={agree} onChange={setAgree} />
      {errors.agree ? (
        <p className="error small" role="alert">
          {errors.agree}
        </p>
      ) : null}
      <ErrorNotice error={error} />
      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={!agree || !name.trim()} data-testid="agreement-accept-save">
          Record acceptance
        </button>
      </div>
    </form>
  );
}
