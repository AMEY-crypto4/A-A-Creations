// Browser-side exports: the logo fonts (loaded on demand, ~300 KB), SVG -> PNG through a canvas, and the brand
// kit zip (fflate). The SVGs only contain outlines, so the canvas renders them exactly.
import { strToU8, zipSync } from 'fflate';
import type { Zippable } from 'fflate';
import { slugify } from '@aa/core';
import type { FontSet } from '../../../shared/logo/mark.ts';
import { renderAll, renderLogo } from '../../../shared/logo/render.ts';
import { brandGuideHtml, coloursText, readmeText } from '../../../shared/logo/kit.ts';
import type { LogoSettings } from '../../../shared/logo/types.ts';

let fontSet: Promise<FontSet> | null = null;

export function loadFontSet(): Promise<FontSet> {
  fontSet ??= import('../../../shared/logo/font-data.ts').then((m) => ({ fonts: m.LOGO_FONTS, kerning: m.LOGO_KERNING }));
  return fontSet;
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Renders an SVG to PNG at the given pixel width (height follows the aspect ratio). */
export async function svgToPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw images.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the PNG.'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function fileBase(s: LogoSettings): string {
  return slugify(s.name) || 'logo';
}

async function pngBytes(svg: string, w: number, h: number): Promise<Uint8Array> {
  return new Uint8Array(await (await svgToPng(svg, w, h)).arrayBuffer());
}

/** Wide logos at about 2000 px across: sharp for print and documents. */
function scaleTo(width: number, height: number, target = 2000): [number, number] {
  const k = target / width;
  return [Math.round(width * k), Math.round(height * k)];
}

export function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The brand kit: every variant as SVG and PNG, favicons, colours, a one-page guide and a README. */
export async function buildKitZip(set: FontSet, s: LogoSettings): Promise<Blob> {
  const base = fileBase(s);
  const all = renderAll(set, s, base);
  const files: Zippable = {};
  const add = (path: string, data: Uint8Array) => {
    files[path] = data;
  };
  for (const [variant, suffix] of [['full', 'full-colour'], ['mono', 'one-colour'], ['reversed', 'reversed']] as const) {
    const r = all[variant];
    add(`logo/${base}-${suffix}.svg`, strToU8(r.svg));
    add(`logo/${base}-${suffix}.png`, await pngBytes(r.svg, ...scaleTo(r.width, r.height)));
  }
  add(`social/${base}-avatar-640.svg`, strToU8(all.avatar.svg));
  add(`social/${base}-avatar-640.png`, await pngBytes(all.avatar.svg, 640, 640));
  add('favicon/favicon.svg', strToU8(all.favicon.svg));
  for (const size of [32, 180, 512]) {
    const svg = renderLogo(set, s, 'favicon', { size: 512, idPrefix: `fav${size}` }).svg;
    add(`favicon/favicon-${size}.png`, await pngBytes(svg, size, size));
  }
  const date = todayLocal();
  add('colours.txt', strToU8(coloursText(s)));
  add('brand-guide.html', strToU8(brandGuideHtml(set, s, date)));
  add('README.txt', strToU8(readmeText(set, s, date)));
  const zipped = zipSync({ [`${base}-brand-kit`]: files }, { level: 6 });
  return new Blob([zipped as BlobPart], { type: 'application/zip' });
}
