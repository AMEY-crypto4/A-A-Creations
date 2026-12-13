// Turns a logo scene into SVG text for each variant: full colour, one colour (cut-outs through a mask, so it
// works on any background), reversed on dark, the 640 x 640 avatar and the favicon. All text is outlines.
import { escapeHtml } from '@aa/core';
import { contrast } from '../../../../packages/sitegen/src/theme.ts';
import { horizontalScene, monogramScene, stackedScene, wordmarkScene } from './layouts.ts';
import { badgeScene, squareScene } from './seal.ts';
import type { FontSet, Item, Scene } from './mark.ts';
import type { LogoSettings, LogoVariant } from './types.ts';

export function sceneFor(set: FontSet, s: LogoSettings, variant: LogoVariant, size = 640): Scene {
  if (variant === 'avatar') return squareScene(set, s, size, false);
  if (variant === 'favicon') return squareScene(set, s, size, true);
  const layout = !s.showIcon && (s.layout === 'horizontal' || s.layout === 'stacked') ? 'wordmark' : s.layout;
  if (layout === 'horizontal') return horizontalScene(set, s);
  if (layout === 'stacked') return stackedScene(set, s);
  if (layout === 'badge') return badgeScene(set, s);
  if (layout === 'monogram') return monogramScene(set, s);
  return wordmarkScene(set, s);
}

function colourFor(item: Item, s: LogoSettings, variant: LogoVariant): string {
  const c = s.colors;
  const accentOn = (bg: string) => (contrast(c.accent, bg) >= 1.8 ? c.accent : c.light);
  if (variant === 'mono') return c.ink;
  if (variant === 'avatar' || variant === 'favicon') {
    if (item.role === 'frame') return c.primary;
    return item.role === 'accent' ? accentOn(c.primary) : c.light;
  }
  if (variant === 'reversed') {
    if (item.role === 'frame') return item.mode === 'fill' ? c.accent : c.accent;
    if (item.onFrame && item.role !== 'accent') return c.dark;
    if (item.role === 'accent') return item.onFrame ? c.dark : c.accent;
    return c.light;
  }
  // Full colour
  if (item.role === 'frame') return item.mode === 'fill' ? c.primary : c.accent;
  if (item.onFrame) return item.role === 'accent' ? accentOn(c.primary) : c.light;
  if (item.role === 'tagline') return c.ink;
  if (item.role === 'accent') return c.accent;
  return c.primary;
}

function pathTag(item: Item, colour: string): string {
  const tr = item.transform ? ` transform="${item.transform}"` : '';
  if (item.mode === 'stroke') {
    return `<path d="${item.d}"${tr} fill="none" stroke="${colour}" stroke-width="${item.sw ?? 2}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return `<path d="${item.d}"${tr} fill="${colour}"/>`;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface RenderedLogo {
  svg: string;
  width: number;
  height: number;
}

/** idPrefix keeps mask ids unique when several logos share one HTML page (the brand guide). */
export function renderLogo(set: FontSet, s: LogoSettings, variant: LogoVariant, opts: { size?: number; idPrefix?: string } = {}): RenderedLogo {
  const scene = sceneFor(set, s, variant, opts.size);
  const w = r2(scene.w);
  const h = r2(scene.h);
  const parts: string[] = [];
  if (variant === 'reversed') parts.push(`<rect width="${w}" height="${h}" fill="${s.colors.dark}"/>`);
  const frames = scene.items.filter((i) => i.role === 'frame' && i.mode === 'fill');
  const cutouts = scene.items.filter((i) => i.onFrame);
  if (variant === 'mono' && frames.length && cutouts.length) {
    // One colour: what sits on a solid frame is cut out of it, so the paper shows through.
    const id = `${opts.idPrefix ?? 'logo'}-cut`;
    parts.push(`<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">`);
    parts.push(...frames.map((f) => pathTag(f, '#fff')), ...cutouts.map((cItem) => pathTag(cItem, '#000')));
    parts.push('</mask></defs>');
    parts.push(`<g mask="url(#${id})">${frames.map((f) => pathTag(f, s.colors.ink)).join('')}</g>`);
    for (const item of scene.items) if (!frames.includes(item) && !cutouts.includes(item)) parts.push(pathTag(item, s.colors.ink));
  } else {
    for (const item of scene.items) parts.push(pathTag(item, colourFor(item, s, variant)));
  }
  const title = escapeHtml(s.name);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}"><title>${title}</title>${parts.join('')}</svg>`;
  return { svg, width: w, height: h };
}

/** Every variant at once (the brand kit). */
export function renderAll(set: FontSet, s: LogoSettings, idPrefix = 'logo'): Record<LogoVariant, RenderedLogo> {
  return {
    full: renderLogo(set, s, 'full', { idPrefix: `${idPrefix}-full` }),
    mono: renderLogo(set, s, 'mono', { idPrefix: `${idPrefix}-mono` }),
    reversed: renderLogo(set, s, 'reversed', { idPrefix: `${idPrefix}-rev` }),
    avatar: renderLogo(set, s, 'avatar', { size: 640, idPrefix: `${idPrefix}-avatar` }),
    favicon: renderLogo(set, s, 'favicon', { size: 512, idPrefix: `${idPrefix}-fav` })
  };
}
