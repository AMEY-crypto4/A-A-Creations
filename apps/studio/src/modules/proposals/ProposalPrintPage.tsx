// Printable proposal (A4, print.css sheet): cover, the client's problem in their words, scope, timeline,
// price with deposit and balance, not included, care plans, why A&A, next steps and the WhatsApp accept QR.
import { useApi, useTabTitle } from '../../hooks.ts';
import { ErrorNotice, Link, Loading } from '../../components/ui.tsx';
import { BrandMark, Icon } from '../../components/Icon.tsx';
import { formatDate, formatPaise } from '../../format.ts';
import type { PageProps } from '../types.ts';
import type { ProposalPrint } from './proposalTypes.ts';
import './proposals.css';

export function ProposalPrintPage({ params, query }: PageProps) {
  const id = params.id ?? '';
  const version = query.get('version');
  const { data, error, loading } = useApi<ProposalPrint>(`/api/proposals/${encodeURIComponent(id)}/print${version ? `?version=${encodeURIComponent(version)}` : ''}`);
  useTabTitle(data ? `${data.proposal.number} (print)` : null);
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  const { content: c, seller, client } = data;
  const price = c.price;
  const sellerName = seller.legalName || seller.tradeName || seller.brandName;
  const draft = data.proposal.status === 'draft';
  return (
    <div className="print-page">
      <div className="print-toolbar no-print">
        <Link to={`/tools/proposals/${data.proposal.id}`} className="btn">
          <Icon name="left" /> Back to proposal
        </Link>
        <button type="button" className="btn primary" onClick={() => window.print()}>
          <Icon name="print" /> Print / Save as PDF
        </button>
        <span className="small muted">Tip: choose "Save as PDF", A4, margins "Default".</span>
      </div>
      <article className="sheet pp-sheet" aria-label={`Proposal ${data.proposal.number}`} data-testid="proposal-sheet">
        {draft ? (
          <div className="watermark" aria-hidden="true">
            DRAFT
          </div>
        ) : null}
        <header className="sheet-head">
          <div className="seller">
            <div className="sheet-brand">
              <BrandMark size={30} />
              <div>
                <div className="sheet-brand-name">{seller.brandName}</div>
                {seller.tagline ? <div className="sheet-tagline">{seller.tagline}</div> : null}
              </div>
            </div>
            <div className="sheet-small">
              {sellerName !== seller.brandName ? <div className="strong">{sellerName}</div> : null}
              {[seller.phone, seller.email].filter(Boolean).length ? <div>{[seller.phone, seller.email].filter(Boolean).join(' · ')}</div> : null}
              {seller.udyamNumber ? <div>Udyam: {seller.udyamNumber}</div> : null}
            </div>
          </div>
          <div className="doc-meta">
            <div className="doc-title">Proposal</div>
            <dl>
              <dt>No.</dt>
              <dd className="mono">
                {data.proposal.number} v{data.version}
              </dd>
              <dt>Date</dt>
              <dd>{formatDate(c.issue_date)}</dd>
              <dt>Valid until</dt>
              <dd>{formatDate(c.valid_until)}</dd>
            </dl>
          </div>
        </header>

        <section className="bill-to">
          <div className="label">Prepared for</div>
          <div className="strong">{client.business_name}</div>
          {client.contact_name ? <div>{client.contact_name}</div> : null}
          {[client.city, client.state].filter(Boolean).length ? <div>{[client.city, client.state].filter(Boolean).join(', ')}</div> : null}
        </section>

        <h1 className="pp-cover-title">{c.title}</h1>
        {c.problem ? (
          <section className="pp-block">
            <div className="label">What you told us</div>
            <blockquote className="pp-quote">{c.problem}</blockquote>
          </section>
        ) : null}
        {c.scope.length ? (
          <section className="pp-block">
            <div className="label">What we will do</div>
            <ul>
              {c.scope.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </section>
        ) : null}
        {c.timeline.length ? (
          <section className="pp-block">
            <div className="label">Timeline{c.delivery ? ` (about ${c.delivery})` : ''}</div>
            <table className="sheet-lines">
              <tbody>
                {c.timeline.map((m, i) => (
                  <tr key={i}>
                    <td className="c-n">{i + 1}</td>
                    <td>{m.title}</td>
                    <td className="pp-when">{m.when}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        <section className="pp-block">
          <div className="label">Price</div>
          <table className="sheet-lines">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col" className="num">
                  Qty
                </th>
                <th scope="col" className="num">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {price.lines.map((l, i) => (
                <tr key={i}>
                  <td>{l.description}</td>
                  <td className="num">{l.qty}</td>
                  <td className="num">{formatPaise(l.amount_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="sheet-sum">
            <div className="words">
              <div className="label">Amount in words</div>
              <div>{price.amount_in_words}</div>
              {price.tax_mode === 'none' ? <div className="sheet-small muted">No GST charged: not registered for GST.</div> : null}
            </div>
            <div className="sheet-totals">
              {price.discount ? (
                <div className="row">
                  <span>Discount ({price.discount_percent}%)</span>
                  <span>- {formatPaise(price.discount)}</span>
                </div>
              ) : null}
              {price.tax ? (
                <div className="row">
                  <span>GST</span>
                  <span>{formatPaise(price.tax)}</span>
                </div>
              ) : null}
              <div className="row grand">
                <span>Total</span>
                <span>{formatPaise(price.total)}</span>
              </div>
              <div className="row">
                <span>Deposit ({price.deposit_percent}%) to start</span>
                <span>{formatPaise(price.deposit_paise)}</span>
              </div>
              <div className="row">
                <span>Balance before go-live</span>
                <span>{formatPaise(price.balance_paise)}</span>
              </div>
            </div>
          </div>
        </section>

        <div className="pp-two">
          {c.not_included.length ? (
            <section className="pp-block">
              <div className="label">Not included</div>
              <ul>
                {c.not_included.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {c.care_plans.length ? (
            <section className="pp-block">
              <div className="label">After launch (optional, monthly)</div>
              <ul>
                {c.care_plans.map((p) => (
                  <li key={p.id}>
                    <strong>{p.name}</strong>, ₹{p.price.toLocaleString('en-IN')} per month: {p.description}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        {c.why.length ? (
          <section className="pp-block">
            <div className="label">Why A&A</div>
            <ul>
              {c.why.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="pp-accept">
          {data.acceptQr ? <img src={data.acceptQr} alt="QR code: accept this proposal on WhatsApp" width={110} height={110} /> : null}
          <div>
            <div className="label">Next steps</div>
            <ol>
              {c.next_steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            {data.acceptLink ? <div className="sheet-small">Scan to accept on WhatsApp. The message reads: "{data.acceptLink.text}"</div> : null}
          </div>
        </section>
        <footer className="sheet-foot">
          <div className="sheet-small muted">
            Valid until {formatDate(c.valid_until)}. The service agreement sets out the full terms. {sellerName}
          </div>
        </footer>
      </article>
    </div>
  );
}
