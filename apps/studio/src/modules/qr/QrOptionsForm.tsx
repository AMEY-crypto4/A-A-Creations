// Look of the QR code: error correction, colours (with the scan-contrast check), quiet zone, export size,
// centre logo from a saved brand kit and the caption band.
import { useId } from 'react';
import { Badge, SelectField, TextField } from '../../components/ui.tsx';
import { QR_LEVELS, qrColoursCheck } from '../../../shared/qr-render.ts';
import type { QrLevel } from '../../../shared/qr-render.ts';
import { HEX_RE } from '../../../shared/logo/types.ts';
import { CAPTIONS } from './qrExport.ts';
import type { QrOptions } from './qrExport.ts';

const LEVEL_LABEL: Record<QrLevel, string> = { L: 'Low (7%): smallest code', M: 'Medium (15%): good default', Q: 'Quartile (25%)', H: 'High (30%): needed for a logo' };

export interface KitOption {
  id: number;
  name: string;
  client_name: string | null;
}

function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="qr-colour">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label} picker`} />
        <input id={id} type="text" className="mono" maxLength={7} value={value} spellCheck={false} onChange={(e) => HEX_RE.test(e.target.value.trim()) && onChange(e.target.value.trim().toLowerCase())} />
      </div>
    </div>
  );
}

interface Props {
  o: QrOptions;
  set: <K extends keyof QrOptions>(k: K, v: QrOptions[K]) => void;
  kits: KitOption[];
  kitId: string;
  setKitId: (v: string) => void;
}

export function QrOptionsForm({ o, set, kits, kitId, setKitId }: Props) {
  const check = qrColoursCheck(o.fg, o.bg);
  const custom = o.caption !== '' && !CAPTIONS.includes(o.caption);
  return (
    <fieldset className="qr-fieldset">
      <legend>Look and size</legend>
      <div className="form-grid">
        <SelectField
          label="Error correction"
          value={kitId ? 'H' : o.level}
          onChange={(v) => set('level', v as QrLevel)}
          options={QR_LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
          hint={kitId ? 'High is used because of the logo.' : 'Higher survives scratches and dirt but makes a denser code.'}
        />
        <SelectField
          label="Centre logo"
          value={kitId}
          onChange={setKitId}
          placeholder="No logo"
          options={kits.map((k) => ({ value: String(k.id), label: k.client_name ? `${k.name} (${k.client_name})` : k.name }))}
          hint={kits.length ? 'From saved brand kits.' : 'Save a brand kit in Logo & brand kit to use it here.'}
        />
        <Colour label="Code colour" value={o.fg} onChange={(v) => set('fg', v)} />
        <Colour label="Background" value={o.bg} onChange={(v) => set('bg', v)} />
        <div className="field span-2" aria-live="polite">
          <Badge tone={check.ok ? 'green' : 'red'}>{check.ok ? `Scannable: ${check.message}` : 'Not scannable'}</Badge>
          {!check.ok ? <span className="error">{check.message}</span> : null}
        </div>
        <SelectField
          label="Quiet zone (white border)"
          value={String(o.quiet)}
          onChange={(v) => set('quiet', Number(v))}
          options={[2, 3, 4, 6, 8].map((n) => ({ value: String(n), label: `${n} modules${n === 4 ? ' (standard)' : n === 2 ? ' (tight)' : ''}` }))}
        />
        <SelectField
          label="PNG size"
          value={String(o.size)}
          onChange={(v) => set('size', Number(v))}
          options={[1024, 2048, 3072, 4096].map((n) => ({ value: String(n), label: `${n} px${n === 2048 ? ' (A6 / A5 print)' : n === 4096 ? ' (posters)' : ''}` }))}
        />
        <SelectField
          label="Caption band"
          value={custom ? 'custom' : o.caption}
          onChange={(v) => set('caption', v === 'custom' ? 'Scan me' : v)}
          options={[{ value: '', label: 'No caption' }, ...CAPTIONS.map((c) => ({ value: c, label: c })), { value: 'custom', label: 'Your own words…' }]}
        />
        {custom ? <TextField label="Caption text" value={o.caption} onChange={(v) => set('caption', v.slice(0, 40))} maxLength={40} /> : null}
      </div>
    </fieldset>
  );
}
