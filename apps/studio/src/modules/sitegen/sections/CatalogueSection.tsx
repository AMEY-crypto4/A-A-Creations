// WhatsApp catalogue: settings, CSV import/export and the item list (filter + "show more" for long lists).
import { useState } from 'react';
import { Checkbox, SelectField, TextField } from '../../../components/ui.tsx';
import { Icon } from '../../../components/Icon.tsx';
import { CsvImport } from '../CsvImport.tsx';
import { ItemEditor } from '../ItemEditor.tsx';
import { errorAt, errorsUnder } from '../model.ts';
import type { ImageInfo, Item, Spec, Validation } from '../model.ts';

type Catalogue = NonNullable<Spec['catalogue']>;
const PAGE = 20;

export function CatalogueSection({
  spec,
  onChange,
  validation,
  siteId,
  images,
  onImages
}: {
  spec: Spec;
  onChange: (s: Spec) => void;
  validation: Validation | null;
  siteId: number;
  images: ImageInfo[];
  onImages: (images: ImageInfo[]) => void;
}) {
  const c: Catalogue = spec.catalogue ?? { enabled: false, items: [] };
  const items = c.items ?? [];
  const [filter, setFilter] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [catText, setCatText] = useState((c.categories ?? []).join(', '));
  const setC = (next: Partial<Catalogue>) => onChange({ ...spec, catalogue: { ...c, ...next } });
  const setItem = (i: number, item: Item) => setC({ items: items.map((x, j) => (j === i ? item : x)) });
  const categories = c.categories ?? [];

  const q = filter.trim().toLowerCase();
  const matches = items.map((item, i) => ({ item, i })).filter(({ item }) => !q || `${item.code} ${item.name} ${item.category}`.toLowerCase().includes(q));
  const listErrors = errorsUnder(validation, 'catalogue.items').length;

  const addItem = () => {
    setC({ items: [...items, { code: `ITEM-${items.length + 1}`, name: '', category: categories[0] ?? '' }] });
    setFilter('');
    setShown(Math.max(shown, items.length + 1));
  };

  const onImport = (incoming: Item[], mode: 'replace' | 'append') => {
    const next = mode === 'replace' ? incoming : [...items, ...incoming];
    const cats = [...new Set([...(mode === 'replace' ? [] : categories), ...incoming.map((i) => i.category).filter(Boolean)])];
    setCatText(cats.join(', '));
    setC({ items: next, categories: cats, enabled: true });
  };

  return (
    <div className="stack">
      <section className="card" aria-labelledby="sg-h-catalogue">
        <h2 id="sg-h-catalogue" className="sg-card-title">Catalogue settings</h2>
        <Checkbox label="Show a catalogue with “Ask on WhatsApp” buttons" checked={!!c.enabled} onChange={(v) => setC({ enabled: v })} />
        <div className="form-grid">
          <TextField label="What the items are called" value={c.itemLabel ?? ''} onChange={(v) => setC({ itemLabel: v || undefined })} maxLength={40} placeholder="Designs" error={errorAt(validation, 'catalogue.itemLabel')} />
          <SelectField
            label="Prices"
            value={c.priceMode ?? ''}
            onChange={(v) => setC({ priceMode: (v || undefined) as Catalogue['priceMode'] })}
            options={[
              { value: '', label: 'Industry default' },
              { value: 'shown', label: 'Show prices' },
              { value: 'optional', label: 'Show where given' },
              { value: 'on-request', label: 'Price on request' }
            ]}
            error={errorAt(validation, 'catalogue.priceMode')}
          />
          <TextField label="WhatsApp button text" value={c.askLabel ?? ''} onChange={(v) => setC({ askLabel: v || undefined })} maxLength={30} placeholder="Ask on WhatsApp" error={errorAt(validation, 'catalogue.askLabel')} />
          <TextField
            label="Categories"
            value={catText}
            onChange={(v) => {
              setCatText(v);
              setC({ categories: v.split(',').map((x) => x.trim()).filter(Boolean) });
            }}
            maxLength={600}
            hint="Separate with commas, in the order shown on the site."
            error={errorAt(validation, 'catalogue.categories')}
          />
        </div>
      </section>
      <section className="card" aria-labelledby="sg-h-csv">
        <h2 id="sg-h-csv" className="sg-card-title">Import or export (CSV)</h2>
        <p className="small muted">Fill the template in Excel or Google Sheets and save as CSV. Each problem row is listed with its row number; good rows still import.</p>
        <CsvImport siteId={siteId} industry={spec.industry} slug={spec.slug} onImport={onImport} />
      </section>
      <section className="card" aria-labelledby="sg-h-items">
        <div className="card-head">
          <h2 id="sg-h-items">
            Items <span className="muted small">({items.length})</span>
          </h2>
          <button type="button" className="btn small" onClick={addItem} disabled={items.length >= 500}>
            <Icon name="plus" /> Add item
          </button>
        </div>
        {listErrors ? <p className="error small">{listErrors} problem(s) in the items below.</p> : null}
        {items.length > 5 ? <TextField label="Find an item" type="search" value={filter} onChange={setFilter} placeholder="Code, name or category" /> : null}
        <div className="sg-rows">
          {matches.slice(0, shown).map(({ item, i }) => (
            <ItemEditor
              key={i}
              item={item}
              index={i}
              siteId={siteId}
              categories={categories}
              images={images}
              validation={validation}
              onChange={(it) => setItem(i, it)}
              onRemove={() => setC({ items: items.filter((_, j) => j !== i) })}
              onImages={onImages}
            />
          ))}
          {!items.length ? <p className="muted small">No items yet. Import a CSV or add one.</p> : null}
          {matches.length > shown ? (
            <button type="button" className="btn small" onClick={() => setShown(shown + PAGE)}>
              Show more ({matches.length - shown} left)
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
