// One catalogue item: code, name, category, prices, photo (pick an uploaded one or upload), alt text, badge, stock.
import { Checkbox, SelectField, TextArea, TextField } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorAt, imageUrl } from './model.ts';
import type { ImageInfo, Item, Validation } from './model.ts';
import { UploadButton } from './UploadButton.tsx';

const toNum = (v: string): number | undefined => {
  const t = v.replace(/[,\s₹]/g, '');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

export function ItemEditor({
  item,
  index,
  siteId,
  categories,
  images,
  validation,
  onChange,
  onRemove,
  onImages
}: {
  item: Item;
  index: number;
  siteId: number;
  categories: string[];
  images: ImageInfo[];
  validation: Validation | null;
  onChange: (item: Item) => void;
  onRemove: () => void;
  onImages: (images: ImageInfo[]) => void;
}) {
  const n = index + 1;
  const path = `catalogue.items[${index}]`;
  const err = (k: string) => errorAt(validation, `${path}.${k}`);
  const set = <K extends keyof Item>(key: K, value: Item[K]) => onChange({ ...item, [key]: value });
  const photoOptions = [{ value: '', label: 'No photo (placeholder)' }, ...images.filter((i) => i.type !== 'svg').map((i) => ({ value: i.path, label: i.name }))];
  if (item.image && !photoOptions.some((o) => o.value === item.image)) photoOptions.push({ value: item.image, label: `${item.image.replace(/^images\//, '')} (not uploaded yet)` });
  const thumb = item.image && images.some((i) => i.path === item.image) ? imageUrl(siteId, item.image) : '';
  return (
    <div className="sg-row" role="group" aria-label={`Item ${n}${item.name ? `: ${item.name}` : ''}`}>
      {thumb ? <img className="sg-row-thumb" src={thumb} alt="" /> : null}
      <div className="sg-row-fields form-grid">
        <TextField label={`Code (item ${n})`} value={item.code ?? ''} onChange={(v) => set('code', v.toUpperCase())} maxLength={24} required error={err('code')} />
        <TextField label={`Name (item ${n})`} value={item.name ?? ''} onChange={(v) => set('name', v)} maxLength={120} required error={err('name')} />
        <SelectField
          label={`Category (item ${n})`}
          value={item.category ?? ''}
          onChange={(v) => set('category', v)}
          options={[...new Set([...categories, item.category].filter(Boolean))].map((c) => ({ value: c, label: c }))}
          placeholder="Choose a category"
          error={err('category')}
        />
        <TextField label={`Price in ₹ (item ${n})`} inputMode="numeric" value={item.price === undefined ? '' : String(item.price)} onChange={(v) => set('price', toNum(v))} maxLength={12} error={err('price')} hint="Empty means price on request." />
        <TextField label={`Former price in ₹ (item ${n})`} inputMode="numeric" value={item.mrp === undefined ? '' : String(item.mrp)} onChange={(v) => set('mrp', toNum(v))} maxLength={12} error={err('mrp')} hint="Only a real former price." />
        <TextField label={`Badge (item ${n})`} value={item.badge ?? ''} onChange={(v) => set('badge', v || undefined)} maxLength={24} placeholder="New" error={err('badge')} />
        <SelectField label={`Photo (item ${n})`} value={item.image ?? ''} onChange={(v) => set('image', v || undefined)} options={photoOptions} error={err('image')} />
        <TextField label={`Photo description (item ${n})`} value={item.imageAlt ?? ''} onChange={(v) => set('imageAlt', v || undefined)} maxLength={200} error={err('imageAlt')} hint="What the photo shows, for screen readers." />
        <TextArea label={`Description (item ${n})`} value={item.description ?? ''} onChange={(v) => set('description', v || undefined)} maxLength={800} rows={2} error={err('description')} className="span-2" />
        <div className="span-2 actions">
          <Checkbox label={`In stock (item ${n})`} checked={item.inStock !== false} onChange={(v) => set('inStock', v ? undefined : false)} />
          <UploadButton
            siteId={siteId}
            kind="catalogue"
            label={`Upload photo for item ${n}`}
            onUploaded={(imgs) => {
              onImages(imgs);
              const first = imgs[0];
              if (first) onChange({ ...item, image: first.path, imageAlt: item.imageAlt || item.name || undefined });
            }}
          />
        </div>
      </div>
      <div className="sg-row-actions">
        <button type="button" className="btn icon ghost small" onClick={onRemove} aria-label={`Remove item ${n}`} title="Remove">
          <Icon name="trash" />
        </button>
      </div>
    </div>
  );
}
