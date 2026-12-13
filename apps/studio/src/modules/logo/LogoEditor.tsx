// Logo controls: text, layout, icon and frame, fonts, case, letter spacing, ornament and colours. Every change
// re-renders the preview immediately (the engine runs in the browser).
import { useId } from 'react';
import { Checkbox, SelectField, TextField } from '../../components/ui.tsx';
import type { FontSet } from '../../../shared/logo/mark.ts';
import { autoInitials } from '../../../shared/logo/mark.ts';
import { iconsFor } from '../../../shared/logo/concepts.ts';
import { missingChars } from '../../../shared/logo/text.ts';
import { fontOf } from '../../../shared/logo/mark.ts';
import {
  FRAME_STYLES,
  LOGO_FRAMES,
  LOGO_FRAME_LABEL,
  LOGO_ICONS,
  LOGO_ICON_LABEL,
  LOGO_LAYOUTS,
  LOGO_LAYOUT_LABEL,
  LOGO_ORNAMENTS,
  LOGO_ORNAMENT_LABEL,
  NAME_MAX,
  TAGLINE_MAX
} from '../../../shared/logo/types.ts';
import type { FrameStyle, LogoFontId, LogoFrame, LogoIcon, LogoLayout, LogoOrnament, LogoSettings, TextCase } from '../../../shared/logo/types.ts';
import { ColourControls } from './ColourControls.tsx';

export function LogoEditor({ set, s, onChange }: { set: FontSet; s: LogoSettings; onChange: (next: LogoSettings) => void }) {
  const spacingId = useId();
  const put = <K extends keyof LogoSettings>(k: K, value: LogoSettings[K]) => onChange({ ...s, [k]: value });
  const fontOptions = set.fonts.map((f) => ({ value: f.id, label: `${f.label} (${f.note.toLowerCase()})` }));
  const suggested = iconsFor(s.industry);
  const iconOptions = [...new Set<LogoIcon>(['initials', ...suggested, ...LOGO_ICONS])].map((i) => ({ value: i, label: `${LOGO_ICON_LABEL[i]}${suggested.includes(i) ? ' (suggested)' : ''}` }));
  const nameMissing = missingChars(fontOf(set, s.font), s.name.toUpperCase() + s.name);
  const tagMissing = missingChars(fontOf(set, s.taglineFont), s.tagline.toUpperCase() + s.tagline);
  return (
    <div className="logo-editor">
      <fieldset className="logo-fieldset">
        <legend>Text</legend>
        <TextField label="Business name" value={s.name} onChange={(v) => put('name', v)} maxLength={NAME_MAX} required error={nameMissing.length ? `These cannot be drawn: ${nameMissing.join(' ')}` : undefined} />
        <TextField label="Tagline" value={s.tagline} onChange={(v) => put('tagline', v)} maxLength={TAGLINE_MAX} hint="Optional. Short works best." error={tagMissing.length ? `These cannot be drawn: ${tagMissing.join(' ')}` : undefined} />
        <div className="logo-row">
          <SelectField label="Name font" value={s.font} onChange={(v) => put('font', v as LogoFontId)} options={fontOptions} />
          <SelectField label="Tagline font" value={s.taglineFont} onChange={(v) => put('taglineFont', v as LogoFontId)} options={fontOptions} />
        </div>
        <div className="logo-row">
          <SelectField label="Letters" value={s.textCase} onChange={(v) => put('textCase', v as TextCase)} options={[{ value: 'upper', label: 'CAPITALS' }, { value: 'asTyped', label: 'As typed' }]} />
          <div className="field">
            <label htmlFor={spacingId}>Letter spacing: {s.tracking}</label>
            <input id={spacingId} type="range" min={-50} max={400} step={10} value={s.tracking} onChange={(e) => put('tracking', Number(e.target.value))} />
          </div>
        </div>
      </fieldset>
      <fieldset className="logo-fieldset">
        <legend>Layout and icon</legend>
        <div className="logo-row">
          <SelectField label="Layout" value={s.layout} onChange={(v) => put('layout', v as LogoLayout)} options={LOGO_LAYOUTS.map((l) => ({ value: l, label: LOGO_LAYOUT_LABEL[l] }))} />
          <SelectField label="Ornament" value={s.ornament} onChange={(v) => put('ornament', v as LogoOrnament)} options={LOGO_ORNAMENTS.map((o) => ({ value: o, label: LOGO_ORNAMENT_LABEL[o] }))} />
        </div>
        <Checkbox label="Show an icon" checked={s.showIcon} onChange={(v) => put('showIcon', v)} hint="Off: name only. The avatar and favicon use the initials." />
        {s.showIcon ? (
          <>
            <div className="logo-row">
              <SelectField label="Icon" value={s.icon} onChange={(v) => put('icon', v as LogoIcon)} options={iconOptions} />
              {s.icon === 'initials' ? <TextField label="Initials" value={s.initials} onChange={(v) => put('initials', v.replace(/[^A-Za-z0-9&]/g, '').slice(0, 3))} placeholder={autoInitials(s.name)} hint="Empty = from the name." /> : null}
            </div>
            <div className="logo-row">
              <SelectField label="Frame" value={s.frame} onChange={(v) => put('frame', v as LogoFrame)} options={LOGO_FRAMES.map((f) => ({ value: f, label: LOGO_FRAME_LABEL[f] }))} />
              <SelectField label="Frame style" value={s.frameStyle} onChange={(v) => put('frameStyle', v as FrameStyle)} options={FRAME_STYLES.map((f) => ({ value: f, label: f === 'solid' ? 'Solid' : 'Outline' }))} />
            </div>
          </>
        ) : null}
      </fieldset>
      <ColourControls s={s} onChange={onChange} />
    </div>
  );
}
