// Site generator API: create from a template, save and versions, CSV import errors, uploads (type, size,
// magic bytes, metadata), path traversal, preview auth and headers, and the handover zip.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { Client, makeClient, rawRequest, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';
import { b64, jpegWithExif, PNG, pngWithText, webpWithExif } from './sitegen-fixtures.ts';

let t: TestServer;
let c: Client;
let clientId = 0;
let siteId = 0;

beforeAll(async () => {
  ({ t, c } = await signedIn());
  clientId = await makeClient(c, { business_name: 'Kesar Test Jewellers', phone: '98200 00011', city: 'Pune' });
  const res = await c.post('/api/sitegen/sites', { client_id: clientId, template: 'jeweller' });
  expect(res.status, res.text).toBe(200);
  siteId = res.json.site.id;
});
afterAll(async () => {
  await t.close();
});

const site = () => c.get(`/api/sitegen/sites/${siteId}`);

describe('sites and versions', () => {
  test('a new site starts from the template with the client details and nothing fictional', async () => {
    const res = await site();
    expect(res.status).toBe(200);
    const spec = res.json.spec;
    expect(spec.business.name).toBe('Kesar Test Jewellers');
    expect(spec.business.whatsapp).toBe('919820000011');
    expect(spec.business.phoneE164).toBe('+919820000011');
    expect(spec.business.city).toBe('Pune');
    expect(spec.slug).toBe('kesar-test-jewellers');
    expect(spec.demo).toBeUndefined();
    expect(spec.business.about).toBeUndefined();
    expect(spec.business.trustPoints ?? []).toEqual([]);
    expect(spec.sections.testimonials ?? []).toEqual([]);
    expect(spec.catalogue.items.length).toBeGreaterThan(0);
    expect(res.json.validation.ok).toBe(true);
    const placeholder = res.json.checklist.find((i: { id: string }) => i.id === 'placeholder');
    expect(placeholder.status).toBe('fail');
    expect(placeholder.detail).toMatch(/example item/);
    expect(res.json.versions).toHaveLength(1);
  });

  test('one site per project; projects of other clients are refused', async () => {
    const proj = await c.post('/api/projects', { client_id: clientId, type: 'catalogue_site' });
    const pid = proj.json.project.id;
    expect((await c.post('/api/sitegen/sites', { client_id: clientId, project_id: pid, template: 'shop' })).status).toBe(200);
    expect((await c.post('/api/sitegen/sites', { client_id: clientId, project_id: pid, template: 'shop' })).status).toBe(409);
    const other = await makeClient(c, { business_name: 'Other Test Shop' });
    expect((await c.post('/api/sitegen/sites', { client_id: other, project_id: pid, template: 'shop' })).status).toBe(404);
    expect((await c.post('/api/sitegen/sites', { client_id: clientId, template: 'nope' })).status).toBe(400);
  });

  test('save creates a version, unchanged saves do not, drafts with errors are kept', async () => {
    const before = (await site()).json;
    const spec = { ...before.spec, business: { ...before.spec.business, about: 'Our own words about the shop.' } };
    const ok = await c.put(`/api/sitegen/sites/${siteId}`, { spec, expected_version: before.site.version });
    expect(ok.status, ok.text).toBe(200);
    expect(ok.json.saved).toBe(true);
    expect(ok.json.site.version).toBe(before.site.version + 1);
    const same = await c.put(`/api/sitegen/sites/${siteId}`, { spec: ok.json.spec });
    expect(same.json.saved).toBe(false);
    const draft = { ...ok.json.spec, business: { ...ok.json.spec.business, whatsapp: '12' } };
    const bad = await c.put(`/api/sitegen/sites/${siteId}`, { spec: draft });
    expect(bad.status).toBe(200);
    expect(bad.json.validation.ok).toBe(false);
    expect(bad.json.validation.errors.join(' ')).toMatch(/business\.whatsapp/);
    expect(bad.json.spec.business.whatsapp).toBe('12');
    const fixed = await c.put(`/api/sitegen/sites/${siteId}`, { spec: ok.json.spec });
    expect(fixed.json.validation.ok).toBe(true);
  });

  test('a stale expected_version is refused (two tabs)', async () => {
    const cur = (await site()).json;
    const res = await c.put(`/api/sitegen/sites/${siteId}`, { spec: { ...cur.spec, slug: 'kesar-x' }, expected_version: cur.site.version - 1 });
    expect(res.status).toBe(409);
  });

  test('only the last 20 versions are kept, and a version can be restored', async () => {
    let spec = (await site()).json.spec;
    for (let i = 0; i < 22; i++) {
      spec = { ...spec, business: { ...spec.business, tagline: `Tagline number ${i}` } };
      expect((await c.put(`/api/sitegen/sites/${siteId}`, { spec })).status).toBe(200);
    }
    const now = (await site()).json;
    expect(now.versions).toHaveLength(20);
    const oldest = now.versions[now.versions.length - 1];
    expect(oldest.version).toBe(now.site.version - 19);
    const view = await c.get(`/api/sitegen/sites/${siteId}/versions/${oldest.id}`);
    expect(view.json.spec.business.tagline).toMatch(/Tagline number/);
    const restore = await c.post(`/api/sitegen/sites/${siteId}/versions/${oldest.id}/restore`);
    expect(restore.json.restored).toBe(true);
    const after = (await site()).json;
    expect(after.spec.business.tagline).toBe(view.json.spec.business.tagline);
    expect(after.versions[0].note).toBe(`restored v${oldest.version}`);
  });
});

describe('catalogue CSV', () => {
  test('rows with errors are reported by spreadsheet row; good rows come back', async () => {
    const csv = 'code,name,category,price,image\nRG-1,Ring one,Rings,1200,RG-1.PNG\n,No code,Rings,10,\nRG-3,Ring three,Rings,abc,\nRG-4,Ring four,Rings,"₹1,500",';
    const res = await c.post(`/api/sitegen/sites/${siteId}/catalogue/parse`, { csv });
    expect(res.status).toBe(200);
    expect(res.json.items.map((i: { code: string }) => i.code)).toEqual(['RG-1', 'RG-4']);
    expect(res.json.items[1].price).toBe(1500);
    expect(res.json.errors.join('\n')).toMatch(/Row 3/);
    expect(res.json.errors.join('\n')).toMatch(/Row 4.*abc/);
    expect(res.json.missingImages).toEqual(['images/RG-1.PNG']);
  });

  test('empty CSV gives a clear error; export and template download', async () => {
    expect((await c.post(`/api/sitegen/sites/${siteId}/catalogue/parse`, { csv: '' })).status).toBe(400);
    const exp = await c.get(`/api/sitegen/sites/${siteId}/catalogue.csv`);
    expect(exp.status).toBe(200);
    expect(exp.headers['content-type']).toMatch(/text\/csv/);
    expect(exp.text).toMatch(/code,name,category/);
    const tpl = await c.get('/api/sitegen/csv-template?industry=jewellers');
    expect(tpl.text).toMatch(/code,name,category/);
    expect((await c.get('/api/sitegen/csv-template?industry=../../x')).status).toBe(400);
  });
});

const upload = (kind: string, filename: string, data: Buffer | string) =>
  c.post(`/api/sitegen/sites/${siteId}/images`, { kind, filename, data: typeof data === 'string' ? data : b64(data) });
const imagesDir = () => path.join(t.dir, 'data', 'sites', String(siteId), 'images');

describe('image uploads', () => {
  test('a PNG is stored under the data folder with text chunks and trailing bytes removed', async () => {
    const res = await upload('catalogue', 'RG-1.PNG', pngWithText('secret-location'));
    expect(res.status, res.text).toBe(200);
    expect(res.json.image.path).toBe('images/rg-1.png');
    const stored = readFileSync(path.join(imagesDir(), 'rg-1.png'));
    expect(stored.includes(Buffer.from('secret-location'))).toBe(false);
    expect(stored.includes(Buffer.from('TRAILING-SECRET'))).toBe(false);
    expect(stored.subarray(0, 8).equals(PNG.subarray(0, 8))).toBe(true);
    const parsed = await c.post(`/api/sitegen/sites/${siteId}/catalogue/parse`, { csv: 'code,name,category,image\nRG-1,Ring,Rings,RG-1.PNG' });
    expect(parsed.json.items[0].image).toBe('images/rg-1.png');
    expect(parsed.json.missingImages).toEqual([]);
    const img = await c.get(`/api/sitegen/sites/${siteId}/images/rg-1.png`);
    expect(img.headers['content-type']).toBe('image/png');
  });

  test('JPEG EXIF, comments and GPS-like text are stripped; orientation is kept', async () => {
    const res = await upload('gallery', 'shop front.jpeg', jpegWithExif('GPS 19.07N 72.87E'));
    expect(res.status, res.text).toBe(200);
    expect(res.json.image.name).toBe('shop-front.jpg');
    const stored = readFileSync(path.join(imagesDir(), 'shop-front.jpg'));
    expect(stored.includes(Buffer.from('GPS 19.07N'))).toBe(false);
    expect(stored.includes(Buffer.from('Exif\0\0MM'))).toBe(true);
    expect(stored[stored.length - 1]).toBe(0xd9);
  });

  test('WebP EXIF chunks are removed and the EXIF flag cleared', async () => {
    const res = await upload('catalogue', 'item.webp', webpWithExif('owner phone 98200'));
    expect(res.status, res.text).toBe(200);
    const stored = readFileSync(path.join(imagesDir(), 'item.webp'));
    expect(stored.includes(Buffer.from('owner phone'))).toBe(false);
    expect(stored.readUInt32LE(4)).toBe(stored.length - 8);
    expect((stored[20] as number) & 0x08).toBe(0);
  });

  test('type comes from the bytes: fakes, mismatches, SVG photos and unsafe SVG logos are refused', async () => {
    expect((await upload('catalogue', 'fake.png', Buffer.from('this is not a png'))).status).toBe(400);
    const mismatch = await upload('catalogue', 'photo.png', jpegWithExif('x'));
    expect(mismatch.status).toBe(400);
    expect(mismatch.json.error.message).toMatch(/really a JPEG/);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>');
    expect((await upload('catalogue', 'shape.svg', svg)).status).toBe(400);
    expect((await upload('logo', 'logo.svg', svg)).status).toBe(200);
    const evil = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect((await upload('logo', 'evil.svg', evil)).status).toBe(400);
    const ext = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><image href="https://x.example/a.png"/></svg>');
    expect((await upload('logo', 'ext.svg', ext)).status).toBe(400);
    expect((await upload('catalogue', 'noext', PNG)).status).toBe(400);
    expect((await upload('catalogue', 'bad.png', '***not base64***')).status).toBe(400);
    expect((await upload('banner', 'a.png', PNG)).status).toBe(400);
  });

  test('over 5 MB is refused before decoding; the JSON body cap applies first', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 10, 0);
    PNG.copy(big, 0, 0, 8);
    const res = await upload('catalogue', 'big.png', big);
    expect(res.status).toBe(413);
    const huge = await rawRequest(t.port, 'POST', `/api/sitegen/sites/${siteId}/images`, { Cookie: c.cookie, 'Content-Type': 'application/json', 'X-Studio': '1', Origin: t.base, 'Content-Length': String(20 * 1024 * 1024), Connection: 'close' });
    expect(huge.status).toBe(413);
  });

  test('path traversal is impossible in image names and site ids', async () => {
    for (const name of ['..%2F..%2Fstudio.sqlite', '..%5C..%5Cstudio.sqlite', '.studio-site', 'a%2Fb.png', 'RG-1.PNG']) {
      const res = await c.get(`/api/sitegen/sites/${siteId}/images/${name}`);
      expect([400, 404], name).toContain(res.status);
      expect(res.text).not.toMatch(/SQLite format/);
    }
    expect((await c.del(`/api/sitegen/sites/${siteId}/images/..%2Fimages`)).status).toBe(400);
    expect((await c.get('/api/sitegen/sites/..%2F1/images')).status).toBe(400);
    const res = await upload('catalogue', '../../../evil.png', PNG);
    expect(res.status).toBe(200);
    expect(res.json.image.name).toBe('evil.png');
    expect(existsSync(path.join(imagesDir(), 'evil.png'))).toBe(true);
    expect((await c.del(`/api/sitegen/sites/${siteId}/images/evil.png`)).status).toBe(200);
  });
});

describe('preview', () => {
  test('builds, reports and serves the site with its own sandboxed CSP', async () => {
    const res = await c.post(`/api/sitegen/sites/${siteId}/preview`);
    expect(res.status, res.text).toBe(200);
    expect(res.json.url).toMatch(new RegExp(`^/preview/${siteId}/[A-Za-z0-9_-]{32}/index\.html$`));
    expect(res.json.report.pages.map((p: { path: string }) => p.path)).toContain('privacy.html');
    expect(res.json.report.homeBytes).toBeGreaterThan(1000);
    expect(res.json.checklist.find((i: { id: string }) => i.id === 'titles').status).toBe('pass');
    const page = await rawRequest(t.port, 'GET', res.json.url);
    expect(page.status).toBe(200);
    expect(page.text).toContain('Kesar Test Jewellers');
    const csp = String(page.headers['content-security-policy']);
    expect(csp).toMatch(/^sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox;/);
    expect(csp).not.toMatch(/allow-same-origin/);
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain('upgrade-insecure-requests');
    expect(page.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(page.headers['x-content-type-options']).toBe('nosniff');
    expect(page.headers['cache-control']).toBe('no-store');
    const css = await rawRequest(t.port, 'GET', res.json.url.replace('index.html', 'assets/site.css'));
    expect(css.headers['content-type']).toMatch(/text\/css/);
    const missing = await rawRequest(t.port, 'GET', res.json.url.replace('index.html', 'nope.html'));
    expect(missing.status).toBe(404);
    for (const p of ['..%2F..%2Fstudio.sqlite', '../../api/sitegen/sites', '%2e%2e/%2e%2e/x']) {
      const bad = await rawRequest(t.port, 'GET', res.json.url.replace('index.html', p));
      expect([400, 404], p).toContain(bad.status);
    }
  });

  test('needs a valid token for that site, and dies with the session', async () => {
    const other = new Client(t);
    other.secret = c.secret;
    other.lastStep = c.lastStep;
    expect((await other.login()).status).toBe(200);
    c.lastStep = other.lastStep;
    const res = await other.post(`/api/sitegen/sites/${siteId}/preview`);
    const url: string = res.json.url;
    const token = url.split('/')[3] as string;
    expect((await rawRequest(t.port, 'GET', `/preview/${siteId}/${'A'.repeat(32)}/index.html`)).status).toBe(404);
    expect((await rawRequest(t.port, 'GET', `/preview/${siteId + 1}/${token}/index.html`)).status).toBe(404);
    expect((await rawRequest(t.port, 'GET', `/preview/${siteId}/index.html`)).status).toBe(404);
    expect((await rawRequest(t.port, 'POST', url)).status).toBe(405);
    expect((await rawRequest(t.port, 'GET', url)).status).toBe(200);
    await other.post('/api/auth/logout');
    expect((await rawRequest(t.port, 'GET', url)).status).toBe(401);
  });

  test('the preview API itself needs a session and the CSRF header', async () => {
    const anon = new Client(t);
    expect((await anon.post(`/api/sitegen/sites/${siteId}/preview`)).status).toBe(401);
    const noHeader = await rawRequest(t.port, 'POST', `/api/sitegen/sites/${siteId}/preview`, { Cookie: c.cookie, Origin: t.base });
    expect(noHeader.status).toBe(403);
  });
});

describe('zip and delete', () => {
  test('the handover zip has the site, HANDOVER.md and the catalogue CSV', async () => {
    const res = await rawRequest(t.port, 'GET', `/api/sitegen/sites/${siteId}/zip`, { Cookie: c.cookie });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(String(res.headers['content-disposition'])).toMatch(/attachment; filename="kesar-test-jewellers-website-\d{8}\.zip"/);
    const raw = await new Promise<Buffer>((resolve, reject) => {
      import('node:http').then(({ request }) => {
        const req = request({ host: '127.0.0.1', port: t.port, path: `/api/sitegen/sites/${siteId}/zip`, headers: { Cookie: c.cookie } }, (r) => {
          const chunks: Buffer[] = [];
          r.on('data', (d: Buffer) => chunks.push(d));
          r.on('end', () => resolve(Buffer.concat(chunks)));
        });
        req.on('error', reject);
        req.end();
      }, reject);
    });
    const files = unzipSync(new Uint8Array(raw));
    for (const p of ['index.html', 'catalogue.html', 'privacy.html', 'HANDOVER.md', 'catalogue.csv', '_headers', 'netlify.toml']) expect(Object.keys(files), p).toContain(p);
    const handover = strFromU8(files['HANDOVER.md'] as Uint8Array);
    expect(handover).toMatch(/Netlify/);
    expect(handover).toMatch(/app\.netlify\.com\/drop/);
    expect(handover).toMatch(/preview build/);
    expect(strFromU8(files['index.html'] as Uint8Array)).toContain('noindex');
    const logged = t.app.ctx.db.prepare("SELECT details FROM audit_log WHERE action = 'sitegen_zip' ORDER BY id DESC").get() as { details: string };
    expect(JSON.parse(logged.details)).toMatchObject({ mode: 'preview' });
    expect(logged.details).not.toMatch(/Kesar/);
  });

  test('deleting a site removes its rows and image folder', async () => {
    const extra = await c.post('/api/sitegen/sites', { client_id: clientId, template: 'clinic' });
    const id = extra.json.site.id;
    await c.post(`/api/sitegen/sites/${id}/images`, { kind: 'gallery', filename: 'a.png', data: b64(PNG) });
    const dir = path.join(t.dir, 'data', 'sites', String(id));
    expect(existsSync(dir)).toBe(true);
    expect((await c.del(`/api/sitegen/sites/${id}`)).status).toBe(200);
    expect(existsSync(dir)).toBe(false);
    expect((await c.get(`/api/sitegen/sites/${id}`)).status).toBe(404);
  });
});
