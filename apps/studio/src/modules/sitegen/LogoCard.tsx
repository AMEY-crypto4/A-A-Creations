// Logo: use the client's brand kit logo when the Brand kit tool has one, otherwise upload an SVG or PNG.
// The brand kit API may not exist yet (or the client may have no kit): any error simply hides that option.
import { useEffect, useState } from 'react';
import { errorMessage, get, post } from '../../api.ts';
import { Icon } from '../../components/Icon.tsx';
import { toast } from '../../components/ui.tsx';
import { imageUrl } from './model.ts';
import type { ImageInfo } from './model.ts';
import { UploadButton } from './UploadButton.tsx';

/** First inline SVG document found in the brand kit response (the shape of that API is not fixed yet). */
export function findSvg(value: unknown, depth = 0): string | null {
  if (depth > 5 || value === null || value === undefined) return null;
  if (typeof value === 'string') return /^\s*<svg[\s>]/i.test(value) && value.length < 512 * 1024 ? value : null;
  if (Array.isArray(value)) {
    for (const v of value.slice(0, 50)) {
      const hit = findSvg(v, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>).slice(0, 100)) {
      const hit = findSvg(v, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}

export function LogoCard({ siteId, clientId, logo, onLogo, onImages }: { siteId: number; clientId: number; logo: string | undefined; onLogo: (path: string | undefined) => void; onImages: (images: ImageInfo[]) => void }) {
  const [kitSvg, setKitSvg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    get<unknown>(`/api/brand-kits?client=${clientId}`)
      .then((res) => {
        if (live) setKitSvg(findSvg(res));
      })
      .catch(() => {
        // 404 (no Brand kit tool or no kit for this client) or any other error: just offer the upload.
        if (live) setKitSvg(null);
      });
    return () => {
      live = false;
    };
  }, [clientId]);

  const useKit = async () => {
    if (!kitSvg) return;
    setBusy(true);
    try {
      // The server checks the SVG again (no scripts, no external references) before storing it.
      const res = await post<{ image: ImageInfo }>(`/api/sitegen/sites/${siteId}/images`, { kind: 'logo', filename: 'logo.svg', data: toBase64(kitSvg) });
      onImages([res.image]);
      onLogo(res.image.path);
      toast('Brand kit logo added. Save to keep it.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="sg-h-logo">
      <h2 id="sg-h-logo" className="sg-card-title">Logo</h2>
      <p className="small muted">Shown in the site header instead of the initial. SVG or PNG on a transparent background works best.</p>
      <div className="actions">
        {logo ? <img className="sg-row-thumb" src={imageUrl(siteId, logo)} alt="Current logo" /> : <span className="muted small">No logo: the header shows the business initial.</span>}
        {kitSvg ? (
          <button type="button" className="btn small" onClick={() => void useKit()} disabled={busy}>
            <Icon name="download" /> Use the brand kit logo
          </button>
        ) : null}
        <UploadButton
          siteId={siteId}
          kind="logo"
          label={logo ? 'Replace logo' : 'Upload logo'}
          onUploaded={(imgs) => {
            onImages(imgs);
            if (imgs[0]) onLogo(imgs[0].path);
          }}
        />
        {logo ? (
          <button type="button" className="btn small ghost" onClick={() => onLogo(undefined)}>
            Remove from header
          </button>
        ) : null}
      </div>
    </section>
  );
}
