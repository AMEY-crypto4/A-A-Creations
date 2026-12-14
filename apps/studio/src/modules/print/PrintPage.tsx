// Printable A4 quote / invoice. Use the browser's Print (Save as PDF). Brand, legal details (Udyam, GSTIN
// only when real), bill-to, lines, totals, amount in words, UPI QR and bank details, terms, "Thank you".
import { useApi, useTabTitle } from '../../hooks.ts';
import { ErrorNotice, Link, Loading } from '../../components/ui.tsx';
import { BrandMark, Icon } from '../../components/Icon.tsx';
import { formatDate, formatPaise } from '../../format.ts';
import type { PrintData } from '../../types.ts';
import type { PageProps } from '../types.ts';

function PrintView({ kind, id }: { kind: 'quotes' | 'invoices'; id: string }) {
  const { data, error, loading } = useApi<PrintData>(`/api/${kind}/${encodeURIComponent(id)}/print`);
  useTabTitle(data ? `${data.doc.number ?? 'Draft'} (print)` : null);
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  const { doc, seller, billTo, lines, payment } = data;
  const t = doc.totals;
  const sellerName = seller.legalName || seller.tradeName || seller.brandName;
  const place = [seller.city, seller.region].filter(Boolean).join(', ');
  const isInvoice = doc.type === 'invoice';
  const draft = !doc.number;

  return (
    <div className="print-page">
      <div className="print-toolbar no-print">
        <Link to={`/${kind}/${id}`} className="btn">
          <Icon name="left" /> Back to {isInvoice ? 'invoice' : 'quote'}
        </Link>
        <button type="button" className="btn primary" onClick={() => window.print()}>
          <Icon name="print" /> Print / Save as PDF
        </button>
        <span className="small muted">Tip: in the print dialog choose "Save as PDF", A4, margins "Default".</span>
      </div>

      <article className="sheet" aria-label={`${doc.title} ${doc.number ?? 'draft'}`}>
        {draft ? <div className="watermark" aria-hidden="true">DRAFT</div> : null}
        {doc.status === 'void' ? <div className="watermark void" aria-hidden="true">VOID</div> : null}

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
              {seller.tradeName && seller.tradeName !== sellerName && seller.tradeName !== seller.brandName ? <div>Trading as {seller.tradeName}</div> : null}
              {seller.address ? <div className="pre">{seller.address}</div> : place ? <div>{place}</div> : null}
              {[seller.phone, seller.email].filter(Boolean).length ? <div>{[seller.phone, seller.email].filter(Boolean).join(' · ')}</div> : null}
              {seller.website ? <div>{seller.website.replace(/^https:\/\//, '')}</div> : null}
              {seller.udyamNumber ? <div>Udyam: {seller.udyamNumber}</div> : null}
              {seller.gstin ? <div>GSTIN: {seller.gstin}</div> : null}
            </div>
          </div>
          <div className="doc-meta">
            <div className="doc-title">{doc.title}</div>
            <dl>
              <dt>{isInvoice ? 'Invoice no.' : 'Quote no.'}</dt>
              <dd className="mono">{doc.number ?? 'Draft (no number yet)'}</dd>
              {doc.issueDate ? (
                <>
                  <dt>Date</dt>
                  <dd>{formatDate(doc.issueDate)}</dd>
                </>
              ) : null}
              {doc.validUntil ? (
                <>
                  <dt>Valid until</dt>
                  <dd>{formatDate(doc.validUntil)}</dd>
                </>
              ) : null}
              {doc.dueDate ? (
                <>
                  <dt>Due date</dt>
                  <dd>{formatDate(doc.dueDate)}</dd>
                </>
              ) : null}
              {doc.quoteNumber ? (
                <>
                  <dt>Quote ref.</dt>
                  <dd className="mono">{doc.quoteNumber}</dd>
                </>
              ) : null}
              {doc.taxMode !== 'none' && billTo.state ? (
                <>
                  <dt>Place of supply</dt>
                  <dd>{billTo.state}</dd>
                </>
              ) : null}
            </dl>
          </div>
        </header>

        <section className="bill-to">
          <div className="label">{isInvoice ? 'Bill to' : 'Prepared for'}</div>
          <div className="strong">{billTo.business_name}</div>
          {billTo.contact_name ? <div>{billTo.contact_name}</div> : null}
          {[billTo.city, billTo.state].filter(Boolean).length ? <div>{[billTo.city, billTo.state].filter(Boolean).join(', ')}</div> : null}
          {[billTo.phone, billTo.email].filter(Boolean).length ? <div>{[billTo.phone, billTo.email].filter(Boolean).join(' · ')}</div> : null}
          {billTo.gstin ? <div>GSTIN: {billTo.gstin}</div> : null}
          {doc.subject && doc.type === 'quote' ? (
            <div className="subject">
              <span className="label">Subject</span> {doc.subject}
            </div>
          ) : null}
        </section>

        {/* A labelled, focusable scroll region: on a phone the six columns are wider than the sheet. */}
        <div className="sheet-lines-wrap" role="region" aria-label="Line items" tabIndex={0}>
        <table className="sheet-lines">
          <thead>
            <tr>
              <th scope="col" className="c-n">
                #
              </th>
              <th scope="col">Description</th>
              <th scope="col">SAC</th>
              <th scope="col" className="num">
                Qty
              </th>
              <th scope="col" className="num">
                Rate
              </th>
              <th scope="col" className="num">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td className="c-n">{i + 1}</td>
                <td>{l.description}</td>
                <td className="mono">{l.sac}</td>
                <td className="num">{l.qty}</td>
                <td className="num">{formatPaise(l.unit_paise)}</td>
                <td className="num">{formatPaise(Math.round(l.qty * l.unit_paise))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>

        <div className="sheet-sum">
          <div className="words">
            <div className="label">Amount in words</div>
            <div data-testid="amount-in-words">{data.amountInWords}</div>
            {doc.taxMode === 'none' ? <div className="sheet-small muted">No GST charged: not registered for GST.</div> : null}
          </div>
          <div className="sheet-totals">
            <div className="row">
              <span>Subtotal</span>
              <span>{formatPaise(t.subtotal)}</span>
            </div>
            {t.discount ? (
              <div className="row">
                <span>Discount ({doc.discountPercent}%)</span>
                <span>- {formatPaise(t.discount)}</span>
              </div>
            ) : null}
            {t.discount ? (
              <div className="row">
                <span>Taxable value</span>
                <span>{formatPaise(t.taxable)}</span>
              </div>
            ) : null}
            {doc.taxMode === 'cgst_sgst' ? (
              <>
                <div className="row">
                  <span>CGST {doc.taxRate / 2}%</span>
                  <span>{formatPaise(t.cgst)}</span>
                </div>
                <div className="row">
                  <span>SGST {doc.taxRate / 2}%</span>
                  <span>{formatPaise(t.sgst)}</span>
                </div>
              </>
            ) : null}
            {doc.taxMode === 'igst' ? (
              <div className="row">
                <span>IGST {doc.taxRate}%</span>
                <span>{formatPaise(t.igst)}</span>
              </div>
            ) : null}
            <div className="row grand">
              <span>Total</span>
              <span>{formatPaise(t.total)}</span>
            </div>
            {isInvoice && doc.amountPaid > 0 ? (
              <>
                <div className="row">
                  <span>Paid</span>
                  <span>{formatPaise(doc.amountPaid)}</span>
                </div>
                <div className="row strong">
                  <span>Balance due</span>
                  <span>{formatPaise(doc.balanceDue)}</span>
                </div>
              </>
            ) : null}
          </div>
        </div>

        {doc.voidReason ? <p className="void-note">Void: {doc.voidReason}</p> : null}

        {payment && (payment.upiId || payment.bankAccountNumber) ? (
          <section className="pay-box">
            {payment.upiQr ? <img src={payment.upiQr} alt={`UPI QR code to pay ${formatPaise(doc.balanceDue)}`} width={116} height={116} /> : null}
            <div>
              <div className="label">How to pay</div>
              {payment.upiId ? (
                <div>
                  UPI: <span className="mono">{payment.upiId}</span> {payment.upiQr ? '(scan the QR with any UPI app)' : ''}
                </div>
              ) : null}
              {payment.bankAccountNumber ? (
                <div className="bank">
                  <div>Bank transfer (NEFT/IMPS):</div>
                  {payment.bankAccountName ? <div>Account name: {payment.bankAccountName}</div> : null}
                  {payment.bankName ? <div>Bank: {payment.bankName}</div> : null}
                  <div>
                    Account no.: <span className="mono">{payment.bankAccountNumber}</span> · IFSC: <span className="mono">{payment.bankIfsc}</span>
                  </div>
                </div>
              ) : null}
              <div className="sheet-small">Please use {doc.number ?? 'the invoice number'} as the payment reference.</div>
            </div>
          </section>
        ) : null}

        {doc.notes ? (
          <section className="sheet-notes">
            <div className="label">Notes</div>
            <p className="pre">{doc.notes}</p>
          </section>
        ) : null}

        <section className="sheet-terms">
          <div className="label">Terms</div>
          <ol>
            {data.terms.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ol>
        </section>

        <footer className="sheet-foot">
          <div className="thanks">Thank you for your business!</div>
          <div className="sheet-small muted">
            {sellerName}
            {place ? ` · ${place}` : ''}
          </div>
        </footer>
      </article>
    </div>
  );
}

export function QuotePrintPage({ params }: PageProps) {
  return <PrintView kind="quotes" id={params.id ?? ''} />;
}

export function InvoicePrintPage({ params }: PageProps) {
  return <PrintView kind="invoices" id={params.id ?? ''} />;
}
