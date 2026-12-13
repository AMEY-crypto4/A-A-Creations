// Brand kit documents: a one-page brand guide (HTML with the logos inline), colours.txt and README.txt. Pure
// string builders; every value from the settings is escaped. The zip itself is put together in the browser.
import { escapeHtml } from '@aa/core';
import { fontOf } from './mark.ts';
import type { FontSet } from './mark.ts';
import { contrastChecks, hexToRgbText, websitePalette } from './palettes.ts';
import { renderAll } from './render.ts';
import { LOGO_VARIANT_LABEL } from './types.ts';
import type { LogoColors, LogoSettings, LogoVariant } from './types.ts';

const ROLE: Record<keyof LogoColors, [string, string]> = {
  primary: ['Primary', 'The name, solid frames, the avatar background'],
  accent: ['Accent', 'Ornaments, outline frames and icon details'],
  ink: ['Ink', 'Tagline, body text and the one-colour logo'],
  light: ['Light', 'Background (paper) and marks on solid frames'],
  dark: ['Dark', 'Background of the reversed logo']
};

export function coloursText(s: LogoSettings): string {
  const rows = (Object.keys(ROLE) as Array<keyof LogoColors>).map((k) => `${ROLE[k][0].padEnd(8)} ${s.colors[k]}   RGB ${hexToRgbText(s.colors[k]).padEnd(13)} ${ROLE[k][1]}`);
  const w = websitePalette(s.colors);
  return [
    `${s.name} - brand colours`,
    '',
    ...rows,
    '',
    'Website colours (adjusted by the A&A site generator for 4.5:1 text contrast):',
    `Button           ${w.primary} with text ${w.onPrimary}`,
    `Brand-colour text ${w.primaryInk}`,
    `Deep band        ${w.deep} with text ${w.onDeep}`,
    `Accent button    ${w.accent} with text ${w.onAccent}`,
    ''
  ].join('\r\n');
}

export const KIT_FILES: Array<[string, string]> = [
  ['logo/*-full-colour.svg / .png', 'Main logo for light backgrounds (website header, letterhead, invoices).'],
  ['logo/*-one-colour.svg / .png', 'Single colour with cut-outs: stamps, engraving, embroidery, one-colour print.'],
  ['logo/*-reversed.svg / .png', 'For dark or busy backgrounds.'],
  ['social/*-avatar-640.png / .svg', 'WhatsApp Business and Instagram profile picture (640 x 640).'],
  ['favicon/favicon-32.png, -180.png, -512.png, favicon.svg', 'Browser tab icon, Apple touch icon (180) and app icon (512).'],
  ['colours.txt', 'Colour codes (hex and RGB).'],
  ['brand-guide.html', 'One-page guide: versions, colours, fonts, do and don’t.']
];

export function readmeText(set: FontSet, s: LogoSettings, date: string): string {
  const fonts = [...new Set([s.font, s.taglineFont])].map((id) => fontOf(set, id));
  return [
    `${s.name} - brand kit (${date})`,
    '',
    'What is inside:',
    ...KIT_FILES.map(([f, d]) => `- ${f}: ${d}`),
    '',
    'SVG files scale to any size (use them for print and signs). PNG files have a transparent background,',
    'except the reversed logo, the avatar and the favicons. The text in every logo is converted to outlines,',
    'so no font has to be installed to open or print these files.',
    '',
    'Fonts used:',
    ...fonts.map((f) => `- ${f.label} (${f.family}), ${f.licence}. Free for commercial use, including logos. ${f.source}`),
    '  Licence text: https://openfontlicense.org',
    '',
    'Made with A&A Studio.',
    ''
  ].join('\r\n');
}

const DO = [
  'Keep clear space around the logo at least the height of the capital letters.',
  'Use the reversed version on dark colours and photos, the one-colour version for stamps and engraving.',
  'Use the files in this kit: SVG for print and signs, PNG for documents and social media.',
  'Keep the horizontal logo at least 30 mm (or 120 px) wide; below that use the avatar or the icon.'
];
const DONT = [
  'Stretch, squash or rotate the logo.',
  'Change the colours outside this palette, or add shadows, outlines or gradients.',
  'Retype the name in another font.',
  'Place the full-colour logo on a busy photo or a low-contrast colour.'
];

export function brandGuideHtml(set: FontSet, s: LogoSettings, date: string): string {
  const e = escapeHtml;
  const all = renderAll(set, s, 'guide');
  const tiles = (['full', 'mono', 'reversed', 'avatar', 'favicon'] as LogoVariant[])
    .map((v) => `<figure class="tile${v === 'reversed' ? ' dark' : ''}"><div class="art">${all[v].svg}</div><figcaption>${e(LOGO_VARIANT_LABEL[v])}</figcaption></figure>`)
    .join('');
  const swatches = (Object.keys(ROLE) as Array<keyof LogoColors>)
    .map((k) => `<li><span class="sw" style="background:${e(s.colors[k])}"></span><strong>${e(ROLE[k][0])}</strong><code>${e(s.colors[k])}</code><code>RGB ${e(hexToRgbText(s.colors[k]))}</code><span>${e(ROLE[k][1])}</span></li>`)
    .join('');
  const checks = contrastChecks(s.colors)
    .map((c) => `<li>${e(c.label)}: <strong>${c.ratio}:1</strong> ${c.pass ? 'meets' : 'below'} ${c.target}:1</li>`)
    .join('');
  const fonts = [...new Set([s.font, s.taglineFont])]
    .map((id) => fontOf(set, id))
    .map((f) => `<li><strong>${e(f.label)}</strong> (${e(f.family)}) - ${e(f.licence)}, free for commercial use. <a href="${e(f.source)}">${e(f.source)}</a></li>`)
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(s.name)} brand guide</title><style>
body{font:15px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;color:#1f222c;margin:0;background:#f6f7f4}main{max-width:960px;margin:0 auto;padding:32px 24px 48px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:32px 0 12px}.muted{color:#5b616e}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
.tile{margin:0;background:#fff;border:1px solid #e3e5e8;border-radius:10px;overflow:hidden}.tile .art{height:180px;display:flex;align-items:center;justify-content:center;padding:18px;background:${e(s.colors.light)}}
.tile.dark .art{background:${e(s.colors.dark)}}.tile svg{max-width:100%;max-height:144px;height:auto;width:auto}figcaption{padding:8px 12px;font-size:13px;border-top:1px solid #e3e5e8}
ul.colours{list-style:none;padding:0;margin:0;display:grid;gap:8px}ul.colours li{display:grid;grid-template-columns:40px 80px 90px 150px 1fr;gap:10px;align-items:center;background:#fff;border:1px solid #e3e5e8;border-radius:8px;padding:8px}
.sw{width:40px;height:28px;border-radius:6px;border:1px solid rgba(0,0,0,.12)}code{font:13px ui-monospace,monospace}.cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}
@media (max-width:640px){.cols{grid-template-columns:1fr}ul.colours li{grid-template-columns:40px 1fr}ul.colours li span:last-child{grid-column:1/-1}}@media print{body{background:#fff}}
</style></head><body><main><h1>${e(s.name)}</h1><p class="muted">${e(s.tagline)}${s.tagline ? ' · ' : ''}Brand guide, ${e(date)}</p>
<h2>Logo versions</h2><div class="grid">${tiles}</div>
<h2>Colours</h2><ul class="colours">${swatches}</ul><p class="muted">Contrast checks (WCAG):</p><ul>${checks}</ul>
<h2>Fonts</h2><ul>${fonts}</ul><p class="muted">The logo files use outlines of these fonts, so nothing needs installing to use the logo. Install the fonts only to set new text in the same style.</p>
<div class="cols"><section><h2>Do</h2><ul>${DO.map((x) => `<li>${e(x)}</li>`).join('')}</ul></section><section><h2>Don’t</h2><ul>${DONT.map((x) => `<li>${e(x)}</li>`).join('')}</ul></section></div>
</main></body></html>`;
}
