// Logo, gallery (photo + description) and the image library (every uploaded file, with delete).
import { del, errorMessage } from '../../../api.ts';
import { Icon } from '../../../components/Icon.tsx';
import { TextField, toast, useConfirm } from '../../../components/ui.tsx';
import { LogoCard } from '../LogoCard.tsx';
import { errorAt, imageUrl, kb } from '../model.ts';
import type { ImageInfo, Spec, Validation } from '../model.ts';
import { UploadButton } from '../UploadButton.tsx';

type Gallery = NonNullable<NonNullable<Spec['sections']>['gallery']>;

/** Every spec field that points at an image, so a delete can warn first. */
function usesOf(spec: Spec, path: string): string[] {
  const uses: string[] = [];
  if (spec.business?.logo === path) uses.push('logo');
  for (const i of spec.catalogue?.items ?? []) if (i.image === path) uses.push(`item ${i.code}`);
  for (const g of spec.sections?.gallery ?? []) if (g.image === path) uses.push('gallery');
  for (const t of spec.sections?.team ?? []) if (t.image === path) uses.push(`team: ${t.name}`);
  return uses;
}

export function PhotosSection({
  spec,
  onChange,
  validation,
  siteId,
  clientId,
  images,
  onImages
}: {
  spec: Spec;
  onChange: (s: Spec) => void;
  validation: Validation | null;
  siteId: number;
  clientId: number;
  images: ImageInfo[];
  onImages: (images: ImageInfo[], removed?: string) => void;
}) {
  const [dialog, confirm] = useConfirm();
  const gallery: Gallery = spec.sections?.gallery ?? [];
  const setGallery = (g: Gallery) => onChange({ ...spec, sections: { ...spec.sections, gallery: g } });

  const remove = async (img: ImageInfo) => {
    const uses = usesOf(spec, img.path);
    const ok = await confirm({
      title: `Delete ${img.name}?`,
      body: uses.length ? `It is used by: ${uses.join(', ')}. Those places will show a placeholder until you pick another photo.` : 'The file is removed from this site’s folder.',
      confirmLabel: 'Delete photo',
      danger: true
    });
    if (!ok) return;
    try {
      await del(`/api/sitegen/sites/${siteId}/images/${encodeURIComponent(img.name)}`);
      onImages([], img.name);
      toast('Photo deleted.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="stack">
      {dialog}
      <LogoCard siteId={siteId} clientId={clientId} logo={spec.business?.logo} onLogo={(logo) => onChange({ ...spec, business: { ...spec.business, logo } })} onImages={onImages} />
      <section className="card" aria-labelledby="sg-h-gallery">
        <div className="card-head">
          <h2 id="sg-h-gallery">Gallery</h2>
          <UploadButton
            siteId={siteId}
            kind="gallery"
            label="Upload gallery photos"
            multiple
            onUploaded={(imgs) => {
              onImages(imgs);
              setGallery([...gallery, ...imgs.map((i) => ({ image: i.path, alt: '' }))]);
            }}
          />
        </div>
        <p className="small muted">The client’s own photos only (shop, work, products). Describe each one for people using screen readers.</p>
        <div className="sg-rows">
          {!gallery.length ? <p className="muted small">No gallery photos. The section is hidden until you add some.</p> : null}
          {gallery.map((g, i) => (
            <div className="sg-row" key={`${g.image}-${i}`} role="group" aria-label={`Gallery photo ${i + 1}`}>
              <img className="sg-row-thumb" src={imageUrl(siteId, g.image)} alt="" />
              <div className="sg-row-fields">
                <TextField
                  label={`Description (photo ${i + 1})`}
                  value={g.alt}
                  onChange={(v) => setGallery(gallery.map((x, j) => (j === i ? { ...x, alt: v } : x)))}
                  maxLength={200}
                  required
                  error={errorAt(validation, `sections.gallery[${i}]`)}
                />
              </div>
              <div className="sg-row-actions">
                <button type="button" className="btn icon ghost small" onClick={() => setGallery(gallery.filter((_, j) => j !== i))} aria-label={`Remove gallery photo ${i + 1}`} title="Remove from gallery">
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="card" aria-labelledby="sg-h-library">
        <h2 id="sg-h-library" className="sg-card-title">
          All uploaded photos <span className="muted small">({images.length})</span>
        </h2>
        <p className="small muted">Stored on this computer only, with camera and location details removed.</p>
        {images.length ? (
          <ul className="sg-thumbs">
            {images.map((img) => (
              <li className="sg-thumb" key={img.name}>
                <img src={imageUrl(siteId, img.path)} alt="" loading="lazy" />
                <span className="name">{img.name}</span>
                <span className="small muted">{kb(img.bytes)}</span>
                <button type="button" className="btn small ghost" onClick={() => void remove(img)} aria-label={`Delete ${img.name}`}>
                  <Icon name="trash" /> Delete
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Nothing uploaded yet.</p>
        )}
      </section>
    </div>
  );
}
