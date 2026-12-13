// Scene items (geometry with colour roles) and the mark builder: an icon or initials, with or without a frame.
import { FRAMES, ICONS, STROKE } from './icons.ts';
import { layoutText, runPath } from './text.ts';
import { BOLDER_FONT } from './types.ts';
import type { LogoFont, LogoFontId, LogoSettings } from './types.ts';

export type Role = 'name' | 'tagline' | 'frame' | 'symbol' | 'accent' | 'ring';

export interface Item {
  d: string;
  role: Role;
  mode: 'fill' | 'stroke';
  sw?: number;
  transform?: string;
  /** Sits on a solid frame: light in colour, cut out in one colour. */
  onFrame?: boolean;
}

export interface Scene {
  w: number;
  h: number;
  items: Item[];
}

export interface FontSet {
  fonts: LogoFont[];
  kerning: Record<string, Record<string, number>>;
}

export function fontOf(set: FontSet, id: LogoFontId): LogoFont {
  const f = set.fonts.find((x) => x.id === id) ?? set.fonts[0];
  if (!f) throw new Error('No logo fonts loaded.');
  return f;
}

const STOP = new Set(['and', 'the', 'of', 'dr', 'dr.', 'mr', 'mrs', 'ms', 'shri', 'shree', 'sri', 'pvt', 'ltd', 'llp', 'co', 'co.']);

/** "Ratnam Jewellers" -> "RJ"; "Mehta" -> "M"; skips titles and small words. */
export function autoInitials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9& ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && w !== '&' && !STOP.has(w.toLowerCase()));
  if (!words.length) return (name.trim()[0] ?? 'A').toUpperCase();
  if (words.length === 1) return (words[0] as string)[0]!.toUpperCase();
  return ((words[0] as string)[0]! + (words[1] as string)[0]!).toUpperCase();
}

export function initialsOf(s: LogoSettings): string {
  return (s.initials.trim() || autoInitials(s.name)).toUpperCase();
}

const t = (x: number, y: number, k: number) => `translate(${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}) scale(${Math.round(k * 10000) / 10000})`;

export interface MarkOpts {
  /** Ignore the settings' frame (avatars, favicons, the centre of a seal). */
  frameless?: boolean;
  /** Use the heavier sibling font for initials (small sizes). */
  bold?: boolean;
  /** Items sit on a solid background drawn elsewhere (seal disc). */
  onSolid?: boolean;
  /** Share of the box the icon fills when frameless (default 0.8). */
  fill?: number;
}

/** The icon (or initials) in a size x size box at (x, y). */
export function buildMark(set: FontSet, s: LogoSettings, x: number, y: number, size: number, opts: MarkOpts = {}): Item[] {
  const items: Item[] = [];
  const frame = opts.frameless || s.frame === 'none' ? null : FRAMES[s.frame];
  const solid = !!frame && s.frameStyle === 'solid';
  const onFrame = solid || !!opts.onSolid;
  if (frame) {
    items.push({ d: frame.d, transform: t(x, y, size / 100), role: 'frame', mode: solid ? 'fill' : 'stroke', sw: 3 });
  }
  const inner = size * (frame ? frame.inner : (opts.fill ?? 0.8));
  const cx = x + size / 2;
  const cy = y + size * ((frame ? frame.cy : 50) / 100);
  const icon = s.showIcon ? s.icon : 'initials';
  if (icon === 'initials') {
    const fontId = opts.bold ? BOLDER_FONT[s.font] : s.font;
    const font = fontOf(set, fontId);
    const letters = initialsOf(s);
    const probe = layoutText(font, set.kerning[font.family], letters, 100, 30);
    const k = Math.min((inner * (letters.length > 1 ? 0.56 : 0.66)) / probe.capHeight, (inner * 0.94) / Math.max(1, probe.width));
    const run = layoutText(font, set.kerning[font.family], letters, 100 * k, 30);
    items.push({ d: runPath(run, cx - run.width / 2, cy + run.capHeight / 2), role: 'symbol', mode: 'fill', onFrame });
  } else {
    for (const part of ICONS[icon]) {
      items.push({ d: part.d, transform: t(cx - inner / 2, cy - inner / 2, inner / 100), role: part.role, mode: part.mode, sw: part.sw ?? STROKE, onFrame });
    }
  }
  return items;
}
