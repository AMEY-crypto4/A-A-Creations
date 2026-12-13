// Colours and style. The server runs the generator's own buildPalette and reports every text/background pair
// with its contrast ratio, so the warnings here match what the built site will use.
import { useEffect, useState } from 'react';
import { errorMessage, post } from '../../../api.ts';
import { Badge, Notice, SelectField, TextField } from '../../../components/ui.tsx';
import { errorAt } from '../model.ts';
import type { Spec, Validation } from '../model.ts';

interface PaletteCheck {
  label: string;
  fg: string;
  bg: string;
  ratio: number;
  ok: boolean;
  note: string;
}
interface PaletteResult {
  palette: Record<string, string>;
  checks: PaletteCheck[];
  warnings: string[];
}

const HEX = /^#[0-9a-f]{6}$/i;
const SWATCHES: Array<[string, string]> = [
  ['primary', 'Buttons'],
  ['primaryInk', 'Links'],
  ['accent', 'Accent'],
  ['deep', 'Dark band'],
  ['paper', 'Page']
];

function ColourField({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div className="sg-colour">
      <input type="color" value={HEX.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value)} aria-label={`${label} picker`} />
      <TextField label={label} value={value} onChange={(v) => onChange(v.trim().toLowerCase())} maxLength={7} placeholder="#6b1d2f" error={error} />
    </div>
  );
}

export function LookSection({ spec, onChange, validation }: { spec: Spec; onChange: (s: Spec) => void; validation: Validation | null }) {
  const theme = spec.theme ?? { primary: '', accent: '' };
  const setT = (next: Partial<Spec['theme']>) => onChange({ ...spec, theme: { ...theme, ...next } });
  const [result, setResult] = useState<PaletteResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!HEX.test(theme.primary) || !HEX.test(theme.accent)) return;
    let live = true;
    const t = setTimeout(() => {
      post<PaletteResult>('/api/sitegen/palette', { primary: theme.primary, accent: theme.accent, style: theme.style ?? 'modern' })
        .then((r) => {
          if (live) {
            setResult(r);
            setError('');
          }
        })
        .catch((err: unknown) => live && setError(errorMessage(err)));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [theme.primary, theme.accent, theme.style]);

  return (
    <div className="stack">
      <section className="card" aria-labelledby="sg-h-colours">
        <h2 id="sg-h-colours" className="sg-card-title">Colours and style</h2>
        <div className="form-grid">
          <ColourField label="Main colour" value={theme.primary ?? ''} onChange={(v) => setT({ primary: v })} error={errorAt(validation, 'theme.primary')} />
          <ColourField label="Accent colour" value={theme.accent ?? ''} onChange={(v) => setT({ accent: v })} error={errorAt(validation, 'theme.accent')} />
          <SelectField
            label="Style"
            value={theme.style ?? 'modern'}
            onChange={(v) => setT({ style: v as 'classic' | 'modern' | 'warm' })}
            options={[
              { value: 'classic', label: 'Classic (serif headings)' },
              { value: 'modern', label: 'Modern (clean sans-serif)' },
              { value: 'warm', label: 'Warm (soft cream background)' }
            ]}
          />
        </div>
        <p className="small muted">Use the client’s own brand colours. The generator darkens a colour where text would be hard to read; the checks below show what it will use.</p>
      </section>
      <section className="card" aria-labelledby="sg-h-contrast" aria-live="polite">
        <h2 id="sg-h-contrast" className="sg-card-title">Readability checks</h2>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {!result ? <p className="muted small">Enter both colours as #rrggbb to see the checks.</p> : null}
        {result ? (
          <div className="stack">
            <ul className="sg-swatches" aria-label="Colours the site will use">
              {SWATCHES.map(([key, label]) => (
                <li className="sg-swatch" key={key}>
                  <span style={{ background: result.palette[key] }} aria-hidden="true" />
                  <span>
                    {label} {result.palette[key]}
                  </span>
                </li>
              ))}
            </ul>
            <ul className="sg-status">
              {result.checks.map((c) => (
                <li key={c.label}>
                  <Badge tone={c.ok ? 'green' : 'red'}>{c.ok ? 'Pass' : 'Too low'}</Badge>
                  <span>
                    {c.label}: {c.ratio.toFixed(2)} : 1 <span className="detail">(needs 4.5)</span>
                  </span>
                </li>
              ))}
            </ul>
            {result.warnings.length ? (
              <Notice tone="warn" title="Adjusted for readability">
                <ul className="sg-errors">
                  {result.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </Notice>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
