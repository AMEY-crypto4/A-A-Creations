// Colour checks for the palette picker: the generator's own palette (buildPalette) plus the contrast of each
// text/background pair the site uses, and a note when a brand colour had to be adjusted to reach WCAG AA.
import { buildPalette, contrast } from '@aa/sitegen';
import { isHexColour } from '@aa/core';

export const STYLE_IDS = ['classic', 'modern', 'warm'] as const;
export type StyleId = (typeof STYLE_IDS)[number];

export interface ContrastCheck {
  label: string;
  fg: string;
  bg: string;
  ratio: number;
  ok: boolean;
  note: string;
}

export function paletteReport(primary: string, accent: string, style: StyleId) {
  const p = buildPalette(primary, accent, style);
  const r = (a: string, b: string) => Math.round(contrast(a, b) * 100) / 100;
  const pair = (label: string, fg: string, bg: string, note = ''): ContrastCheck => ({ label, fg, bg, ratio: r(fg, bg), ok: contrast(fg, bg) >= 4.5, note });
  const checks: ContrastCheck[] = [
    pair(
      'Button text',
      p.onPrimary,
      p.primary,
      p.primary !== p.primaryRaw ? `Your main colour is too light for button text, so buttons use ${p.primary} (a darker shade).` : ''
    ),
    pair(
      'Links and headings on the page',
      p.primaryInk,
      p.paper,
      p.primaryInk !== p.primaryRaw ? `Text in your main colour would be hard to read, so it uses ${p.primaryInk}.` : ''
    ),
    pair('Body text', p.ink, p.paper),
    pair('Hero and footer text', p.onDeep, p.deep),
    pair(
      'Accent on the dark band',
      p.accentOnDeep,
      p.deep,
      p.accentOnDeep !== p.accentRaw ? `The accent is adjusted to ${p.accentOnDeep} on dark backgrounds.` : ''
    ),
    pair('Accent buttons', p.onAccent, p.accent, p.accent !== p.accentRaw ? `Accent buttons use ${p.accent} so their text stays readable.` : '')
  ];
  const warnings: string[] = [];
  if (!isHexColour(primary)) warnings.push('The main colour is not a hex colour like #6b1d2f, so a default blue is used.');
  if (!isHexColour(accent)) warnings.push('The accent is not a hex colour like #b8913a, so a default gold is used.');
  if (isHexColour(primary) && isHexColour(accent) && contrast(p.primaryRaw, p.accentRaw) < 1.4) {
    warnings.push('Main and accent colours are very close; pick an accent that stands apart.');
  }
  for (const c of checks) if (c.note) warnings.push(c.note);
  return {
    palette: {
      primary: p.primary,
      onPrimary: p.onPrimary,
      primaryInk: p.primaryInk,
      primarySoft: p.primarySoft,
      accent: p.accent,
      onAccent: p.onAccent,
      deep: p.deep,
      onDeep: p.onDeep,
      accentOnDeep: p.accentOnDeep,
      paper: p.paper,
      ink: p.ink
    },
    checks,
    warnings
  };
}
