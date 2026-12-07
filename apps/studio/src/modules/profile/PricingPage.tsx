// Price list and margins (read-only: prices live in packages/core pricing data, so the site, quotes and
// this page always agree). Each item shows cost at the internal hourly rate, profit, margin and the
// lowest price that keeps the margin floor. A what-if calculator checks a custom price.
import { useState } from 'react';
import { margin } from '@aa/core';
import { useApi } from '../../hooks.ts';
import { Badge, ErrorNotice, Loading, Notice, PageHeader, TableWrap, TextField } from '../../components/ui.tsx';
import { inr, pct } from '../../format.ts';

interface MarginInfo {
  cost: number;
  profit: number;
  marginPct: number;
  minViablePrice: number;
  maxSafeDiscountPct: number;
  breakevenHours: number;
  status: string;
}

interface Item {
  id: string;
  name: string;
  price: number;
  hours: number;
  unit: string;
  from: boolean;
  group: string;
  margin: MarginInfo;
}

interface PricingData {
  internal: { costRatePerHour: number; marginFloor: number };
  terms: { depositPercent: number; quoteValidDays: number; invoiceDueDays: number };
  packages: Item[];
  addons: Item[];
  bundles: Item[];
}

const STATUS: Record<string, { tone: 'green' | 'amber' | 'red'; label: string }> = {
  safe: { tone: 'green', label: 'Healthy' },
  ok: { tone: 'amber', label: 'OK' },
  'below-floor': { tone: 'red', label: 'Below floor' }
};

const GROUP_LABEL: Record<string, string> = { website: 'Website add-ons', onboarding: 'Onboarding', growth: 'Growth', monthly: 'Monthly' };

function PriceTable({ label, items }: { label: string; items: Item[] }) {
  return (
    <TableWrap label={label}>
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" className="num">
              Price
            </th>
            <th scope="col" className="num">
              Est. hours
            </th>
            <th scope="col" className="num">
              Cost
            </th>
            <th scope="col" className="num">
              Profit
            </th>
            <th scope="col" className="num">
              Margin
            </th>
            <th scope="col" className="num">
              Lowest safe price
            </th>
            <th scope="col" className="num">
              Max discount
            </th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => {
            const st = STATUS[i.margin.status] ?? { tone: 'amber' as const, label: i.margin.status };
            return (
              <tr key={i.id}>
                <td>
                  {i.name}
                  {i.unit && i.unit !== 'one-time' ? <span className="small muted"> · {i.unit}</span> : null}
                </td>
                <td className="num">
                  {i.from ? <span className="small muted">from </span> : null}
                  {inr(i.price)}
                </td>
                <td className="num">{i.hours}</td>
                <td className="num">{inr(i.margin.cost)}</td>
                <td className="num">{inr(i.margin.profit)}</td>
                <td className="num">{pct(i.margin.marginPct)}</td>
                <td className="num">{inr(Math.ceil(i.margin.minViablePrice))}</td>
                <td className="num">{pct(i.margin.maxSafeDiscountPct)}</td>
                <td>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableWrap>
  );
}

export function PricingPage() {
  const { data, error, loading } = useApi<PricingData>('/api/profile/pricing', { live: false });
  const [price, setPrice] = useState('');
  const [hours, setHours] = useState('');

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Could not load the price list.'} /></div>;

  const p = Number(price.replace(/[₹,\s]/g, ''));
  const h = Number(hours);
  const valid = price.trim() !== '' && hours.trim() !== '' && Number.isFinite(p) && p > 0 && Number.isFinite(h) && h >= 0;
  const what = valid ? margin(p, h) : null;
  const groups = [...new Set(data.addons.map((a) => a.group))];

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Business"
        title="Price list and margins"
        subtitle={`Internal cost ${inr(data.internal.costRatePerHour)} per hour · margin floor ${pct(data.internal.marginFloor)} · ${data.terms.depositPercent}% deposit · quotes valid ${data.terms.quoteValidDays} days · invoices due in ${data.terms.invoiceDueDays} days`}
      />
      <Notice tone="info" title="Where prices come from">
        Prices are kept in the shared pricing data (packages/core), so the website, quotes and this page always match. Change them there and rebuild.
      </Notice>

      <section className="card" aria-labelledby="h-whatif">
        <h2 className="section-title" id="h-whatif">
          What if?
        </h2>
        <p className="small muted">Check a custom price before you quote it.</p>
        <div className="form-grid three">
          <TextField label="Price (₹)" inputMode="decimal" value={price} onChange={setPrice} placeholder="e.g. 15000" />
          <TextField label="Estimated hours" inputMode="decimal" value={hours} onChange={setHours} placeholder="e.g. 12" />
          <div className="field">
            <span className="field-label">Result</span>
            <output className="whatif-result" aria-live="polite" data-testid="whatif-result">
              {what ? (
                <>
                  <Badge tone={(STATUS[what.status] ?? STATUS.ok!).tone}>{(STATUS[what.status] ?? STATUS.ok!).label}</Badge> margin {pct(what.marginPct)}, profit{' '}
                  {inr(what.profit)}. Lowest safe price {inr(Math.ceil(what.minViablePrice))}.
                </>
              ) : (
                <span className="muted">Enter a price and hours.</span>
              )}
            </output>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="h-packages">
        <h2 className="section-title" id="h-packages">
          Website packages
        </h2>
        <PriceTable label="Website packages" items={data.packages} />
      </section>
      <section className="card" aria-labelledby="h-bundles">
        <h2 className="section-title" id="h-bundles">
          Industry bundles
        </h2>
        <PriceTable label="Industry bundles" items={data.bundles} />
      </section>
      {groups.map((g) => (
        <section key={g} className="card" aria-labelledby={`h-addons-${g}`}>
          <h2 className="section-title" id={`h-addons-${g}`}>
            {GROUP_LABEL[g] ?? g}
          </h2>
          <PriceTable label={GROUP_LABEL[g] ?? g} items={data.addons.filter((a) => a.group === g)} />
        </section>
      ))}
    </div>
  );
}
