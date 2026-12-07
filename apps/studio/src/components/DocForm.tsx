// The editable body shared by quotes and invoices: price-list picker, lines, discount, GST rate, notes,
// totals preview and the internal margin panel.
import type { Catalog } from '../hooks.ts';
import type { FieldErrors } from '../api.ts';
import type { TaxMode } from '../types.ts';
import { LinesEditor, MarginPanel, PricePicker, TotalsBox, hoursOf, previewTotals, toLines } from './LinesEditor.tsx';
import type { EditLine } from './LinesEditor.tsx';
import { TextArea, TextField } from './ui.tsx';

export interface DocValues {
  lines: EditLine[];
  discount: string;
  taxRate: string;
  notes: string;
}

/** Tax mode the server will use: none when not GST-registered; CGST+SGST in the home state (or unknown); else IGST. */
export function taxModeFor(catalog: Catalog | null, clientState: string): TaxMode {
  if (!catalog?.tax.gstRegistered) return 'none';
  const home = catalog.tax.homeState.trim().toLowerCase();
  const state = clientState.trim().toLowerCase();
  return !state || state === home ? 'cgst_sgst' : 'igst';
}

export function docBody(v: DocValues) {
  return {
    lines: toLines(v.lines),
    discount_percent: v.discount === '' ? 0 : Number(v.discount),
    tax_rate: v.taxRate === '' ? 18 : Number(v.taxRate),
    notes: v.notes
  };
}

export function DocForm({
  values,
  set,
  errors,
  catalog,
  taxMode,
  showPicker,
  showMargin = true,
  readOnly = false
}: {
  values: DocValues;
  set: (v: DocValues) => void;
  errors: FieldErrors;
  catalog: Catalog;
  taxMode: TaxMode;
  showPicker: boolean;
  showMargin?: boolean;
  readOnly?: boolean;
}) {
  const discount = Number(values.discount) || 0;
  const rate = Number(values.taxRate) || 0;
  const totals = previewTotals(values.lines, discount, taxMode, rate);
  return (
    <div className="grid-2 doc-grid">
      <div className="stack">
        <section className="card" aria-labelledby="h-lines">
          <div className="card-head">
            <h2 id="h-lines">Lines</h2>
          </div>
          <LinesEditor lines={values.lines} onChange={(lines) => set({ ...values, lines })} errors={errors} sac={catalog.defaultSac} readOnly={readOnly} />
        </section>
        {showPicker ? (
          <details className="card picker-card" open={!values.lines.some((l) => l.description)}>
            <summary>
              <h2>Add from the price list</h2>
            </summary>
            <PricePicker pricing={catalog.pricing} sac={catalog.defaultSac} onAdd={(add) => set({ ...values, lines: [...values.lines.filter((l) => l.description || l.unit), ...add] })} />
          </details>
        ) : null}
      </div>
      <div className="stack">
        <section className="card" aria-labelledby="h-totals">
          <h2 id="h-totals" className="section-title">
            Totals
          </h2>
          {readOnly ? (
            <dl className="kv small">
              <dt>Discount</dt>
              <dd>{discount}%</dd>
              {taxMode !== 'none' ? (
                <>
                  <dt>GST rate</dt>
                  <dd>{rate}%</dd>
                </>
              ) : null}
            </dl>
          ) : (
          <div className="form-grid">
            <TextField label="Discount %" value={values.discount} onChange={(v) => set({ ...values, discount: v })} inputMode="decimal" error={errors.discount_percent} />
            {taxMode !== 'none' ? (
              <TextField label="GST rate %" value={values.taxRate} onChange={(v) => set({ ...values, taxRate: v })} inputMode="decimal" error={errors.tax_rate} />
            ) : (
              <div className="field">
                <span className="label">GST</span>
                <span className="small muted">Not charged: you are not GST-registered (Business profile).</span>
              </div>
            )}
          </div>
          )}
          <TotalsBox totals={totals} taxMode={taxMode} taxRate={rate} />
          {readOnly ? (
            values.notes ? (
              <p className="small doc-notes">
                <strong>Notes:</strong> {values.notes}
              </p>
            ) : null
          ) : (
            <TextArea label="Notes on the document" value={values.notes} onChange={(v) => set({ ...values, notes: v })} error={errors.notes} maxLength={2000} rows={3} />
          )}
        </section>
        {showMargin ? <MarginPanel catalog={catalog} taxablePaise={totals.taxable} hours={hoursOf(values.lines)} /> : null}
      </div>
    </div>
  );
}
