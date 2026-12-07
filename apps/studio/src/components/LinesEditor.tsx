// Quote / invoice lines: editable table, "add from price list" picker (packages, add-ons, bundles via
// @aa/core estimate()), live totals (computeTotals, integer paise) and the internal margin panel (margin()).
import { useId, useMemo, useState } from 'react';
import { computeTotals, estimate, isAvailable, isIncluded, margin } from '@aa/core';
import type { Pricing } from '@aa/core';
import type { FieldErrors } from '../api.ts';
import type { Catalog } from '../hooks.ts';
import { formatPaise, inr, paiseToInput, parseRupees, pct } from '../format.ts';
import type { Line, TaxMode, Totals } from '../types.ts';
import { Badge } from './ui.tsx';
import { Icon } from './Icon.tsx';

export interface EditLine {
  key: string;
  description: string;
  sac: string;
  qty: string;
  unit: string;
  source_id: string;
  est_hours: number;
}

let lineSeq = 0;
const lineKey = () => `l${++lineSeq}`;

export function blankLine(sac: string): EditLine {
  return { key: lineKey(), description: '', sac, qty: '1', unit: '', source_id: '', est_hours: 0 };
}

export function fromLines(lines: Line[]): EditLine[] {
  return lines.map((l) => ({ key: lineKey(), description: l.description, sac: l.sac, qty: String(l.qty), unit: paiseToInput(l.unit_paise), source_id: l.source_id, est_hours: l.est_hours }));
}

function qtyOf(l: EditLine): number {
  const n = Number(l.qty);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Lines as the API expects them. Invalid numbers become 0 / NaN-free so the server reports them per field. */
export function toLines(edit: EditLine[]): Line[] {
  return edit.map((l) => ({
    description: l.description,
    sac: l.sac,
    qty: Number(l.qty),
    unit_paise: parseRupees(l.unit) ?? -1,
    source_id: l.source_id,
    est_hours: l.est_hours
  }));
}

export function previewTotals(edit: EditLine[], discountPercent: number, taxMode: TaxMode, taxRate: number): Totals {
  return computeTotals({
    lines: edit.map((l) => ({ description: l.description, qty: qtyOf(l), unitPaise: parseRupees(l.unit) ?? 0 })),
    discountPercent: Number.isFinite(discountPercent) ? discountPercent : 0,
    taxMode,
    taxRatePercent: Number.isFinite(taxRate) ? taxRate : 0
  });
}

export function hoursOf(edit: EditLine[]): number {
  return edit.reduce((s, l) => s + qtyOf(l) * (l.est_hours || 0), 0);
}

export function LinesEditor({ lines, onChange, errors, readOnly, sac }: { lines: EditLine[]; onChange: (lines: EditLine[]) => void; errors: FieldErrors; readOnly?: boolean; sac: string }) {
  const update = (key: string, patch: Partial<EditLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: string) => onChange(lines.filter((l) => l.key !== key));
  const moveUp = (i: number) => {
    if (i <= 0) return;
    const next = [...lines];
    const [item] = next.splice(i, 1);
    if (item) next.splice(i - 1, 0, item);
    onChange(next);
  };
  const err = (i: number, f: string) => errors[`lines.${i}.${f}`] ?? errors[`lines[${i}].${f}`];

  if (readOnly) {
    return (
      <div className="table-wrap" role="region" aria-label="Lines" tabIndex={0}>
        <table className="data">
          <thead>
            <tr>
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
            {lines.map((l) => {
              const unit = parseRupees(l.unit) ?? 0;
              return (
                <tr key={l.key}>
                  <td>{l.description}</td>
                  <td className="mono">{l.sac}</td>
                  <td className="num">{l.qty}</td>
                  <td className="num">{formatPaise(unit)}</td>
                  <td className="num">{formatPaise(Math.round(qtyOf(l) * unit))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="table-wrap" role="region" aria-label="Lines" tabIndex={0}>
        <table className="data lines">
          <thead>
            <tr>
              <th scope="col">Description</th>
              <th scope="col" className="col-sac">
                SAC
              </th>
              <th scope="col" className="col-qty">
                Qty
              </th>
              <th scope="col" className="col-rate">
                Rate (₹)
              </th>
              <th scope="col" className="num col-amount">
                Amount
              </th>
              <th scope="col" className="col-actions">
                <span className="sr-only">Line actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const unit = parseRupees(l.unit);
              const n = i + 1;
              const errs = [err(i, 'description'), err(i, 'sac'), err(i, 'qty'), err(i, 'unit_paise')].filter(Boolean);
              return (
                <tr key={l.key}>
                  <td>
                    <input
                      aria-label={`Line ${n} description`}
                      value={l.description}
                      maxLength={300}
                      onChange={(e) => update(l.key, { description: e.target.value })}
                      aria-invalid={err(i, 'description') ? true : undefined}
                    />
                    {errs.length ? (
                      <div className="error small" role="alert">
                        {errs.join(' ')}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <input
                      aria-label={`Line ${n} SAC code`}
                      value={l.sac}
                      maxLength={8}
                      inputMode="numeric"
                      className="mono"
                      onChange={(e) => update(l.key, { sac: e.target.value.replace(/\D/g, '') })}
                      aria-invalid={err(i, 'sac') ? true : undefined}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Line ${n} quantity`}
                      value={l.qty}
                      inputMode="decimal"
                      onChange={(e) => update(l.key, { qty: e.target.value })}
                      aria-invalid={err(i, 'qty') || !(qtyOf(l) > 0) ? true : undefined}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Line ${n} rate in rupees`}
                      value={l.unit}
                      inputMode="decimal"
                      onChange={(e) => update(l.key, { unit: e.target.value })}
                      aria-invalid={err(i, 'unit_paise') || (l.unit !== '' && unit === null) ? true : undefined}
                    />
                  </td>
                  <td className="num">{formatPaise(Math.round(qtyOf(l) * (unit ?? 0)))}</td>
                  <td className="nowrap">
                    <button type="button" className="btn small icon ghost" onClick={() => moveUp(i)} disabled={i === 0} aria-label={`Move line ${n} up`} title="Move up">
                      <Icon name="up" />
                    </button>
                    <button type="button" className="btn small icon ghost" onClick={() => remove(l.key)} aria-label={`Remove line ${n}`}>
                      <Icon name="trash" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {errors.lines ? (
        <div className="error small" role="alert">
          {errors.lines}
        </div>
      ) : null}
      <div>
        <button type="button" className="btn small" onClick={() => onChange([...lines, blankLine(sac)])}>
          <Icon name="plus" /> Add a blank line
        </button>
      </div>
    </div>
  );
}

const UNIT_SUFFIX: Record<string, string> = { 'per month': ' (per month)', 'per page': ' (per page)', 'per round': ' (per round)', 'per language': ' (per language)' };

/** Picks a package, add-ons and quantities, then adds them as lines (prices from content/pricing.json). */
export function PricePicker({ pricing, sac, onAdd }: { pricing: Pricing; sac: string; onAdd: (lines: EditLine[]) => void }) {
  const [pkg, setPkg] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [bundle, setBundle] = useState('');
  const pkgId = pkg || null;
  const baseId = useId();

  const est = useMemo(() => estimate(pkgId, qty), [pkgId, qty]);
  const hoursFor = (id: string): number => pricing.packages.find((p) => p.id === id)?.estHours ?? pricing.addons.find((a) => a.id === id)?.estHours ?? 0;

  const add = () => {
    const out: EditLine[] = [];
    if (bundle) {
      const b = pricing.bundles.find((x) => x.id === bundle);
      if (b) {
        const base = pricing.packages.find((p) => p.id === b.basePackage);
        const names = b.addons.map((id) => pricing.addons.find((a) => a.id === id)?.name ?? id);
        const hours = (base?.estHours ?? 0) + b.addons.reduce((s, id) => s + hoursFor(id), 0);
        out.push({
          key: lineKey(),
          description: `${b.name} bundle: ${base?.name ?? b.basePackage} website + ${names.join(', ')}`,
          sac,
          qty: '1',
          unit: String(b.price),
          source_id: b.id,
          est_hours: hours
        });
      }
    }
    for (const l of [...est.oneTime, ...est.monthly]) {
      out.push({
        key: lineKey(),
        description: `${l.name}${UNIT_SUFFIX[l.unit] ?? ''}${l.from ? ' (starting price)' : ''}`,
        sac,
        qty: String(l.qty),
        unit: String(l.unitPrice),
        source_id: l.id,
        est_hours: hoursFor(l.id)
      });
    }
    if (!out.length) return;
    onAdd(out);
    setPkg('');
    setQty({});
    setBundle('');
  };

  const groups: Array<[string, string]> = [
    ['website', 'Website add-ons'],
    ['onboarding', 'Onboarding'],
    ['growth', 'Growth'],
    ['monthly', 'Monthly plans']
  ];
  const count = est.oneTime.length + est.monthly.length + (bundle ? 1 : 0);

  return (
    <div className="price-picker">
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${baseId}-pkg`}>Website package</label>
          <select id={`${baseId}-pkg`} value={pkg} onChange={(e) => setPkg(e.target.value)}>
            <option value="">No website (services only)</option>
            {pricing.packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {inr(p.price)}
                {p.priceFrom ? ' (from)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${baseId}-bundle`}>Or an industry bundle</label>
          <select id={`${baseId}-bundle`} value={bundle} onChange={(e) => setBundle(e.target.value)}>
            <option value="">No bundle</option>
            {pricing.bundles.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · {inr(b.price)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {groups.map(([group, label]) => {
        const addons = pricing.addons.filter((a) => a.group === group);
        return (
          <fieldset key={group} className="addon-group">
            <legend>{label}</legend>
            <div className="addon-grid">
              {addons.map((a) => {
                const included = isIncluded(pkgId, a.id);
                const available = isAvailable(a, pkgId);
                const multi = a.unit !== 'one-time' && a.unit !== 'per month';
                const value = qty[a.id] ?? 0;
                const id = `${baseId}-${a.id}`;
                return (
                  <div key={a.id} className={`addon ${!available || included ? 'unavailable' : ''}`}>
                    {multi ? (
                      <>
                        <label htmlFor={id}>
                          {a.name} <span className="muted small">{inr(a.price)} {a.unit}</span>
                        </label>
                        <input
                          id={id}
                          type="number"
                          min={0}
                          max={99}
                          value={value}
                          disabled={!available || included}
                          onChange={(e) => setQty({ ...qty, [a.id]: Math.max(0, Math.min(99, Math.floor(Number(e.target.value) || 0))) })}
                        />
                      </>
                    ) : (
                      <label className="check" htmlFor={id}>
                        <input id={id} type="checkbox" checked={value > 0} disabled={!available || included} onChange={(e) => setQty({ ...qty, [a.id]: e.target.checked ? 1 : 0 })} />
                        <span>
                          {a.name}{' '}
                          <span className="muted small">
                            {a.priceFrom ? 'from ' : ''}
                            {inr(a.price)}
                            {a.unit === 'per month' ? '/month' : ''}
                          </span>
                        </span>
                      </label>
                    )}
                    {included ? <Badge tone="green">Included</Badge> : !available ? <span className="small muted">Not with this package</span> : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <div className="form-actions">
        <button type="button" className="btn primary" onClick={add} disabled={!count}>
          <Icon name="plus" /> Add {count ? `${count} ` : ''}to lines
        </button>
        {est.oneTimeTotal || est.monthlyTotal ? (
          <span className="small muted">
            {inr(est.oneTimeTotal)} one-time{est.monthlyTotal ? ` + ${inr(est.monthlyTotal)}/month` : ''}
            {est.isStartingPrice ? ' (starting price)' : ''}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function TotalsBox({ totals, taxMode, taxRate }: { totals: Totals; taxMode: TaxMode; taxRate: number }) {
  return (
    <div className="totals" aria-label="Totals">
      <div className="row">
        <span>Subtotal</span>
        <span>{formatPaise(totals.subtotal)}</span>
      </div>
      {totals.discount ? (
        <div className="row">
          <span>Discount</span>
          <span>- {formatPaise(totals.discount)}</span>
        </div>
      ) : null}
      {taxMode === 'cgst_sgst' ? (
        <>
          <div className="row">
            <span>CGST {taxRate / 2}%</span>
            <span>{formatPaise(totals.cgst)}</span>
          </div>
          <div className="row">
            <span>SGST {taxRate / 2}%</span>
            <span>{formatPaise(totals.sgst)}</span>
          </div>
        </>
      ) : null}
      {taxMode === 'igst' ? (
        <div className="row">
          <span>IGST {taxRate}%</span>
          <span>{formatPaise(totals.igst)}</span>
        </div>
      ) : null}
      {taxMode === 'none' ? (
        <div className="row muted small">
          <span>GST</span>
          <span>Not charged (not registered)</span>
        </div>
      ) : null}
      <div className="row grand">
        <span>Total</span>
        <span data-testid="doc-total">{formatPaise(totals.total)}</span>
      </div>
    </div>
  );
}

/** Internal only: workbook margin maths on the taxable amount against estimated hours. Never printed. */
export function MarginPanel({ catalog, taxablePaise, hours }: { catalog: Catalog; taxablePaise: number; hours: number }) {
  const price = taxablePaise / 100;
  const m = margin(price, hours);
  const tone = m.status === 'safe' ? 'green' : m.status === 'ok' ? 'amber' : 'red';
  return (
    <section className="card margin-panel" aria-labelledby="h-margin">
      <div className="card-head">
        <h2 id="h-margin" className="section-title">
          <Icon name="lock" /> Internal margin
        </h2>
        <Badge tone={tone}>{m.status === 'below-floor' ? 'Below floor' : m.status === 'safe' ? 'Healthy' : 'OK'}</Badge>
      </div>
      {hours > 0 ? (
        <dl className="kv small">
          <dt>Estimated hours</dt>
          <dd>{Math.round(hours * 10) / 10} h</dd>
          <dt>Cost at {inr(catalog.pricing.internal.costRatePerHour)}/h</dt>
          <dd>{inr(m.cost)}</dd>
          <dt>Profit</dt>
          <dd>{inr(m.profit)}</dd>
          <dt>Margin</dt>
          <dd>
            {pct(m.marginPct)} (floor {pct(catalog.pricing.internal.marginFloor)})
          </dd>
          <dt>Lowest viable price</dt>
          <dd>{inr(m.minViablePrice)}</dd>
          <dt>Safe discount up to</dt>
          <dd>{pct(m.maxSafeDiscountPct)}</dd>
        </dl>
      ) : (
        <p className="small muted">Lines added from the price list carry estimated hours. Blank lines do not, so the margin cannot be worked out yet.</p>
      )}
      <p className="small muted">Only you see this. It is never printed or sent.</p>
    </section>
  );
}
