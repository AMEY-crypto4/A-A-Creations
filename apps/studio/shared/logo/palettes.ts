// Industry palettes and WCAG contrast checks for logos. Colour maths comes from @aa/sitegen's theme (imported by
// path so the browser bundle does not pull in the generator's file-system code).
import { buildPalette, contrast, ensureContrast } from '../../../../packages/sitegen/src/theme.ts';
import type { Palette } from '../../../../packages/sitegen/src/theme.ts';
import type { LogoColors } from './types.ts';

export interface NamedPalette {
  id: string;
  label: string;
  colors: LogoColors;
}

const p = (id: string, label: string, primary: string, accent: string, ink: string, light: string, dark: string): NamedPalette => ({
  id,
  label,
  colors: { primary, accent, ink, light, dark }
});

/** Two or three palettes per industry. Jewellers: maroon, gold, ivory. Clinics: teal, blue, white. Shops: bright. */
export const INDUSTRY_PALETTES: Record<string, NamedPalette[]> = {
  jewellers: [
    p('jw-maroon', 'Maroon, gold and ivory', '#5e1a2e', '#b08a3e', '#2b1a14', '#fbf6ec', '#2a0d16'),
    p('jw-emerald', 'Emerald and gold', '#0f4c3a', '#b08a3e', '#16241e', '#fbf8ef', '#0b2a21'),
    p('jw-ink', 'Ink and champagne', '#262338', '#a8874f', '#1b1a24', '#fbf9f4', '#15131f')
  ],
  clinics: [
    p('cl-teal', 'Teal and mint', '#0f766e', '#2a9d8f', '#13302d', '#ffffff', '#0b3b37'),
    p('cl-blue', 'Trust blue', '#1d4e89', '#2f8fb0', '#152238', '#ffffff', '#0f2747'),
    p('cl-green', 'Calm green', '#2f6b4f', '#5d9c3b', '#17271f', '#ffffff', '#163526')
  ],
  shops: [
    p('sh-blue', 'Bright blue and sunshine', '#1d4ed8', '#f59f00', '#111827', '#ffffff', '#0f1f4d'),
    p('sh-tomato', 'Tomato and leaf', '#c2410c', '#15803d', '#1f1a17', '#ffffff', '#3a1607'),
    p('sh-berry', 'Berry and lime', '#9d174d', '#65a30d', '#1f1420', '#ffffff', '#3b0a20')
  ],
  restaurants: [
    p('rs-chilli', 'Chilli and turmeric', '#9c2a1a', '#d9962b', '#2b1a14', '#fffaf2', '#3a1009'),
    p('rs-olive', 'Olive and saffron', '#4d5b23', '#e08a1e', '#1f2312', '#fffaf2', '#22280f')
  ],
  salons: [
    p('sa-plum', 'Plum and rose gold', '#6d2f5a', '#c48a6a', '#2a1824', '#fdf8f6', '#2c1225'),
    p('sa-sage', 'Sage and sand', '#4f6f5f', '#c2a27a', '#1d2622', '#fbfaf6', '#1f2e27')
  ],
  'home-services': [p('hs-navy', 'Navy and orange', '#1e3a5f', '#e8790c', '#121c2b', '#ffffff', '#0e1d31')],
  'professional-services': [
    p('ps-navy', 'Navy and brass', '#1e3a5f', '#a5834d', '#121c2b', '#ffffff', '#0e1d31'),
    p('ps-graphite', 'Graphite and teal', '#2d3340', '#2a8c82', '#15181f', '#ffffff', '#14171d')
  ],
  education: [p('ed-indigo', 'Indigo and orange', '#3b5bdb', '#f08c00', '#141a33', '#ffffff', '#141d4d')],
  other: [p('ot-cobalt', 'Cobalt and amber', '#2f4bd8', '#e0a526', '#14161f', '#ffffff', '#111a4d')]
};

export function palettesFor(industry: string): NamedPalette[] {
  return INDUSTRY_PALETTES[industry] ?? (INDUSTRY_PALETTES.other as NamedPalette[]);
}

export function findPalette(id: string): NamedPalette | undefined {
  for (const list of Object.values(INDUSTRY_PALETTES)) for (const x of list) if (x.id === id) return x;
  return undefined;
}

export interface ContrastCheck {
  id: string;
  label: string;
  ratio: number;
  target: number;
  pass: boolean;
}

/** The pairs a logo actually uses, with the WCAG target for each (4.5:1 for text, 3:1 for graphics). */
export function contrastChecks(c: LogoColors): ContrastCheck[] {
  const rows: Array<[string, string, string, string, number]> = [
    ['name', 'Name on the light background', c.primary, c.light, 4.5],
    ['tagline', 'Tagline on the light background', c.ink, c.light, 4.5],
    ['mark', 'Icon on a solid frame', c.light, c.primary, 3],
    ['accent', 'Accent details on the light background', c.accent, c.light, 3],
    ['reversed', 'Name on the dark background (reversed)', c.light, c.dark, 4.5],
    ['accent-dark', 'Accent on the dark background', c.accent, c.dark, 3]
  ];
  return rows.map(([id, label, fg, bg, target]) => {
    const ratio = Math.round(contrast(fg, bg) * 100) / 100;
    return { id, label, ratio, target, pass: ratio >= target };
  });
}

/** Moves the failing colours just far enough to pass (keeps the light and dark grounds as chosen). */
export function fixContrast(c: LogoColors): LogoColors {
  const primary = ensureContrast(c.primary, [c.light], 4.5, 'darken');
  const ink = ensureContrast(c.ink, [c.light], 7, 'darken');
  const accent = contrast(c.accent, c.light) >= 3 ? c.accent : ensureContrast(c.accent, [c.light], 3, 'darken');
  const dark = contrast(c.light, c.dark) >= 4.5 ? c.dark : ensureContrast(c.dark, [c.light], 4.5, 'darken');
  return { ...c, primary, ink, accent, dark };
}

/** Website colours the site generator would use for these brand colours (buttons, links, deep bands). */
export function websitePalette(c: LogoColors): Palette {
  return buildPalette(c.primary, c.accent, 'modern');
}

export function hexToRgbText(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}
