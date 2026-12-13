// Text to outlines: lays out a string with the logo fonts' glyph paths (with kerning and letter spacing) and
// writes absolute SVG path data, straight or around a circle (for round seals). No <text> ever reaches an SVG.
import type { LogoFont } from './types.ts';

type Cmd = { c: string; p: number[] };

const parsed = new Map<string, Cmd[]>();

function parseGlyph(key: string, d: string): Cmd[] {
  const hit = parsed.get(key);
  if (hit) return hit;
  const cmds: Cmd[] = [];
  for (const tok of d.match(/[MLQZ]|-?\d+(?:\.\d+)?/g) ?? []) {
    if (/[MLQZ]/.test(tok)) cmds.push({ c: tok, p: [] });
    else cmds[cmds.length - 1]?.p.push(Number(tok));
  }
  parsed.set(key, cmds);
  return cmds;
}

export function fmt(n: number): string {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? '0' : String(v);
}

export interface PlacedGlyph {
  x: number;
  /** Advance without letter spacing (used to centre glyphs on an arc). */
  adv: number;
  cmds: Cmd[];
}

export interface TextRun {
  width: number;
  size: number;
  capHeight: number;
  xHeight: number;
  glyphs: PlacedGlyph[];
}

/** Characters the font cannot draw (the UI asks the owner to remove them). */
export function missingChars(font: LogoFont, text: string): string[] {
  return [...new Set([...text].filter((ch) => !font.glyphs[ch]))];
}

export function layoutText(font: LogoFont, kerning: Record<string, number> | undefined, text: string, size: number, tracking: number): TextRun {
  const s = size / 1000;
  const space = (tracking / 1000) * size;
  const glyphs: PlacedGlyph[] = [];
  let x = 0;
  let prev = '';
  let width = 0;
  for (const ch of text) {
    const g = font.glyphs[ch];
    if (!g) continue;
    if (prev) x += ((kerning?.[prev + ch] ?? 0) * s) + space;
    glyphs.push({ x, adv: g[0] * s, cmds: parseGlyph(`${font.id}:${ch}`, g[1]) });
    width = x + g[0] * s;
    x += g[0] * s;
    prev = ch;
  }
  return { width, size, capHeight: (font.capHeight * size) / 1000, xHeight: (font.xHeight * size) / 1000, glyphs };
}

function emit(run: TextRun, map: (gi: number, x: number, y: number) => [number, number]): string {
  const s = run.size / 1000;
  let d = '';
  run.glyphs.forEach((g, gi) => {
    for (const cmd of g.cmds) {
      d += cmd.c;
      const out: string[] = [];
      for (let i = 0; i + 1 < cmd.p.length; i += 2) {
        const [X, Y] = map(gi, (cmd.p[i] as number) * s, (cmd.p[i + 1] as number) * s);
        out.push(fmt(X), fmt(Y));
      }
      d += out.join(' ');
    }
  });
  return d;
}

/** Straight text with the baseline at (ox, oy). */
export function runPath(run: TextRun, ox: number, oy: number): string {
  return emit(run, (gi, x, y) => [ox + (run.glyphs[gi] as PlacedGlyph).x + x, oy - y]);
}

/**
 * Text around a circle centred on (cx, cy). 'top' reads clockwise over the top with letters pointing out;
 * 'bottom' reads left to right along the bottom with letters pointing in. r is the baseline radius.
 */
export function runArcPath(run: TextRun, cx: number, cy: number, r: number, side: 'top' | 'bottom'): string {
  const half = run.width / 2 / r;
  return emit(run, (gi, x, y) => {
    const g = run.glyphs[gi] as PlacedGlyph;
    const mid = g.x + g.adv / 2;
    const lx = x - g.adv / 2;
    const ly = -y;
    const a = side === 'top' ? -half + mid / r : half - mid / r;
    const py = side === 'top' ? ly - r : ly + r;
    return [cx + lx * Math.cos(a) - py * Math.sin(a), cy + lx * Math.sin(a) + py * Math.cos(a)];
  });
}

/** Arc length available is limited: shrinks the size until the run fits in maxWidth. */
export function fitRun(make: (size: number) => TextRun, size: number, maxWidth: number, minSize: number): TextRun {
  let run = make(size);
  if (run.width <= maxWidth) return run;
  const scaled = Math.max(minSize, (size * maxWidth) / run.width);
  run = make(scaled);
  return run;
}
