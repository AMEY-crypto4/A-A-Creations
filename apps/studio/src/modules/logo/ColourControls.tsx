// Palette presets for the industry, five colour pickers and the WCAG contrast checks (with a one-click fix).
import { useId } from 'react';
import { Badge } from '../../components/ui.tsx';
import { contrastChecks, fixContrast, palettesFor } from '../../../shared/logo/palettes.ts';
import { HEX_RE } from '../../../shared/logo/types.ts';
import type { LogoColors, LogoSettings } from '../../../shared/logo/types.ts';

const COLOUR_LABEL: Record<keyof LogoColors, string> = { primary: 'Primary', accent: 'Accent', ink: 'Ink (tagline)', light: 'Light (background)', dark: 'Dark (reversed)' };

function ColourInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="field logo-colour">
      <label htmlFor={id}>{label}</label>
      <div className="logo-colour-row">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label} colour picker`} />
        <input
          id={id}
          type="text"
          className="mono"
          value={value}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            const v = e.target.value.trim();
            if (HEX_RE.test(v)) onChange(v.toLowerCase());
          }}
        />
      </div>
    </div>
  );
}

export function ColourControls({ s, onChange }: { s: LogoSettings; onChange: (next: LogoSettings) => void }) {
  const checks = contrastChecks(s.colors);
  const failing = checks.filter((c) => !c.pass);
  const setColour = (k: keyof LogoColors, v: string) => onChange({ ...s, colors: { ...s.colors, [k]: v }, palette: '' });
  return (
    <fieldset className="logo-fieldset">
      <legend>Colours</legend>
      <div className="logo-palettes" role="group" aria-label="Suggested palettes">
        {palettesFor(s.industry).map((p) => (
          <button key={p.id} type="button" className={`logo-palette ${s.palette === p.id ? 'selected' : ''}`} aria-pressed={s.palette === p.id} onClick={() => onChange({ ...s, colors: { ...p.colors }, palette: p.id })}>
            <span className="logo-swatches" aria-hidden="true">
              {(['primary', 'accent', 'ink', 'light'] as const).map((k) => (
                <span key={k} style={{ background: p.colors[k] }} />
              ))}
            </span>
            {p.label}
          </button>
        ))}
      </div>
      <div className="logo-colour-grid">
        {(Object.keys(COLOUR_LABEL) as Array<keyof LogoColors>).map((k) => (
          <ColourInput key={k} label={COLOUR_LABEL[k]} value={s.colors[k]} onChange={(v) => setColour(k, v)} />
        ))}
      </div>
      <ul className="logo-checks" aria-label="Contrast checks">
        {checks.map((c) => (
          <li key={c.id}>
            <span>{c.label}</span>
            <Badge tone={c.pass ? 'green' : 'amber'}>
              {c.ratio}:1 {c.pass ? 'OK' : `aim ${c.target}:1`}
            </Badge>
          </li>
        ))}
      </ul>
      {failing.length ? (
        <button type="button" className="btn small" onClick={() => onChange({ ...s, colors: fixContrast(s.colors), palette: '' })}>
          Fix contrast
        </button>
      ) : null}
    </fieldset>
  );
}
