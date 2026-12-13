// Pre-launch checklist computed from the spec, its validation and the last build report. Each item is
// pass, warn, fail or todo (needs a build first), with one plain sentence the owner can act on.
import type { ClientSiteSpec } from '@aa/core';
import type { BuildReport, Validation } from './build.ts';
import { templateLeft } from './template.ts';

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'todo';

export interface CheckItem {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

/** Home page budget, in bytes: green up to 1 MB, amber up to 2 MB (Lighthouse flags heavy pages early). */
export const HOME_BUDGET = { good: 1024 * 1024, max: 2 * 1024 * 1024 };
/** A single photo above this is worth resizing (about 1600 px wide at 80% JPEG quality is enough). */
export const IMAGE_BUDGET = 400 * 1024;

const PLACEHOLDER = /\bTODO\b|lorem ipsum|\bxxx+\b|\[(?:name|city|phone|address|business)\]|example\.(?:com|org)|your business name|00000\s?0000/i;
const FILENAME_ALT = /\.(?:jpe?g|png|webp|svg|gif)$|^(?:img|dsc|dscn|image|photo|pic|whatsapp image)[\s_-]*\d/i;

function kb(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Every string in the spec with its path (for the placeholder scan). */
function strings(v: unknown, at: string, out: Array<[string, string]>): void {
  if (typeof v === 'string') out.push([at, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${at}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, at ? `${at}.${k}` : k, out);
}

export interface ChecklistInput {
  spec: ClientSiteSpec | null;
  validation: Validation;
  report: BuildReport | null;
  templateText: string[];
  /** The client's phone in Studio, to compare with the site's WhatsApp number. */
  clientPhone: string;
}

export function buildChecklist(input: ChecklistInput): CheckItem[] {
  const { validation: v, report } = input;
  const spec = input.spec;
  const items: CheckItem[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string) => items.push({ id, label, status, detail });

  add(
    'valid',
    'Site details are complete',
    v.ok ? (v.warnings.length ? 'warn' : 'pass') : 'fail',
    v.ok ? (v.warnings.length ? `${v.warnings.length} warning(s) to review.` : 'No errors.') : `${v.errors.length} error(s) to fix before a build.`
  );
  if (!spec) return items;
  const b = spec.business;

  // Privacy notice
  const privacyPage = report?.pages.some((p) => p.path === 'privacy.html');
  const rightsEmail = spec.privacy?.contactEmail || b.email;
  if (!report) add('privacy', 'Privacy notice', 'todo', 'Build a preview to check it.');
  else if (!privacyPage) add('privacy', 'Privacy notice', 'fail', 'privacy.html is missing from the build.');
  else if (!rightsEmail) add('privacy', 'Privacy notice', 'warn', 'privacy.html is there, but has no email for privacy requests. Add the business email or a privacy contact email.');
  else add('privacy', 'Privacy notice', 'pass', `privacy.html names ${spec.privacy?.fiduciaryName || b.name} as responsible, with ${rightsEmail} for requests.`);

  // Contact
  const ways = [b.phoneE164 ? 'call' : '', b.whatsapp ? 'WhatsApp' : '', b.email ? 'email' : ''].filter(Boolean);
  if (!ways.length) add('contact', 'Visitors can contact the business', 'fail', 'Add a phone number, WhatsApp number or email.');
  else if (!b.address && !b.city) add('contact', 'Visitors can contact the business', 'warn', `Contact by ${ways.join(', ')}. Add the address or city so the Directions link appears.`);
  else add('contact', 'Visitors can contact the business', 'pass', `Contact by ${ways.join(', ')}; directions to ${[b.address, b.city].filter(Boolean).join(', ')}.`);

  // WhatsApp number
  const wa = b.whatsapp ?? '';
  const clientDigits = input.clientPhone.replace(/\D+/g, '').slice(-10);
  if (!wa) add('whatsapp', 'WhatsApp number', spec.catalogue?.enabled ? 'fail' : 'warn', 'No WhatsApp number: every WhatsApp button is hidden.');
  else if (wa.length === 10) add('whatsapp', 'WhatsApp number', 'fail', `${wa} has no country code. Use 91 followed by the 10-digit number.`);
  else if (clientDigits.length === 10 && wa.slice(-10) !== clientDigits) add('whatsapp', 'WhatsApp number', 'warn', `${wa} is not the client's phone in Studio. Confirm which number has WhatsApp, then test the link.`);
  else add('whatsapp', 'WhatsApp number', 'pass', `wa.me/${wa}${clientDigits.length === 10 ? ' matches the client record' : ''}. Test it once from your phone.`);

  // Alt text
  const altProblems: string[] = [];
  for (const [i, g] of (spec.sections?.gallery ?? []).entries()) {
    if (!g.alt || g.alt.length < 4 || FILENAME_ALT.test(g.alt)) altProblems.push(`gallery photo ${i + 1}`);
  }
  for (const it of spec.catalogue?.items ?? []) {
    if (it.image && it.imageAlt && FILENAME_ALT.test(it.imageAlt)) altProblems.push(`item ${it.code}`);
  }
  const photos = (spec.sections?.gallery?.length ?? 0) + (spec.catalogue?.items.filter((i) => i.image).length ?? 0);
  if (altProblems.length) add('alt', 'Images have alt text', 'warn', `Describe what the photo shows for ${altProblems.slice(0, 4).join(', ')}${altProblems.length > 4 ? ` and ${altProblems.length - 4} more` : ''}.`);
  else add('alt', 'Images have alt text', 'pass', photos ? `${photos} photo(s) described (item photos without their own text use the item name).` : 'No photos yet; placeholders are decorative.');

  // Titles
  if (!report) add('titles', 'Page titles are unique', 'todo', 'Build a preview to check them.');
  else {
    const seen = new Map<string, number>();
    for (const p of report.pages) seen.set(p.title, (seen.get(p.title) ?? 0) + 1);
    const dup = [...seen.entries()].filter(([, n]) => n > 1).map(([t]) => t);
    const home = report.pages.find((p) => p.path === 'index.html')?.title ?? '';
    if (dup.length) add('titles', 'Page titles are unique', 'fail', `Repeated: ${dup.join(', ')}.`);
    else if (home.length > 65) add('titles', 'Page titles are unique', 'warn', `The home title is ${home.length} characters; search results cut it after about 60.`);
    else add('titles', 'Page titles are unique', 'pass', `${report.pages.length} pages, each with its own title. Home: "${home}".`);
  }

  // Placeholder and template text
  const left = templateLeft(spec, input.templateText);
  const leftParts = Object.entries(left).map(([k, n]) => (k === 'item' ? `${n} example item(s)` : k === 'tagline' ? 'the tagline' : k === 'hours' ? 'the opening hours' : `${n} ${k === 'faq' ? 'FAQ' : k} text(s)`));
  const found: Array<[string, string]> = [];
  strings(spec, '', found);
  const placeholders = found.filter(([, s]) => PLACEHOLDER.test(s)).map(([p]) => p);
  if (leftParts.length || placeholders.length) {
    const parts = [...(leftParts.length ? [`Still the template's: ${leftParts.join(', ')}.`] : []), ...(placeholders.length ? [`Placeholder text in ${placeholders.slice(0, 3).join(', ')}.`] : [])];
    add('placeholder', 'No template or placeholder text left', 'fail', `${parts.join(' ')} Replace with the client's own words or remove.`);
  } else add('placeholder', 'No template or placeholder text left', 'pass', 'All text is the client\'s own.');

  // Search basics and the final address
  const desc = spec.seo?.description ?? '';
  const city = b.city ?? '';
  const homeTitle = report?.pages.find((p) => p.path === 'index.html')?.title ?? spec.seo?.title ?? '';
  const seoIssues: string[] = [];
  if (!desc) seoIssues.push('add a search description (120 to 160 characters)');
  else if (desc.length < 70) seoIssues.push(`the search description is short (${desc.length} characters)`);
  if (city && !`${homeTitle} ${desc}`.toLowerCase().includes(city.toLowerCase())) seoIssues.push(`mention ${city} in the title or description`);
  add('seo', 'Search basics', seoIssues.length ? 'warn' : 'pass', seoIssues.length ? `To do: ${seoIssues.join('; ')}.` : 'Title and description name the business and the city.');
  const url = spec.seo?.siteUrl ?? '';
  add(
    'address',
    'Final web address',
    url.startsWith('https://') ? 'pass' : 'warn',
    url.startsWith('https://') ? `${url}: the zip is a final, indexable build with a sitemap.` : 'Not set: the zip is a preview build that asks search engines not to list it. Set it once the Netlify address or domain is known.'
  );

  // Weight budget
  if (!report) add('weight', 'Page weight budget', 'todo', 'Build a preview to measure it.');
  else {
    const heavy = report.images.filter((i) => i.bytes > IMAGE_BUDGET);
    const status: CheckStatus = report.homeBytes > HOME_BUDGET.max ? 'fail' : report.homeBytes > HOME_BUDGET.good || heavy.length ? 'warn' : 'pass';
    const heavyText = heavy.length ? ` Resize ${heavy.slice(0, 3).map((i) => `${i.path} (${kb(i.bytes)})`).join(', ')}${heavy.length > 3 ? ` and ${heavy.length - 3} more` : ''} to about 1600 px wide.` : '';
    add('weight', 'Page weight budget', status, `Home page loads ${kb(report.homeBytes)} (budget ${kb(HOME_BUDGET.good)}, limit ${kb(HOME_BUDGET.max)}).${heavyText}`);
  }
  return items;
}
