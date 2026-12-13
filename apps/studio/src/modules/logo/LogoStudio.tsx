// The logo workspace: big preview of one version, the five automatic versions, the editor, downloads (SVG,
// PNG 1x/2x/4x, brand kit zip) and saving the kit to a client.
import { useMemo, useState } from 'react';
import { post, put, saveBlob, errorMessage } from '../../api.ts';
import { useApi } from '../../hooks.ts';
import { navigate } from '../../nav.ts';
import { SelectField, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import type { FontSet } from '../../../shared/logo/mark.ts';
import { renderAll } from '../../../shared/logo/render.ts';
import { missingChars } from '../../../shared/logo/text.ts';
import { fontOf } from '../../../shared/logo/mark.ts';
import { LOGO_VARIANTS, LOGO_VARIANT_LABEL } from '../../../shared/logo/types.ts';
import type { LogoSettings, LogoVariant } from '../../../shared/logo/types.ts';
import type { Client } from '../../types.ts';
import { buildKitZip, fileBase, svgDataUrl, svgToPng } from './exporting.ts';
import { LogoEditor } from './LogoEditor.tsx';

/** 1x size in pixels: wide logos 800 px across, the square ones at their natural size. */
const ONE_X: Record<LogoVariant, number> = { full: 800, mono: 800, reversed: 800, avatar: 640, favicon: 512 };

export interface KitRef {
  id: number;
  client_id: number | null;
}

export function LogoStudio({ set, initial, kit, clientId: startClient }: { set: FontSet; initial: LogoSettings; kit: KitRef | null; clientId?: number | null }) {
  const [s, setS] = useState(initial);
  const [variant, setVariant] = useState<LogoVariant>('full');
  const [clientId, setClientId] = useState(String(kit?.client_id ?? startClient ?? ''));
  const [busy, setBusy] = useState('');
  const clients = useApi<{ clients: Client[] }>('/api/clients?limit=500', { live: false }).data?.clients ?? [];
  const all = useMemo(() => renderAll(set, s, 'pv'), [set, s]);
  const current = all[variant];
  const base = fileBase(s);
  const drawable = s.name.trim() !== '' && missingChars(fontOf(set, s.font), s.name).length === 0 && missingChars(fontOf(set, s.taglineFont), s.tagline).length === 0;

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy('');
    }
  }

  const downloadSvg = () => saveBlob(new Blob([current.svg], { type: 'image/svg+xml' }), `${base}-${variant}.svg`);
  const downloadPng = (k: number) =>
    run(`png${k}`, async () => {
      const w = ONE_X[variant] * k;
      saveBlob(await svgToPng(current.svg, w, (w * current.height) / current.width), `${base}-${variant}-${w}px.png`);
    });
  const downloadKit = () => run('zip', async () => saveBlob(await buildKitZip(set, s), `${base}-brand-kit.zip`));
  const save = () =>
    run('save', async () => {
      const body = { client_id: clientId ? Number(clientId) : null, settings: s };
      if (kit) {
        await put(`/api/brand-kits/${kit.id}`, body);
        toast('Brand kit saved.');
      } else {
        const res = await post<{ kit: { id: number } }>('/api/brand-kits', body);
        toast('Brand kit saved.');
        navigate(`/tools/logo/${res.kit.id}`, { replace: true });
      }
    });

  return (
    <div className="logo-studio">
      <section className="card logo-stage" aria-label="Preview">
        <div className={`logo-preview ${variant === 'reversed' ? 'dark' : ''}`}>
          <img src={svgDataUrl(current.svg)} alt={`${LOGO_VARIANT_LABEL[variant]} logo for ${s.name || 'the business'}`} />
        </div>
        <div className="logo-variants" role="group" aria-label="Logo versions">
          {LOGO_VARIANTS.map((v) => (
            <button key={v} type="button" className={`logo-variant ${variant === v ? 'selected' : ''}`} aria-pressed={variant === v} onClick={() => setVariant(v)}>
              <span className={`logo-thumb ${v === 'reversed' ? 'dark' : ''}`}>
                <img src={svgDataUrl(all[v].svg)} alt="" />
              </span>
              {LOGO_VARIANT_LABEL[v]}
            </button>
          ))}
        </div>
        <div className="logo-downloads">
          <button type="button" className="btn small" onClick={downloadSvg} disabled={!drawable}>
            <Icon name="download" /> SVG
          </button>
          {[1, 2, 4].map((k) => (
            <button key={k} type="button" className="btn small" onClick={() => downloadPng(k)} disabled={!drawable || busy !== ''}>
              PNG {k}x <span className="muted">({ONE_X[variant] * k}px)</span>
            </button>
          ))}
          <button type="button" className="btn small primary" onClick={downloadKit} disabled={!drawable || busy !== ''}>
            <Icon name="download" /> {busy === 'zip' ? 'Making the kit…' : 'Brand kit (.zip)'}
          </button>
        </div>
        <div className="logo-save">
          <SelectField
            label="Client"
            value={clientId}
            onChange={setClientId}
            placeholder="No client (just for me)"
            options={clients.map((c) => ({ value: String(c.id), label: c.business_name }))}
          />
          <button type="button" className="btn primary" onClick={save} disabled={!drawable || busy !== ''}>
            <Icon name="check" /> {kit ? 'Save changes' : 'Save brand kit'}
          </button>
        </div>
      </section>
      <LogoEditor set={set} s={s} onChange={setS} />
    </div>
  );
}
