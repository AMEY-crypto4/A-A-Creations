// The price block of a proposal version (integer paise): lines, discount, GST, total, then the deposit due
// before work starts and the balance due before go-live.
import { TableWrap } from '../../components/ui.tsx';
import { formatPaise } from '../../format.ts';
import type { ProposalPrice } from '../../../shared/proposals.ts';

export function PriceSummary({ price, note }: { price: ProposalPrice; note?: string }) {
  return (
    <section className="card" aria-labelledby="h-pp-price" data-testid="proposal-price">
      <div className="card-head">
        <h2 className="section-title" id="h-pp-price">
          Price {price.source === 'quote' && price.quote_number ? `(from quote ${price.quote_number})` : '(one fee)'}
        </h2>
      </div>
      {note ? <p className="small muted">{note}</p> : null}
      {price.lines.length ? (
        <TableWrap label="Price lines">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Item</th>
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
              {price.lines.map((l, i) => (
                <tr key={i}>
                  <td>{l.description}</td>
                  <td className="num">{l.qty}</td>
                  <td className="num">{formatPaise(l.unit_paise)}</td>
                  <td className="num">{formatPaise(l.amount_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
      <div className="totals pp-totals">
        {price.discount ? (
          <>
            <div className="row">
              <span>Subtotal</span>
              <span>{formatPaise(price.subtotal)}</span>
            </div>
            <div className="row">
              <span>Discount ({price.discount_percent}%)</span>
              <span>- {formatPaise(price.discount)}</span>
            </div>
          </>
        ) : null}
        {price.tax_mode === 'cgst_sgst' ? (
          <>
            <div className="row">
              <span>CGST {price.tax_rate / 2}%</span>
              <span>{formatPaise(price.cgst)}</span>
            </div>
            <div className="row">
              <span>SGST {price.tax_rate / 2}%</span>
              <span>{formatPaise(price.sgst)}</span>
            </div>
          </>
        ) : null}
        {price.tax_mode === 'igst' ? (
          <div className="row">
            <span>IGST {price.tax_rate}%</span>
            <span>{formatPaise(price.igst)}</span>
          </div>
        ) : null}
        <div className="row grand">
          <span>Total</span>
          <span data-testid="proposal-total">{formatPaise(price.total)}</span>
        </div>
        <div className="row">
          <span>Deposit ({price.deposit_percent}%) before work starts</span>
          <span data-testid="proposal-deposit">{formatPaise(price.deposit_paise)}</span>
        </div>
        <div className="row">
          <span>Balance before go-live</span>
          <span>{formatPaise(price.balance_paise)}</span>
        </div>
      </div>
      <p className="small muted">{price.amount_in_words}</p>
    </section>
  );
}
