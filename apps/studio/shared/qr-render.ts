// QR code drawing: module matrix -> SVG (colours, quiet zone, optional centre logo and caption band), plus
// printable sheets (A4 table tent, A6 card). Captions are outlines from the logo fonts, so files print the
// same everywhere. The matrix comes from the `qrcode` package (QRCode.create).
import { contrast } from '../../../packages/sitegen/src/theme.ts';
import { fontOf } from './logo/mark.ts';
import type { FontSet } from './logo/mark.ts';
import { layoutText, runPath, fitRun } from './logo/text.ts';

export interface QrMatrix {
  size: number;
  isDark: (x: number, y: number) => boolean;
}

export const QR_LEVELS = ['L', 'M', 'Q', 'H'] as const;
export type QrLevel = (typeof QR_LEVELS)[number];

export interface QrLook {
  fg: string;
  bg: string;
  /** Quiet zone in modules (the spec asks for 4; 2 is the least most phones read). */
  quiet: number;
  caption: string;
  /** Square mark SVG (from a brand kit) drawn in the middle. */
  logoSvg?: string | undefined;
}

/** Dark modules on a lighter background with at least 4.5:1 contrast. Inverted codes fail on many phones. */
export function qrColoursCheck(fg: string, bg: string): { ok: boolean; ratio: number; message: string } {
  const ratio = Math.round(contrast(fg, bg) * 100) / 100;
  const darkOnLight = contrast(fg, '#000000') < contrast(bg, '#000000');
  if (!darkOnLight) return { ok: false, ratio, message: 'Use a dark colour for the code and a light background: light-on-dark codes fail on many phones.' };
  if (ratio < 4.5) return { ok: false, ratio, message: `Contrast ${ratio}:1 is too low to scan reliably. Aim for at least 4.5:1.` };
  return { ok: true, ratio, message: `Contrast ${ratio}:1` };
}

/** Rows of dark modules as one path (runs merged), in module units offset by q. */
export function modulesPath(m: QrMatrix, q: number, skip?: (x: number, y: number) => boolean): string {
  let d = '';
  for (let y = 0; y < m.size; y++) {
    let x = 0;
    while (x < m.size) {
      if (!m.isDark(x, y) || skip?.(x, y)) {
        x++;
        continue;
      }
      let end = x;
      while (end < m.size && m.isDark(end, y) && !skip?.(end, y)) end++;
      d += `M${x + q} ${y + q}h${end - x}v1h${x - end}z`;
      x = end;
    }
  }
  return d;
}

/** Re-opens one of our own SVG documents as a nested <svg> placed at x, y with the given size. */
export function nestSvg(svg: string, x: number, y: number, size: number): string {
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 100 100';
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[\s\S]*?<\/title>/, '');
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${vb}">${inner}</svg>`;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The QR code as an SVG document `px` wide. With a caption the image is taller (band below the code). */
export function qrSvg(m: QrMatrix, look: QrLook, set: FontSet | null, px: number): { svg: string; width: number; height: number } {
  const q = look.quiet;
  const side = m.size + q * 2;
  const logo = look.logoSvg ? Math.round(m.size * 0.22) : 0;
  const lo = (m.size - logo) / 2;
  const inLogo = (x: number, y: number) => logo > 0 && x >= lo - 1 && x < lo + logo + 1 && y >= lo - 1 && y < lo + logo + 1;
  const band = look.caption && set ? side * 0.17 : 0;
  const h = side + band;
  const parts = [`<rect width="${side}" height="${r2(h)}" fill="${look.bg}"/>`, `<path d="${modulesPath(m, q, inLogo)}" fill="${look.fg}"/>`];
  if (logo) parts.push(nestSvg(look.logoSvg as string, lo + q, lo + q, logo));
  if (band && set) {
    parts.push(`<rect x="0" y="${side}" width="${side}" height="${r2(band)}" fill="${look.fg}"/>`);
    const font = fontOf(set, 'inter-semibold');
    const run = fitRun((size) => layoutText(font, set.kerning[font.family], look.caption, size, 20), band * 0.5, side * 0.88, band * 0.2);
    parts.push(`<path d="${runPath(run, (side - run.width) / 2, side + band / 2 + run.capHeight / 2 - band * 0.04)}" fill="${look.bg}"/>`);
  }
  const height = Math.round((px * h) / side);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${r2(h)}" width="${px}" height="${height}" shape-rendering="crispEdges">${parts.join('')}</svg>`;
  return { svg, width: px, height };
}

export interface SheetText {
  title: string;
  caption: string;
  footer: string;
}

function panel(set: FontSet, qr: string, t: SheetText, w: number, h: number, fg: string): string {
  const font = fontOf(set, 'inter-semibold');
  const light = fontOf(set, 'inter-light');
  const kern = (f: typeof font) => set.kerning[f.family];
  const title = fitRun((size) => layoutText(font, kern(font), t.title, size, 0), h * 0.075, w * 0.86, h * 0.03);
  const qs = Math.min(w * 0.62, h * 0.58);
  const cap = fitRun((size) => layoutText(font, kern(font), t.caption, size, 10), h * 0.05, w * 0.86, h * 0.025);
  const foot = fitRun((size) => layoutText(light, kern(light), t.footer, size, 20), h * 0.032, w * 0.86, h * 0.018);
  const yTitle = h * 0.15;
  const yQr = h * 0.21;
  return [
    t.title ? `<path d="${runPath(title, (w - title.width) / 2, yTitle)}" fill="${fg}"/>` : '',
    nestSvg(qr, (w - qs) / 2, yQr, qs),
    t.caption ? `<path d="${runPath(cap, (w - cap.width) / 2, yQr + qs + h * 0.09)}" fill="${fg}"/>` : '',
    t.footer ? `<path d="${runPath(foot, (w - foot.width) / 2, h * 0.93)}" fill="${fg}"/>` : ''
  ].join('');
}

/** A4 portrait, folded across the middle into a table tent: the top half is upside down so both faces read. */
export function tableTentSvg(set: FontSet, qr: string, t: SheetText, fg = '#14161f'): string {
  const w = 210;
  const h = 148.5;
  const face = panel(set, qr, t, w, h, fg);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><rect width="210" height="297" fill="#ffffff"/><g transform="rotate(180 105 74.25)">${face}</g><g transform="translate(0 148.5)">${face}</g><path d="M6 148.5H204" stroke="#9aa0aa" stroke-width="0.3" stroke-dasharray="2 2"/></svg>`;
}

/** A6 portrait card (105 x 148 mm) for a counter or a frame. */
export function cardSvg(set: FontSet, qr: string, t: SheetText, fg = '#14161f'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="105mm" height="148mm" viewBox="0 0 105 148"><rect width="105" height="148" fill="#ffffff"/><rect x="3" y="3" width="99" height="142" rx="4" fill="none" stroke="${fg}" stroke-width="0.6"/>${panel(set, qr, t, 105, 148, fg)}</svg>`;
}
