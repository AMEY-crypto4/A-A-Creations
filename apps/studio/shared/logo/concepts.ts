// Starting points: industry-aware defaults and a sheet of logo concepts (layouts x fonts x icons x palettes).
import { INDUSTRY_ICONS } from './icons.ts';
import { palettesFor } from './palettes.ts';
import type { LogoFontId, LogoIcon, LogoSettings } from './types.ts';

const INDUSTRY_FONTS: Record<string, LogoFontId[]> = {
  jewellers: ['inter-light', 'bricolage-light', 'instrument-medium', 'inter-semibold'],
  clinics: ['inter-semibold', 'instrument-medium', 'inter-light', 'bricolage-bold'],
  shops: ['bricolage-bold', 'inter-black', 'instrument-condensed', 'bricolage-condensed'],
  restaurants: ['bricolage-bold', 'bricolage-condensed', 'inter-black', 'bricolage-light'],
  salons: ['bricolage-light', 'inter-light', 'instrument-medium', 'bricolage-bold'],
  'home-services': ['inter-black', 'instrument-condensed', 'inter-semibold', 'bricolage-bold'],
  'professional-services': ['instrument-medium', 'inter-semibold', 'inter-light', 'mono-medium'],
  education: ['bricolage-bold', 'inter-semibold', 'instrument-medium', 'bricolage-light']
};

export function fontsFor(industry: string): LogoFontId[] {
  return INDUSTRY_FONTS[industry] ?? ['inter-semibold', 'instrument-medium', 'bricolage-bold', 'inter-light'];
}

export function iconsFor(industry: string): LogoIcon[] {
  return INDUSTRY_ICONS[industry] ?? ['spark', 'house'];
}

export function defaultSettings(name: string, tagline: string, industry: string): LogoSettings {
  const palette = palettesFor(industry)[0];
  const font = fontsFor(industry)[0] as LogoFontId;
  return {
    name,
    tagline,
    industry,
    initials: '',
    layout: 'horizontal',
    showIcon: true,
    icon: 'initials',
    frame: 'circle',
    frameStyle: 'solid',
    font,
    taglineFont: 'inter-semibold',
    textCase: font.endsWith('light') ? 'upper' : 'asTyped',
    tracking: font.endsWith('light') ? 160 : 0,
    ornament: 'none',
    colors: { ...(palette?.colors ?? { primary: '#2f4bd8', accent: '#e0a526', ink: '#14161f', light: '#ffffff', dark: '#111a4d' }) },
    palette: palette?.id ?? ''
  };
}

/** Twelve distinct starting points for a business. Deterministic, so the same name gives the same sheet. */
export function concepts(name: string, tagline: string, industry: string): LogoSettings[] {
  const base = defaultSettings(name, tagline, industry);
  const fonts = fontsFor(industry);
  const icons = iconsFor(industry);
  const pals = palettesFor(industry);
  const f = (i: number) => fonts[i % fonts.length] as LogoFontId;
  const ic = (i: number) => icons[i % icons.length] as LogoIcon;
  const pal = (i: number) => {
    const p = pals[i % pals.length];
    return p ? { colors: { ...p.colors }, palette: p.id } : {};
  };
  const caps = (font: LogoFontId) => (font.endsWith('light') || font.endsWith('condensed') ? { textCase: 'upper' as const, tracking: font.endsWith('light') ? 180 : 60 } : { textCase: 'asTyped' as const, tracking: 0 });
  const list: Array<Partial<LogoSettings>> = [
    { layout: 'horizontal', icon: 'initials', frame: 'circle', frameStyle: 'solid', font: f(0), ...caps(f(0)), ...pal(0) },
    { layout: 'wordmark', font: f(0), ...caps(f(0)), textCase: 'upper', tracking: 220, ornament: 'diamond', ...pal(0) },
    { layout: 'stacked', icon: ic(0), frame: 'none', font: f(1), ...caps(f(1)), ornament: 'line', ...pal(0) },
    { layout: 'badge', icon: 'initials', frameStyle: 'outline', font: f(2), ...caps(f(2)), ...pal(0) },
    { layout: 'horizontal', icon: ic(0), frame: 'rounded', frameStyle: 'solid', font: f(3), ...caps(f(3)), ...pal(1) },
    { layout: 'stacked', icon: 'initials', frame: 'diamond', frameStyle: 'outline', font: f(0), ...caps(f(0)), ...pal(1) },
    { layout: 'horizontal', icon: ic(1), frame: 'none', font: f(1), ...caps(f(1)), ornament: 'line', ...pal(2) },
    { layout: 'badge', icon: ic(0), frameStyle: 'solid', font: f(0), ...caps(f(0)), ...pal(1) },
    { layout: 'wordmark', font: f(1), ...caps(f(1)), ornament: 'none', ...pal(2) },
    { layout: 'horizontal', icon: 'initials', frame: 'hexagon', frameStyle: 'outline', font: f(2), ...caps(f(2)), ...pal(0) },
    { layout: 'stacked', icon: ic(2), frame: 'arch', frameStyle: 'solid', font: f(3), ...caps(f(3)), ...pal(2) },
    { layout: 'monogram', icon: 'initials', frame: 'circle', frameStyle: 'solid', font: f(1), ...caps(f(1)), ...pal(1) }
  ];
  return list.map((x) => ({ ...base, ...x }));
}
