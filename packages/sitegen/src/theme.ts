// Theme maths, ported from the legacy generator (fixed neutrals, validated brand colours,
// dim/deep mixes) plus WCAG 2.2 AA contrast correction: every text colour the site uses is
// checked against the background it sits on and darkened or lightened until it passes.
import { isHexColour } from '@aa/core';

export type StyleId = 'classic' | 'modern' | 'warm';
export const STYLES: readonly StyleId[] = ['classic', 'modern', 'warm'];

interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** Mixes hex1 towards hex2 by weight (0 = hex1, 1 = hex2). */
export function mix(hex1: string, hex2: string, weight: number): string {
  const a = hexToRgb(hex1);
  const b = hexToRgb(hex2);
  return rgbToHex({ r: a.r + (b.r - a.r) * weight, g: a.g + (b.g - a.g) * weight, b: a.b + (b.b - a.b) * weight });
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two colours (1 to 21). */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Returns `fg` moved towards black (or white) just enough to reach `ratio` against every
 * background in `bgs`. Direction is picked from the backgrounds: dark text on light grounds.
 */
export function ensureContrast(fg: string, bgs: string[], ratio: number, direction?: 'darken' | 'lighten'): string {
  const passes = (c: string) => bgs.every((bg) => contrast(c, bg) >= ratio);
  if (passes(fg)) return fg;
  const avgBgLum = bgs.reduce((s, bg) => s + luminance(bg), 0) / Math.max(1, bgs.length);
  const dir = direction ?? (avgBgLum > 0.4 ? 'darken' : 'lighten');
  const target = dir === 'darken' ? '#000000' : '#ffffff';
  for (let t = 0.02; t <= 1.0001; t += 0.02) {
    const c = mix(fg, target, t);
    if (passes(c)) return c;
  }
  return target;
}

/** Whichever candidate text colour reads best on `bg`. */
export function bestText(bg: string, candidates: string[]): string {
  let best = candidates[0] ?? '#000000';
  for (const c of candidates) if (contrast(c, bg) > contrast(best, bg)) best = c;
  return best;
}

interface Neutrals {
  ink: string;
  inkSoft: string;
  paper: string;
  paper2: string;
  surface: string;
  line: string;
}

/** Fixed neutrals per style. Only the brand colours vary per client. */
const NEUTRALS: Record<StyleId, Neutrals> = {
  classic: { ink: '#1f1a17', inkSoft: '#5a514a', paper: '#fbf8f3', paper2: '#f3ede3', surface: '#ffffff', line: '#e6ddd0' },
  modern: { ink: '#101828', inkSoft: '#475467', paper: '#ffffff', paper2: '#f4f6f8', surface: '#ffffff', line: '#e3e8ef' },
  warm: { ink: '#2b2118', inkSoft: '#5e5045', paper: '#fffaf2', paper2: '#fbf0e0', surface: '#ffffff', line: '#efe2cf' }
};

const DEFAULT_PRIMARY = '#2f4bd8';
const DEFAULT_ACCENT = '#e0a526';
const WHITE = '#ffffff';

export interface Palette {
  style: StyleId;
  ink: string;
  inkSoft: string;
  paper: string;
  paper2: string;
  surface: string;
  line: string;
  /** Borders of inputs and controls: 3:1 against the page (WCAG 1.4.11). */
  lineStrong: string;
  /** The client's colour as given (used for decoration). */
  primaryRaw: string;
  accentRaw: string;
  /** Button background (primary, darkened if white text could not reach 4.5:1). */
  primary: string;
  onPrimary: string;
  /** Primary used as text on light backgrounds, 4.5:1. */
  primaryInk: string;
  primarySoft: string;
  /** Deep band background (hero, footer) and its text colours. */
  deep: string;
  onDeep: string;
  onDeepSoft: string;
  accentOnDeep: string;
  accent: string;
  onAccent: string;
  accentInk: string;
  accentSoft: string;
  focus: string;
}

export function buildPalette(primaryIn: string, accentIn: string, style: StyleId = 'modern'): Palette {
  const n = NEUTRALS[style];
  const primaryRaw = isHexColour(primaryIn) ? primaryIn.toLowerCase() : DEFAULT_PRIMARY;
  const accentRaw = isHexColour(accentIn) ? accentIn.toLowerCase() : DEFAULT_ACCENT;

  const primarySoft = mix(primaryRaw, n.paper, 0.9);
  const accentSoft = mix(accentRaw, n.paper, 0.86);
  const lightGrounds = [n.paper, n.paper2, n.surface, primarySoft, accentSoft];

  // Buttons: keep the brand colour if white or ink text reaches 4.5:1, else darken it for white text.
  let primary = primaryRaw;
  let onPrimary = bestText(primary, [WHITE, n.ink]);
  if (contrast(onPrimary, primary) < 4.5) {
    primary = ensureContrast(primaryRaw, [WHITE], 4.5, 'darken');
    onPrimary = WHITE;
  }

  let accent = accentRaw;
  let onAccent = bestText(accent, [n.ink, WHITE]);
  if (contrast(onAccent, accent) < 4.5) {
    accent = ensureContrast(accentRaw, [n.ink], 4.5, 'lighten');
    onAccent = n.ink;
  }

  const primaryInk = ensureContrast(primaryRaw, lightGrounds, 4.5, 'darken');
  const accentInk = ensureContrast(accentRaw, lightGrounds, 4.5, 'darken');

  // Deep band: a rich dark version of the primary, never lighter than ~luminance 0.06.
  let deep = mix(primaryRaw, '#000000', style === 'classic' ? 0.42 : 0.5);
  if (luminance(deep) > 0.06) deep = ensureContrast(deep, [WHITE], 9, 'darken');
  const onDeep = ensureContrast(mix(n.paper, WHITE, 0.5), [deep], 7, 'lighten');
  const onDeepSoft = ensureContrast(mix(n.paper, deep, 0.25), [deep], 4.5, 'lighten');
  const accentOnDeep = ensureContrast(accentRaw, [deep], 4.5, 'lighten');

  const lineStrong = ensureContrast(mix(n.line, n.ink, 0.35), [n.paper, n.surface, n.paper2], 3, 'darken');
  const focus = ensureContrast(primaryRaw, [n.paper, n.surface, n.paper2], 3, 'darken');

  return {
    style,
    ...n,
    lineStrong,
    primaryRaw,
    accentRaw,
    primary,
    onPrimary,
    primaryInk,
    primarySoft,
    deep,
    onDeep,
    onDeepSoft,
    accentOnDeep,
    accent,
    onAccent,
    accentInk,
    accentSoft,
    focus
  };
}

/** The palette as CSS custom properties for the generated stylesheet. */
export function paletteCss(p: Palette): string {
  const vars: Array<[string, string]> = [
    ['ink', p.ink],
    ['ink-soft', p.inkSoft],
    ['paper', p.paper],
    ['paper-2', p.paper2],
    ['surface', p.surface],
    ['line', p.line],
    ['line-strong', p.lineStrong],
    ['primary', p.primary],
    ['on-primary', p.onPrimary],
    ['primary-ink', p.primaryInk],
    ['primary-soft', p.primarySoft],
    ['primary-raw', p.primaryRaw],
    ['deep', p.deep],
    ['on-deep', p.onDeep],
    ['on-deep-soft', p.onDeepSoft],
    ['accent-on-deep', p.accentOnDeep],
    ['accent', p.accent],
    ['on-accent', p.onAccent],
    ['accent-ink', p.accentInk],
    ['accent-soft', p.accentSoft],
    ['accent-raw', p.accentRaw],
    ['focus', p.focus]
  ];
  return `:root{${vars.map(([k, v]) => `--${k}:${v}`).join(';')}}`;
}
