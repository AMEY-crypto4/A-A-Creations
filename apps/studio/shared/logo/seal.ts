// Round seal (name around the top, tagline around the bottom, icon in the middle) and the square avatar and
// favicon scenes.
import { buildMark, fontOf } from './mark.ts';
import type { FontSet, Item, Scene } from './mark.ts';
import { fitRun, layoutText, runArcPath } from './text.ts';
import type { LogoSettings } from './types.ts';

const D = 560;
const PAD = 20;

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}Z`;

export function badgeScene(set: FontSet, s: LogoSettings): Scene {
  const c = PAD + D / 2;
  const solid = s.frameStyle === 'solid';
  const rOuter = D / 2;
  const rInner = D / 2 - 96;
  const band = (rOuter - 14 + rInner) / 2;
  const items: Item[] = [];
  if (solid) items.push({ d: circle(c, c, rOuter), role: 'frame', mode: 'fill' });
  else items.push({ d: circle(c, c, rOuter - 6), role: 'ring', mode: 'stroke', sw: 10 });
  items.push({ d: circle(c, c, rInner), role: 'accent', mode: 'stroke', sw: 3, onFrame: solid });
  items.push({ d: circle(c, c, rOuter - 20), role: 'accent', mode: 'stroke', sw: 1.6, onFrame: solid });

  const font = fontOf(set, s.font);
  const kern = set.kerning[font.family];
  const name = s.name.toUpperCase();
  const track = Math.max(140, s.tracking);
  const top = fitRun((size) => layoutText(font, kern, name, size, track), 46, (band - 18) * ((150 * Math.PI) / 180), 18);
  items.push({ d: runArcPath(top, c, c, band - top.capHeight / 2, 'top'), role: 'name', mode: 'fill', onFrame: solid });

  const tagText = s.tagline.trim().toUpperCase();
  if (tagText) {
    const tf = fontOf(set, s.taglineFont);
    const tag = fitRun((size) => layoutText(tf, set.kerning[tf.family], tagText, size, 200), 30, (band + 12) * ((100 * Math.PI) / 180), 13);
    items.push({ d: runArcPath(tag, c, c, band + tag.capHeight / 2, 'bottom'), role: 'tagline', mode: 'fill', onFrame: solid });
  }
  // Small diamonds where the top and bottom texts meet.
  const r = 7;
  for (const x of [c - band, c + band]) {
    items.push({ d: `M${x} ${c - r}L${x + r} ${c}L${x} ${c + r}L${x - r} ${c}Z`, role: 'accent', mode: 'fill', onFrame: solid });
  }
  const m = rInner * 2 * 0.7;
  items.push(...buildMark(set, { ...s, showIcon: s.showIcon }, c - m / 2, c - m / 2, m, { frameless: true, onSolid: solid, fill: 0.86 }));
  return { w: D + PAD * 2, h: D + PAD * 2, items };
}

/** Square picture: the icon (or initials) on the brand colour. 640 for WhatsApp/Instagram, any size for favicons. */
export function squareScene(set: FontSet, s: LogoSettings, size: number, favicon: boolean): Scene {
  const items: Item[] = [{ d: `M0 0H${size}V${size}H0Z`, role: 'frame', mode: 'fill' }];
  // Profile pictures are cropped to a circle: keep the mark well inside it.
  const m = size * (favicon ? 0.8 : 0.62);
  items.push(...buildMark(set, s, (size - m) / 2, (size - m) / 2, m, { frameless: true, bold: true, onSolid: true, fill: favicon ? 0.9 : 0.8 }));
  return { w: size, h: size, items };
}
