// Generates the brand raster images from SVG sources, using the system Chrome through Playwright:
//   apps/site/brand/og-image.svg    1200x630 social card source (text from content/business.json), Midnight glass palette
//   apps/site/public/og-image.png   1200x630 Open Graph / Twitter image
//   apps/site/public/favicon-32.png 32x32 PNG favicon (favicon.svg is the primary icon)
//   apps/site/public/apple-touch-icon.png 180x180
//   apps/site/public/logo-512.png   512x512 (Organization logo in JSON-LD)
//   apps/site/public/icon-192.png, icon-512.png       web app manifest icons
//   apps/site/public/icon-maskable-512.png           maskable manifest icon (mark inside the safe zone)
// Run after changing the brand name, tagline or site URL:
//   node apps/site/scripts/make-images.ts
// Fonts are embedded as data: URLs so the render never touches the network.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { business } from '@aa/core';

const here = dirname(fileURLToPath(import.meta.url));
const siteDir = join(here, '..');
const root = join(siteDir, '..', '..');
const publicDir = join(siteDir, 'public');
const brandDir = join(siteDir, 'brand');
mkdirSync(brandDir, { recursive: true });

const fontFile = (pkg: string, file: string) => join(root, 'node_modules', '@fontsource-variable', pkg, 'files', file);
const fontData = (pkg: string, file: string) => `data:font/woff2;base64,${readFileSync(fontFile(pkg, file)).toString('base64')}`;
const FONT_CSS = `
@font-face { font-family: 'Bricolage Grotesque Variable'; font-weight: 200 800; src: url(${fontData('bricolage-grotesque', 'bricolage-grotesque-latin-wght-normal.woff2')}) format('woff2'); }
@font-face { font-family: 'Instrument Sans Variable'; font-weight: 400 700; src: url(${fontData('instrument-sans', 'instrument-sans-latin-wght-normal.woff2')}) format('woff2'); }
@font-face { font-family: 'JetBrains Mono Variable'; font-weight: 100 800; src: url(${fontData('jetbrains-mono', 'jetbrains-mono-latin-wght-normal.woff2')}) format('woff2'); }
html, body { margin: 0; padding: 0; background: transparent; }
svg { display: block; }
`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The mark on a 40x40 grid: ink tile, amber and cobalt squares, up-right arrow. */
function markSvg(size: number, opts: { rounded?: boolean } = {}): string {
  const rx = opts.rounded === false ? 0 : 9;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40"><rect width="40" height="40" rx="${rx}" fill="#14161f"/><rect x="7" y="7" width="11.5" height="11.5" rx="2.6" fill="#ffb338"/><rect x="21.5" y="21.5" width="11.5" height="11.5" rx="2.6" fill="#2f5fff"/><g stroke="#f5f6f3" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M14.5 25.5 25.5 14.5"/><path d="M19.2 14.5h6.3v6.3"/></g></svg>`;
}

/** Maskable icon: full-bleed ink square, mark scaled into the central safe zone (80% circle). */
function maskableSvg(size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40"><rect width="40" height="40" fill="#0c1020"/><g transform="translate(8 8) scale(0.6)"><rect x="7" y="7" width="11.5" height="11.5" rx="2.6" fill="#ffb338"/><rect x="21.5" y="21.5" width="11.5" height="11.5" rx="2.6" fill="#2f5fff"/><g stroke="#f5f6f3" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M14.5 25.5 25.5 14.5"/><path d="M19.2 14.5h6.3v6.3"/></g></g></svg>`;
}

/** Splits a tagline into two lines of similar length. */
function twoLines(text: string): [string, string] {
  const words = text.split(/\s+/);
  let best: [string, string] = [text, ''];
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = [a, b];
    }
  }
  return best;
}

function ogSvg(): string {
  const [l1, l2] = twoLines(business.brand.tagline);
  const host = new URL(business.site.url).host;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <title>${esc(business.brand.name)}: ${esc(business.brand.tagline)}</title>
  <defs>
    <radialGradient id="glow" cx="0.9" cy="0.08" r="0.62"><stop offset="0" stop-color="#3b4bd6" stop-opacity="0.55"/><stop offset="1" stop-color="#3b4bd6" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow2" cx="0.04" cy="0.02" r="0.5"><stop offset="0" stop-color="#8b3fd1" stop-opacity="0.32"/><stop offset="1" stop-color="#8b3fd1" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow3" cx="0.55" cy="1.05" r="0.6"><stop offset="0" stop-color="#0e8fa8" stop-opacity="0.34"/><stop offset="1" stop-color="#0e8fa8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1200" height="630" fill="#0c1020"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect width="1200" height="630" fill="url(#glow2)"/>
  <rect width="1200" height="630" fill="url(#glow3)"/>
  <rect x="24.5" y="24.5" width="1151" height="581" rx="32" fill="#ffffff" fill-opacity="0.04" stroke="#ffffff" stroke-opacity="0.16"/>

  <g transform="translate(80 68) scale(1.6)">
    <rect x="0.5" y="0.5" width="39" height="39" rx="9.5" fill="#14161f" stroke="#3a4060"/>
    <rect x="7" y="7" width="11.5" height="11.5" rx="2.6" fill="#ffb338"/>
    <rect x="21.5" y="21.5" width="11.5" height="11.5" rx="2.6" fill="#2f5fff"/>
    <g stroke="#f5f6f3" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M14.5 25.5 25.5 14.5"/><path d="M19.2 14.5h6.3v6.3"/></g>
  </g>
  <text x="166" y="113" font-family="Bricolage Grotesque Variable" font-weight="760" font-size="36" letter-spacing="-0.5" fill="#eef0ff">${esc(business.brand.name)}</text>

  <text font-family="Bricolage Grotesque Variable" font-weight="800" font-size="74" letter-spacing="-2.2" fill="#eef0ff">
    <tspan x="80" y="292">${esc(l1)}</tspan>
    <tspan x="80" y="372" fill="#ffb338">${esc(l2)}</tspan>
  </text>
  <text font-family="Instrument Sans Variable" font-weight="500" font-size="28" fill="#b4bad3">
    <tspan x="80" y="448">Fast, mobile-first websites and WhatsApp catalogues</tspan>
    <tspan x="80" y="488">for local businesses in ${esc(business.location.areaServed)}. Fixed price, agreed first.</tspan>
  </text>

  <line x1="80" y1="540" x2="1120" y2="540" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.5"/>
  <text x="80" y="584" font-family="JetBrains Mono Variable" font-weight="500" font-size="21" letter-spacing="1" fill="#9db4ff">${esc(host)}</text>
  <text x="1120" y="584" text-anchor="end" font-family="JetBrains Mono Variable" font-weight="500" font-size="21" letter-spacing="1" fill="#b4bad3">${esc(business.location.city.toUpperCase())} · WEBSITES · WHATSAPP CATALOGUES</text>

  <g transform="translate(948 150)">
    <rect x="0" y="0" width="112" height="112" rx="22" fill="#ffb338"/>
    <rect x="60" y="60" width="112" height="112" rx="22" fill="#2f5fff" opacity="0.95"/>
    <g stroke="#f5f6f3" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M44 128 128 44"/><path d="M78 44h50v50"/></g>
  </g>
</svg>
`;
}

async function main(): Promise<void> {
  const og = ogSvg();
  writeFileSync(join(brandDir, 'og-image.svg'), og);
  writeFileSync(join(brandDir, 'mark.svg'), markSvg(40));

  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    const shoot = async (svg: string, w: number, h: number, out: string, transparent = false) => {
      await page.setViewportSize({ width: w, height: h });
      await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${FONT_CSS}</style></head><body>${svg}</body></html>`);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      await page.screenshot({ path: join(publicDir, out), clip: { x: 0, y: 0, width: w, height: h }, omitBackground: transparent });
      console.log(`wrote public/${out} (${w}x${h})`);
    };
    await shoot(og, 1200, 630, 'og-image.png');
    await shoot(markSvg(32), 32, 32, 'favicon-32.png', true);
    await shoot(markSvg(180, { rounded: false }), 180, 180, 'apple-touch-icon.png');
    await shoot(markSvg(512), 512, 512, 'logo-512.png', true);
    await shoot(markSvg(192), 192, 192, 'icon-192.png', true);
    await shoot(markSvg(512), 512, 512, 'icon-512.png', true);
    await shoot(maskableSvg(512), 512, 512, 'icon-maskable-512.png');
  } finally {
    await browser.close();
  }
}

await main();
