// Printable service agreement (A4, print.css sheet) with signature blocks for both parties and, once
// accepted, the electronic acceptance record (typed name, date, "I agree", time recorded).
import { useApi, useTabTitle } from '../../hooks.ts';
import { ErrorNotice, Link, Loading } from '../../components/ui.tsx';
import { BrandMark, Icon } from '../../components/Icon.tsx';
import { formatDate, formatDateTime } from '../../format.ts';
import { ACCEPT_METHOD_LABEL } from '../../../shared/proposals.ts';
import type { PageProps } from '../types.ts';
import type { AgreementView } from './proposalTypes.ts';
import { Clauses } from './Clauses.tsx';
import './proposals.css';

export function AgreementPrintPage({ params }: PageProps) {
  const id = params.id ?? '';
  const { data, error, loading } = useApi<AgreementView>(`/api/agreements/${encodeURIComponent(id)}/print`);
  useTabTitle(data ? `${data.agreement.number} (print)` : null);
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  const { doc, acceptance } = data;
  return (
    <div className="print-page">
      <div className="print-toolbar no-print">
        <Link to={`/tools/proposals/agreements/${data.agreement.id}`} className="btn">
          <Icon name="left" /> Back to agreement
        </Link>
        <button type="button" className="btn primary" onClick={() => window.print()}>
          <Icon name="print" /> Print / Save as PDF
        </button>
        <span className="small muted">{doc.notice}</span>
      </div>
      <article className="sheet pp-sheet" aria-label={`Agreement ${doc.number}`} data-testid="agreement-sheet">
        {!acceptance && data.agreement.status === 'draft' ? (
          <div className="watermark" aria-hidden="true">
            DRAFT
          </div>
        ) : null}
        <header className="sheet-head">
          <div className="sheet-brand">
            <BrandMark size={30} />
            <div>
              <div className="sheet-brand-name">{doc.title}</div>
              <div className="sheet-tagline">Between {doc.provider.name} and {doc.client.name}</div>
            </div>
          </div>
          <div className="doc-meta">
            <dl>
              <dt>No.</dt>
              <dd className="mono">{doc.number}</dd>
              <dt>Date</dt>
              <dd>{formatDate(doc.dated)}</dd>
            </dl>
          </div>
        </header>
        <p className="pp-notice">{doc.notice}</p>
        <Clauses doc={doc} />
        <section className="pp-signatures" aria-label="Signatures">
          <div className="pp-sign">
            <div className="label">For the service provider</div>
            <div className="pp-sign-line" />
            <div className="sheet-small">Name: {doc.provider.name}</div>
            <div className="sheet-small">Date: ____________________</div>
          </div>
          <div className="pp-sign">
            <div className="label">For the client</div>
            {acceptance ? (
              <div className="pp-accepted" data-testid="agreement-acceptance">
                <div>
                  <strong>Accepted electronically</strong>
                </div>
                <div>Typed name: {acceptance.name}</div>
                <div>Date: {formatDate(acceptance.on)}</div>
                <div>"I agree": ticked</div>
                <div className="sheet-small">
                  {ACCEPT_METHOD_LABEL[acceptance.method]}; recorded {formatDateTime(acceptance.at)}
                </div>
              </div>
            ) : (
              <>
                <div className="pp-sign-line" />
                <div className="sheet-small">Name: ____________________</div>
                <div className="sheet-small">Date: ____________________</div>
                <div className="sheet-small">
                  <span className="pp-box" aria-hidden="true" /> I agree to this agreement and the proposal it refers to
                </div>
              </>
            )}
          </div>
        </section>
        {data.agreement.snapshot_sha256 ? <p className="sheet-small muted pp-hash">Accepted text SHA-256: {data.agreement.snapshot_sha256}</p> : null}
      </article>
    </div>
  );
}
