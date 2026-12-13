// Turns measured facts into scored checks with plain-English findings, grouped Speed / Mobile / Google /
// Trust / Contact. Score = points earned / points possible over the checks that apply (pass = full,
// warn = half, fail = none). Higher is better. Wording avoids claims we cannot back: no invented statistics.
import type { AuditFinding, AuditGroup, CheckStatus } from '../../shared/finder.ts';
import type { HtmlFacts } from './html.ts';

export interface FetchFacts {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  ttfbMs: number;
  htmlBytes: number;
  encodedBytes: number;
  contentEncoding: string;
  truncated: boolean;
  redirects: number;
  headers: Record<string, string>;
  /** null: not probed or could not connect on port 80. */
  httpRedirectsToHttps: boolean | null;
  robotsTxt: 'present' | 'missing' | 'error';
  sitemap: boolean;
  faviconFile: boolean;
  /** Current year (from the Studio clock) for the copyright check. */
  year: number;
}

export const FREE_BUILDER_DOMAINS = [
  'wixsite.com',
  'weebly.com',
  'business.site',
  'sites.google.com',
  'godaddysites.com',
  'square.site',
  'webs.com',
  'yolasite.com',
  'jimdofree.com',
  'webnode.com',
  'strikingly.com',
  'carrd.co',
  'blogspot.com',
  'wordpress.com'
];

const LOCAL_TYPES = new Set(
  (
    'LocalBusiness Store JewelryStore ClothingStore ShoeStore ElectronicsStore FurnitureStore HardwareStore HomeGoodsStore BookStore GroceryStore ' +
    'ConvenienceStore DepartmentStore OfficeEquipmentStore OutletStore PetStore SportingGoodsStore ToyStore MobilePhoneStore GardenStore Florist ' +
    'BikeStore AutoPartsStore HobbyShop MusicStore WholesaleStore LiquorStore MensClothingStore ComputerStore MedicalBusiness MedicalClinic Dentist ' +
    'Physician Optician Pharmacy DiagnosticLab HealthAndBeautyBusiness BeautySalon HairSalon DaySpa NailSalon TattooParlor HealthClub ExerciseGym ' +
    'SportsActivityLocation FoodEstablishment Restaurant CafeOrCoffeeShop Bakery FastFoodRestaurant IceCreamShop BarOrPub ProfessionalService ' +
    'LegalService Attorney Notary AccountingService FinancialService RealEstateAgent HomeAndConstructionBusiness Electrician Plumber HVACBusiness ' +
    'HousePainter Locksmith RoofingContractor GeneralContractor MovingCompany ChildCare LodgingBusiness Hotel TravelAgency AutomotiveBusiness ' +
    'AutoRepair AutoDealer EmploymentAgency DryCleaningOrLaundry EntertainmentBusiness ShoppingCenter'
  ).split(/\s+/)
);

export function isLocalBusinessType(t: string): boolean {
  return LOCAL_TYPES.has(t) || /(Store|Shop|Business|Clinic|Salon|Restaurant)$/.test(t);
}

interface Def {
  id: string;
  group: AuditGroup;
  weight: number;
  /** Headline when it passes. */
  good: string;
  /** Headline when it is a problem. */
  bad: string;
  cost: string;
  fix: string;
  short: string;
}

const DEFS: Def[] = [
  // Speed
  { id: 'response_time', group: 'speed', weight: 8, good: 'The server answers quickly', bad: 'The server is slow to answer', cost: 'Visitors stare at a blank screen before anything appears, and many leave before the page loads, especially on mobile data.', fix: 'Move the site to fast hosting with a CDN and serve a pre-built page instead of building it on every visit.', short: 'the site is slow to open' },
  { id: 'page_weight', group: 'speed', weight: 6, good: 'The page itself is light', bad: 'The page is heavy', cost: 'A heavy page takes longer to load and uses up visitors\' mobile data.', fix: 'Trim unused code and plugins, and keep the page lean so it loads in a moment.', short: 'the page is heavy and loads slowly' },
  { id: 'compression', group: 'speed', weight: 3, good: 'The page is sent compressed', bad: 'The page is not sent compressed', cost: 'Without compression every visit downloads more than it needs to, so the page loads slower.', fix: 'Turn on gzip or Brotli compression on the server (a one-line setting on good hosting).', short: 'the page is not compressed' },
  { id: 'redirects', group: 'speed', weight: 3, good: 'Few or no redirects before the page', bad: 'Several redirects before the page', cost: 'Each redirect adds a delay before the visitor sees anything.', fix: 'Point the domain straight at the final address so there is at most one redirect.', short: 'several redirects slow it down' },
  // Mobile
  { id: 'viewport', group: 'mobile', weight: 14, good: 'Set up for phone screens', bad: 'Not set up for phone screens', cost: 'On a phone the page shows as a tiny desktop page that people have to pinch and zoom. Most of your visitors are on phones, and Google ranks sites by their mobile version.', fix: 'Rebuild the page as a mobile-first, responsive design that fits every screen.', short: 'it is not made for phone screens' },
  { id: 'legacy_tech', group: 'mobile', weight: 6, good: 'No outdated layout technology', bad: 'Built with outdated technology', cost: 'Frames, Flash and table layouts do not work well (or at all) on phones and look dated.', fix: 'Replace the old layout with a modern, responsive build.', short: 'it uses outdated technology' },
  // Google
  { id: 'indexable', group: 'google', weight: 6, good: 'Google is allowed to list this page', bad: 'The page tells Google not to list it', cost: 'A "noindex" setting keeps this page out of Google search results completely.', fix: 'Remove the noindex setting so Google can show the page.', short: 'Google is told not to list it' },
  { id: 'title', group: 'google', weight: 5, good: 'Has a clear page title', bad: 'Page title is missing or weak', cost: 'The title is the blue headline people see in Google. A missing or vague one gets fewer clicks.', fix: 'Write a title with the business name, what you sell and the area, under about 60 characters.', short: 'the Google title is missing or weak' },
  { id: 'meta_description', group: 'google', weight: 4, good: 'Has a search description', bad: 'Search description is missing or weak', cost: 'Without it Google picks random text from the page for the snippet under your title.', fix: 'Add a one-line description that says what you offer and why to choose you.', short: 'no proper Google description' },
  { id: 'h1', group: 'google', weight: 3, good: 'Has one main heading', bad: 'Main heading problem', cost: 'The main heading tells visitors and Google what the page is about. Missing or repeated headings blur that.', fix: 'Give the page one clear main heading with what you do and where.', short: 'no clear main heading' },
  { id: 'structured_data', group: 'google', weight: 4, good: 'Tells Google the business details (LocalBusiness data)', bad: 'Does not tell Google the business details', cost: 'Structured data gives Google your address, hours and phone in a form it can read, which helps local searches.', fix: 'Add LocalBusiness structured data with your name, address, phone and opening hours.', short: 'Google cannot read the business details' },
  { id: 'open_graph', group: 'google', weight: 3, good: 'Shows a preview when shared on WhatsApp', bad: 'No proper preview when shared on WhatsApp', cost: 'When someone shares your link on WhatsApp or Facebook it shows without a picture or proper title, so fewer people tap it.', fix: 'Add Open Graph tags with a title and a good photo for link previews.', short: 'no preview image when the link is shared on WhatsApp' },
  { id: 'image_alt', group: 'google', weight: 2, good: 'Images are described', bad: 'Images are not described', cost: 'Image descriptions (alt text) help Google Images and people who use screen readers.', fix: 'Add short descriptions to every product and shop photo.', short: 'photos have no descriptions' },
  { id: 'sitemap', group: 'google', weight: 2, good: 'Has a sitemap for Google', bad: 'No sitemap for Google', cost: 'A sitemap helps Google find every page quickly; without it new pages can take longer to appear.', fix: 'Publish a sitemap.xml and list it in robots.txt.', short: 'no sitemap' },
  { id: 'robots_txt', group: 'google', weight: 1, good: 'Has a robots.txt file', bad: 'No robots.txt file', cost: 'A small file search engines look for first. Missing it is minor but a sign of a rushed setup.', fix: 'Add a simple robots.txt that points to the sitemap.', short: 'no robots.txt' },
  // Trust
  { id: 'https', group: 'trust', weight: 8, good: 'Secure (HTTPS)', bad: 'Not secure (no HTTPS)', cost: 'Browsers show "Not secure" next to the address, which puts people off before they read anything.', fix: 'Serve the whole site over HTTPS with a free certificate.', short: 'browsers mark it "Not secure"' },
  { id: 'http_redirect', group: 'trust', weight: 2, good: 'The http:// address moves people to the secure one', bad: 'The http:// address does not move people to the secure one', cost: 'People who type the address without https land on the insecure version.', fix: 'Redirect every http:// request to https:// permanently.', short: 'http:// does not switch to the secure address' },
  { id: 'hsts', group: 'trust', weight: 2, good: 'Tells browsers to always use HTTPS (HSTS)', bad: 'Does not tell browsers to always use HTTPS (HSTS)', cost: 'Without it a visitor on public Wi-Fi can be sent to a fake, insecure copy of the first page.', fix: 'Add the Strict-Transport-Security header on the server.', short: 'missing a basic security header (HSTS)' },
  { id: 'csp', group: 'trust', weight: 1, good: 'Has a Content Security Policy', bad: 'No Content Security Policy', cost: 'This header limits what scripts can run on the page, which reduces the damage if something is injected.', fix: 'Add a Content-Security-Policy header that allows only the site\'s own files.', short: 'missing a security header (CSP)' },
  { id: 'nosniff', group: 'trust', weight: 1, good: 'Blocks file-type guessing (nosniff)', bad: 'Does not block file-type guessing (nosniff)', cost: 'A small security header that stops browsers treating files as something they are not.', fix: 'Add X-Content-Type-Options: nosniff on the server.', short: 'missing a security header (nosniff)' },
  { id: 'mixed_content', group: 'trust', weight: 1, good: 'Every file loads securely', bad: 'Some files load insecurely', cost: 'Insecure images or scripts on a secure page can be blocked by the browser or trigger warnings.', fix: 'Load every image, script and style over https.', short: 'some files load insecurely' },
  { id: 'free_builder', group: 'trust', weight: 2, good: 'Uses its own domain name', bad: 'Uses a free website-builder address', cost: 'An address ending in a builder\'s name looks temporary and less trustworthy than your own .com or .in.', fix: 'Move the site to the business\'s own domain name.', short: 'it sits on a free builder address' },
  { id: 'copyright', group: 'trust', weight: 2, good: 'Looks up to date', bad: 'Looks out of date', cost: 'An old year in the footer makes visitors wonder whether the business is still open.', fix: 'Update the footer (and the content) and keep the year current automatically.', short: 'the footer year is out of date' },
  { id: 'favicon', group: 'trust', weight: 2, good: 'Has a browser tab icon', bad: 'No browser tab icon', cost: 'Without a tab icon the site looks unfinished in browser tabs and bookmarks.', fix: 'Add the logo as a favicon.', short: 'no tab icon (favicon)' },
  // Contact
  { id: 'whatsapp', group: 'contact', weight: 6, good: 'Has a WhatsApp button', bad: 'No WhatsApp button', cost: 'Most customers here prefer to message on WhatsApp. Without a button they have to copy the number, and many will not bother.', fix: 'Add a WhatsApp button (and a WhatsApp catalogue) that opens a chat in one tap.', short: 'no WhatsApp button' },
  { id: 'click_to_call', group: 'contact', weight: 4, good: 'Phone number can be tapped to call', bad: 'Phone number cannot be tapped to call', cost: 'On a phone, people expect to tap the number to call. If they have to copy it, some will not call.', fix: 'Make every phone number a tap-to-call link.', short: 'the phone number cannot be tapped to call' },
  { id: 'contact_visible', group: 'contact', weight: 4, good: 'Contact details are on the page', bad: 'No contact details on the page', cost: 'Visitors who are ready to buy cannot find how to reach you, so they go to a competitor.', fix: 'Show the phone, WhatsApp, email and address on every page.', short: 'contact details are hard to find' },
  { id: 'maps', group: 'contact', weight: 4, good: 'Has a Google Maps link or map', bad: 'No Google Maps link or map', cost: 'People who want to visit have to search for directions themselves.', fix: 'Add a "Get directions" link and a map to the shop location.', short: 'no Google Maps directions' }
];

const DEF = new Map(DEFS.map((d) => [d.id, d]));

function finding(id: string, status: CheckStatus, detail: string): AuditFinding {
  const d = DEF.get(id) as Def;
  const problem = status === 'fail' || status === 'warn';
  return { id, group: d.group, status, title: problem ? d.bad : d.good, detail, cost: problem ? d.cost : '', fix: problem ? d.fix : '', short: problem ? d.short : '', weight: d.weight };
}

const sec = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
const kb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** All checks for a page that loaded (2xx with HTML). */
export function evaluate(html: HtmlFacts, f: FetchFacts): AuditFinding[] {
  const out: AuditFinding[] = [];
  const add = (id: string, status: CheckStatus, detail: string) => out.push(finding(id, status, detail));
  const final = new URL(f.finalUrl);
  const isHttps = final.protocol === 'https:';
  const host = final.hostname.toLowerCase();

  // Speed (measured from this PC: one visit, so treat it as a rough guide)
  add('response_time', f.ttfbMs < 800 ? 'pass' : f.ttfbMs < 2000 ? 'warn' : 'fail', `${sec(f.ttfbMs)} until the first byte arrived`);
  const htmlDetail = `${kb(f.htmlBytes)} of HTML${f.truncated ? ' (stopped reading at 2 MB)' : ''}, ${html.scripts} script files, ${html.stylesheets} style sheets`;
  add('page_weight', !f.truncated && f.htmlBytes < 200 * 1024 && html.scripts <= 25 ? 'pass' : !f.truncated && f.htmlBytes < 600 * 1024 ? 'warn' : 'fail', htmlDetail);
  if (f.htmlBytes < 4096) add('compression', 'skip', 'Page too small to matter');
  else add('compression', /gzip|br|deflate|zstd/.test(f.contentEncoding) ? 'pass' : 'warn', f.contentEncoding ? `Sent as ${f.contentEncoding}` : 'Sent uncompressed');
  add('redirects', f.redirects <= 2 ? 'pass' : 'warn', f.redirects ? `${f.redirects} redirect${f.redirects === 1 ? '' : 's'} before the page` : 'No redirects');

  // Mobile
  const vp = html.viewport.toLowerCase();
  add('viewport', vp.includes('width=device-width') ? 'pass' : vp ? 'warn' : 'fail', vp ? `Viewport: ${html.viewport.slice(0, 80)}` : 'No viewport setting');
  const legacy = [...html.legacyTech, ...(html.tables >= 3 ? [`${html.tables} layout tables`] : [])];
  add('legacy_tech', html.legacyTech.length ? 'fail' : legacy.length ? 'warn' : 'pass', legacy.length ? legacy.join(', ') : 'None found');

  // Google
  const noindex = html.noindex || /\bnoindex\b/i.test(f.headers['x-robots-tag'] ?? '');
  add('indexable', noindex ? 'fail' : 'pass', noindex ? 'noindex found' : 'No noindex setting');
  const tl = html.title.length;
  add('title', !tl ? 'fail' : tl < 10 || tl > 70 ? 'warn' : 'pass', tl ? `"${html.title.slice(0, 70)}" (${tl} characters)` : 'No title');
  const dl = html.metaDescription.length;
  add('meta_description', !dl ? 'fail' : dl < 50 || dl > 170 ? 'warn' : 'pass', dl ? `${dl} characters` : 'No description');
  add('h1', html.h1Count === 1 ? 'pass' : html.h1Count === 0 ? 'fail' : 'warn', html.h1Count === 1 ? 'One main heading' : `${html.h1Count} main headings`);
  const local = html.jsonLdTypes.filter(isLocalBusinessType);
  add(
    'structured_data',
    local.length ? 'pass' : html.jsonLdTypes.length ? 'warn' : 'fail',
    local.length ? `Found ${local.slice(0, 3).join(', ')}` : html.jsonLdTypes.length ? `Only ${html.jsonLdTypes.slice(0, 3).join(', ')}` : html.jsonLdInvalid ? 'Structured data has errors' : 'None found'
  );
  add('open_graph', html.ogTitle && html.ogImage ? 'pass' : html.ogTitle || html.ogImage ? 'warn' : 'fail', html.ogTitle && html.ogImage ? 'Title and image set' : html.ogTitle ? 'Title set, no image' : html.ogImage ? 'Image set, no title' : 'Not set');
  if (!html.images) add('image_alt', 'skip', 'No images on the page');
  else {
    const ratio = html.imagesWithAlt / html.images;
    add('image_alt', ratio >= 0.9 ? 'pass' : ratio >= 0.5 ? 'warn' : 'fail', `${html.imagesWithAlt} of ${html.images} images described`);
  }
  add('sitemap', f.sitemap ? 'pass' : 'warn', f.sitemap ? 'Found' : 'Not found');
  add('robots_txt', f.robotsTxt === 'present' ? 'pass' : 'warn', f.robotsTxt === 'present' ? 'Found' : f.robotsTxt === 'missing' ? 'Not found' : 'Could not be read');

  // Trust
  add('https', isHttps ? 'pass' : 'fail', isHttps ? (f.requestedUrl.startsWith('http:') ? 'Moves to https' : 'Served over https') : 'Served over plain http');
  if (!isHttps || f.httpRedirectsToHttps === null) add('http_redirect', 'skip', isHttps ? 'Could not test the http:// address' : 'Not on https yet');
  else add('http_redirect', f.httpRedirectsToHttps ? 'pass' : 'warn', f.httpRedirectsToHttps ? 'http:// redirects to https://' : 'http:// shows the page without redirecting');
  if (isHttps) add('hsts', /max-age=\s*[1-9]/i.test(f.headers['strict-transport-security'] ?? '') ? 'pass' : 'warn', f.headers['strict-transport-security'] ? 'Header set' : 'Header missing');
  else add('hsts', 'skip', 'Needs https first');
  add('csp', f.headers['content-security-policy'] ? 'pass' : 'warn', f.headers['content-security-policy'] ? 'Header set' : 'Header missing');
  add('nosniff', /nosniff/i.test(f.headers['x-content-type-options'] ?? '') ? 'pass' : 'warn', f.headers['x-content-type-options'] ? 'Header set' : 'Header missing');
  if (isHttps) add('mixed_content', html.insecureResources ? 'warn' : 'pass', html.insecureResources ? `${html.insecureResources} files load over http` : 'All files load over https');
  else add('mixed_content', 'skip', 'Needs https first');
  const builder = FREE_BUILDER_DOMAINS.find((d) => host === d || host.endsWith(`.${d}`));
  add('free_builder', builder ? 'warn' : 'pass', builder ? `Address ends in ${builder}` : host);
  if (html.copyrightYear === null) add('copyright', 'skip', 'No copyright year found');
  else add('copyright', html.copyrightYear >= f.year - 1 ? 'pass' : 'warn', `Footer says ${html.copyrightYear}`);
  add('favicon', html.iconLink || f.faviconFile ? 'pass' : 'warn', html.iconLink || f.faviconFile ? 'Found' : 'Not found');

  // Contact
  add('whatsapp', html.whatsapp ? 'pass' : 'fail', html.whatsapp ? 'WhatsApp link found' : 'No wa.me or WhatsApp link');
  add('click_to_call', html.tel ? 'pass' : 'fail', html.tel ? 'tel: link found' : 'No tel: link');
  const contact = html.visiblePhone || html.visibleEmail || html.mailto || html.tel || html.whatsapp;
  add('contact_visible', contact ? 'pass' : 'fail', contact ? [html.visiblePhone || html.tel ? 'phone' : '', html.visibleEmail || html.mailto ? 'email' : '', html.whatsapp ? 'WhatsApp' : ''].filter(Boolean).join(', ') : 'No phone or email found on the home page');
  add('maps', html.maps ? 'pass' : 'warn', html.maps ? 'Map or directions link found' : 'No map or directions link');
  return out;
}

/** 0-100, higher is better. Checks marked skip do not count. */
export function scoreOf(findings: AuditFinding[]): number {
  let earned = 0;
  let possible = 0;
  for (const f of findings) {
    if (f.status === 'skip') continue;
    possible += f.weight;
    earned += f.status === 'pass' ? f.weight : f.status === 'warn' ? f.weight / 2 : 0;
  }
  return possible ? Math.round((earned / possible) * 100) : 0;
}

/** One failing check that stands for "the site does not work" (down, error page, bad certificate). */
export function fatalFinding(title: string, detail: string, kind: 'down' | 'error_page' | 'tls'): AuditFinding {
  const text = {
    down: { cost: 'Anyone who clicks the link from Google or WhatsApp sees an error, so they go to a competitor.', fix: 'Fix or move the hosting and the domain so the site loads reliably, and keep it monitored.', short: 'the website does not load' },
    error_page: { cost: 'Visitors see an error page instead of the business.', fix: 'Repair the home page (or rebuild the site) and check it after every change.', short: 'the home page shows an error' },
    tls: { cost: 'Browsers show a full-page security warning, and almost everyone turns back.', fix: 'Install a valid HTTPS certificate (free) and renew it automatically.', short: 'browsers show a security warning' }
  }[kind];
  return { id: `site_${kind}`, group: kind === 'tls' ? 'trust' : 'speed', status: 'fail', title, detail, cost: text.cost, fix: text.fix, short: text.short, weight: 100 };
}
