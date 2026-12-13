// One build of a client site with @aa/sitegen, plus the numbers Studio shows (pages, titles, sizes, the
// home page weight) and the HANDOVER.md that goes into the zip.
import { generateSiteWithReport, validateSpec } from '@aa/sitegen';
import type { GeneratedFile } from '@aa/sitegen';
import type { Business, ClientSiteSpec } from '@aa/core';
import { assetsDir } from './storage.ts';

export type BuildMode = 'preview' | 'production';

export interface PageInfo {
  path: string;
  title: string;
  bytes: number;
}

export interface BuildReport {
  mode: BuildMode;
  pages: PageInfo[];
  files: Array<{ path: string; bytes: number }>;
  fileCount: number;
  totalBytes: number;
  /** index.html plus everything it loads (CSS, JS, fonts, images): a Lighthouse-style page weight. */
  homeBytes: number;
  /** The client's own images in the build (photos, logo). */
  images: Array<{ path: string; bytes: number }>;
  warnings: string[];
}

export interface Validation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  spec: ClientSiteSpec | null;
}

export function validate(raw: unknown): Validation {
  const v = validateSpec(raw);
  return v.ok ? { ok: true, errors: [], warnings: v.warnings, spec: v.spec } : { ok: false, errors: v.errors, warnings: [], spec: null };
}

export function byteLength(c: string | Uint8Array): number {
  return typeof c === 'string' ? Buffer.byteLength(c, 'utf8') : c.byteLength;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&');
}

function textOf(f: GeneratedFile): string {
  return typeof f.content === 'string' ? f.content : new TextDecoder().decode(f.content);
}

/** Files index.html loads: stylesheet, script, preloaded fonts, img/src. Query strings are ignored. */
function homeResources(home: string): string[] {
  const refs = new Set<string>();
  for (const m of home.matchAll(/<(?:img|script)\b[^>]*\ssrc="([^"]+)"/g)) refs.add(m[1] as string);
  for (const m of home.matchAll(/<link\b[^>]*\srel="(?:stylesheet|preload)"[^>]*\shref="([^"]+)"/g)) refs.add(m[1] as string);
  return [...refs].map((r) => decodeURIComponent(r.split('?')[0] as string)).filter((r) => !/^[a-z]+:/i.test(r));
}

export function reportOf(files: GeneratedFile[], warnings: string[], mode: BuildMode): BuildReport {
  const sizes = new Map(files.map((f) => [f.path, byteLength(f.content)]));
  const pages = files
    .filter((f) => f.path.endsWith('.html'))
    .map((f) => ({ path: f.path, title: decodeEntities(/<title>([^<]*)<\/title>/.exec(textOf(f))?.[1] ?? '').trim(), bytes: sizes.get(f.path) ?? 0 }));
  const homeFile = files.find((f) => f.path === 'index.html');
  let homeBytes = 0;
  if (homeFile) {
    homeBytes = sizes.get('index.html') ?? 0;
    for (const r of new Set(homeResources(textOf(homeFile)))) homeBytes += sizes.get(r) ?? 0;
  }
  const images = files
    .filter((f) => !f.path.startsWith('assets/') && f.path !== 'favicon.svg' && /\.(jpe?g|png|webp|svg|avif)$/i.test(f.path))
    .map((f) => ({ path: f.path, bytes: sizes.get(f.path) ?? 0 }));
  return {
    mode,
    pages,
    files: files.map((f) => ({ path: f.path, bytes: sizes.get(f.path) ?? 0 })),
    fileCount: files.length,
    totalBytes: [...sizes.values()].reduce((a, b) => a + b, 0),
    homeBytes,
    images,
    warnings
  };
}

/** Production when the final https address is set (indexable, sitemap); otherwise a noindex preview build. */
export function handoverMode(spec: ClientSiteSpec): BuildMode {
  return spec.seo?.siteUrl?.startsWith('https://') ? 'production' : 'preview';
}

export async function buildSite(dataDir: string, siteId: number, spec: ClientSiteSpec, mode: BuildMode, now: Date): Promise<{ files: GeneratedFile[]; report: BuildReport }> {
  const { files, warnings } = await generateSiteWithReport(spec, { assetsDir: assetsDir(dataDir, siteId), mode, now });
  return { files, report: reportOf(files, warnings, mode) };
}

function longDate(d: Date): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
}

/** HANDOVER.md for the zip: deploy on the client's own Netlify account, update the catalogue, who to call. */
export function handoverMarkdown(spec: ClientSiteSpec, aa: Business, mode: BuildMode, now: Date): string {
  const name = spec.business.name;
  const catalogue = !!spec.catalogue?.enabled && (spec.catalogue.items.length ?? 0) > 0;
  const contact = aa.contact;
  const lines = [
    `# ${name}: website handover`,
    '',
    `Made by ${aa.brand.name} on ${longDate(now)}. This zip holds your complete website: plain HTML, CSS and`,
    'JavaScript files with no database, plugins or monthly software to pay for.',
    '',
    mode === 'production'
      ? `This is the final build for ${spec.seo?.siteUrl}. Search engines may list it.`
      : '**This is a preview build.** Its pages ask search engines not to list them, because the final web address was not set yet. Once you know your address (for example after step 5 below), send it to us and we send you the final build.',
    '',
    '## 1. Put the site online on your own Netlify account (free)',
    '',
    'The account, the site and the domain stay in your name, so you are never locked in.',
    '',
    '1. Unzip this file. You get a folder that has `index.html` inside it.',
    '2. Sign up or sign in at https://app.netlify.com with your own email address.',
    '3. Open https://app.netlify.com/drop (or choose **Add new project**, then **Deploy manually**; older screens say **Add new site**).',
    '4. Drag the unzipped folder, the one that contains `index.html`, onto the drop area. Wait until Netlify says the deploy is published.',
    '5. Netlify gives the site an address like `https://something.netlify.app`. Open it on your phone and try the Call and WhatsApp buttons.',
    '6. Optional: rename the site in **Project configuration** (or **Site configuration**), or connect a domain you own under **Domain management**.',
    '',
    'Keep the files `_headers` and `netlify.toml`. They switch on security settings that block injected scripts.',
    '',
    'To publish a new version later: open your site in Netlify, go to **Deploys**, and drag the new folder onto the drop area on that page.',
    '',
    '## 2. Update your catalogue',
    '',
    ...(catalogue
      ? [
          '1. Open `catalogue.csv` in Excel or Google Sheets. One row per item: code, name, category, price (numbers only, empty for "price on request"), description, image, badge, in_stock and any extra details.',
          '2. Save it as **CSV UTF-8**.',
          `3. Send the file and any new photos (JPG, PNG or WebP, under 5 MB each) to ${aa.brand.name} on WhatsApp. Name each photo after the item code, for example \`rg-104.jpg\`.`,
          '4. We check it, build the new version and send you a new zip (or publish it for you if you asked us to). Then follow the last line of step 1.'
        ]
      : ['This site has no catalogue yet. Ask us if you want to add one: you fill in a spreadsheet and we build it.']),
    '',
    '## 3. Who to call',
    '',
    `${aa.brand.name}: WhatsApp or call ${contact.phoneDisplay}, email ${contact.email}, ${aa.site.url}`,
    contact.hours ? `Hours: ${contact.hours}.` : '',
    '',
    'Tell us your business name and what you want to change. Small text changes are quick; anything that collects',
    'data (forms, payments, analytics) needs an update to your privacy notice first.',
    '',
    '## 4. Your visitors\' privacy',
    '',
    'The website collects no personal data by itself: no forms, no cookies, no analytics. Messages people send you',
    'on WhatsApp, by phone or by email are yours to look after: use them only to reply, and delete them when someone',
    'asks. The privacy notice (`privacy.html`) explains this to visitors. Please read it and tell us if anything is wrong.',
    ''
  ];
  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}
