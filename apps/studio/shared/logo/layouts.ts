// Logo layouts: geometry for the lockups (wordmark, icon left, icon above, round seal, icon only) and the square
// avatar / favicon. Units: the name is set at 100 units; the SVG viewBox fits the content plus padding.
import { buildMark, fontOf } from './mark.ts';
import type { FontSet, Item, Scene } from './mark.ts';
import { fitRun, layoutText, runArcPath, runPath } from './text.ts';
import type { TextRun } from './text.ts';
import type { LogoSettings } from './types.ts';

const NAME = 100;

function nameText(s: LogoSettings): string {
  return s.textCase === 'upper' ? s.name.toUpperCase() : s.name;
}

function nameRun(set: FontSet, s: LogoSettings, size = NAME, minTracking = -50): TextRun {
  const f = fontOf(set, s.font);
  return layoutText(f, set.kerning[f.family], nameText(s), size, Math.max(minTracking, s.tracking));
}

function taglineRun(set: FontSet, s: LogoSettings, size: number): TextRun | null {
  if (!s.tagline.trim()) return null;
  const f = fontOf(set, s.taglineFont);
  const upper = s.textCase === 'upper';
  return layoutText(f, set.kerning[f.family], upper ? s.tagline.toUpperCase() : s.tagline, size, upper ? 180 : 20);
}

const hasDescender = (s: LogoSettings) => s.textCase !== 'upper' && /[gjpqy,]/.test(s.name);

/** Ornament between the name and the tagline, centred on cx, vertical centre y. Returns items and height. */
function ornament(s: LogoSettings, cx: number, y: number, width: number): Item[] {
  const half = width / 2;
  if (s.ornament === 'line') return [{ d: `M${cx - half} ${y}H${cx + half}`, role: 'accent', mode: 'stroke', sw: 2.4 }];
  if (s.ornament === 'diamond') {
    const r = 7;
    return [
      { d: `M${cx - half} ${y}H${cx - r * 2.2}M${cx + r * 2.2} ${y}H${cx + half}`, role: 'accent', mode: 'stroke', sw: 2 },
      { d: `M${cx} ${y - r}L${cx + r} ${y}L${cx} ${y + r}L${cx - r} ${y}Z`, role: 'accent', mode: 'fill' }
    ];
  }
  if (s.ornament === 'dots') {
    const dot = (x: number) => `M${x - 3.2} ${y}A3.2 3.2 0 1 1 ${x + 3.2} ${y}A3.2 3.2 0 1 1 ${x - 3.2} ${y}Z`;
    return [{ d: dot(cx - 16) + dot(cx) + dot(cx + 16), role: 'accent', mode: 'fill' }];
  }
  return [];
}

/** Name, ornament and tagline centred on cx with the name's cap top at y. Returns items and the bottom edge. */
function centredText(set: FontSet, s: LogoSettings, cx: number, top: number): { items: Item[]; bottom: number; width: number } {
  const name = nameRun(set, s);
  const items: Item[] = [{ d: runPath(name, cx - name.width / 2, top + name.capHeight), role: 'name', mode: 'fill' }];
  let y = top + name.capHeight + (hasDescender(s) ? 24 : 0);
  let width = name.width;
  if (s.ornament !== 'none') {
    y += 26;
    const w = Math.min(Math.max(name.width * 0.5, 90), 300);
    items.push(...ornament(s, cx, y, w));
    width = Math.max(width, w);
  }
  const tag = taglineRun(set, s, s.textCase === 'upper' ? 24 : 28);
  if (tag) {
    y += s.ornament !== 'none' ? 18 : 30;
    items.push({ d: runPath(tag, cx - tag.width / 2, y + tag.capHeight), role: 'tagline', mode: 'fill' });
    y += tag.capHeight + 6;
    width = Math.max(width, tag.width);
  }
  return { items, bottom: y, width };
}

const PAD = 28;

export function wordmarkScene(set: FontSet, s: LogoSettings): Scene {
  const probe = centredText(set, s, 0, 0);
  const w = probe.width + PAD * 2;
  const block = centredText(set, s, w / 2, PAD);
  return { w, h: block.bottom + PAD, items: block.items };
}

export function stackedScene(set: FontSet, s: LogoSettings): Scene {
  const name = nameRun(set, s);
  const m = name.capHeight * 2.3;
  const probe = centredText(set, s, 0, 0);
  const w = Math.max(m, probe.width) + PAD * 2;
  const items = buildMark(set, s, (w - m) / 2, PAD, m);
  const block = centredText(set, s, w / 2, PAD + m + name.capHeight * 0.55);
  return { w, h: block.bottom + PAD, items: [...items, ...block.items] };
}

export function horizontalScene(set: FontSet, s: LogoSettings): Scene {
  const name = nameRun(set, s);
  const tag = taglineRun(set, s, s.textCase === 'upper' ? 24 : 28);
  const tagGap = 26;
  const blockH = name.capHeight + (tag ? tagGap + tag.capHeight : 0);
  const m = Math.max(blockH * 1.45, name.capHeight * 1.85);
  const divider = s.ornament !== 'none';
  const gap = m * (divider ? 0.5 : 0.3);
  const x0 = PAD + m + gap;
  const top = PAD + (m - blockH) / 2;
  const items = buildMark(set, s, PAD, PAD, m, { fill: 0.94 });
  if (divider) items.push({ d: `M${PAD + m + gap / 2} ${PAD + m * 0.12}V${PAD + m * 0.88}`, role: 'accent', mode: 'stroke', sw: 2.4 });
  items.push({ d: runPath(name, x0, top + name.capHeight), role: 'name', mode: 'fill' });
  if (tag) items.push({ d: runPath(tag, x0 + 2, top + name.capHeight + tagGap + tag.capHeight), role: 'tagline', mode: 'fill' });
  const w = x0 + Math.max(name.width, tag?.width ?? 0) + PAD;
  const h = PAD * 2 + Math.max(m, blockH + (hasDescender(s) ? 24 : 0));
  return { w, h, items };
}

export function monogramScene(set: FontSet, s: LogoSettings): Scene {
  const m = 300;
  return { w: m + PAD * 2, h: m + PAD * 2, items: buildMark(set, s, PAD, PAD, m) };
}
