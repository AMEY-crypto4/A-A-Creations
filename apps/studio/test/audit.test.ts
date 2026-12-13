// Website audit: SSRF guard (addresses, URLs, redirects to private IPs and IPv4-mapped IPv6, caps, headers),
// robots.txt, the HTML analyser and scoring, the queue (lead score + timeline), the 007 migration and auth.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders, Server } from 'node:http';
import { blockedReason, checkUrl, GuardError, parseIPv6, safeFetch, testAllowList } from '../server/netguard.ts';
import { parseRobots, robotsAllows } from '../server/site-audit/robots.ts';
import { analyseHtml, copyrightYear } from '../server/site-audit/html.ts';
import { evaluate, scoreOf } from '../server/site-audit/checks.ts';
import type { FetchFacts } from '../server/site-audit/checks.ts';
import { normaliseAuditUrl, runAudit } from '../server/site-audit/run.ts';
import { topProblems } from '../shared/finder.ts';
import { BAD_HTML, GOOD_HTML, NOINDEX_HTML } from './audit-fixtures.ts';
import { queueIdle, setAuditRunner } from '../server/site-audit/queue.ts';
import { all, listMigrations, migrate, openDb, run } from '../server/db.ts';
import { REPO_ROOT } from '../server/config.ts';
import { Client, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------------------------------------- stub site

interface Seen {
  path: string;
  headers: IncomingHttpHeaders;
}
let stub: Server;
let port = 0;
const seen: Seen[] = [];
let robots = 'User-agent: *\nDisallow: /private\nSitemap: /sitemap.xml\n';

beforeAll(async () => {
  stub = createServer((req, res) => {
    const path = req.url ?? '/';
    seen.push({ path, headers: req.headers });
    const send = (status: number, body: string, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
      res.end(body);
    };
    if (path === '/robots.txt') return send(200, robots, { 'Content-Type': 'text/plain' });
    if (path === '/good') return setTimeout(() => send(200, GOOD_HTML, { 'Content-Security-Policy': "default-src 'self'", 'X-Content-Type-Options': 'nosniff' }), 150);
    if (path === '/bad') return send(200, BAD_HTML);
    if (path === '/noindex') return send(200, NOINDEX_HTML);
    if (path === '/missing') return send(404, 'Not found');
    if (path === '/private/page') return send(200, GOOD_HTML);
    if (path === '/to-metadata') return send(302, '', { Location: 'http://169.254.169.254/latest/meta-data/' });
    if (path === '/to-mapped') return send(301, '', { Location: `http://[::ffff:127.0.0.1]:${port}/good` });
    if (path === '/to-other-port') return send(302, '', { Location: 'http://127.0.0.1:9/good' });
    if (path === '/to-ftp') return send(302, '', { Location: 'ftp://example.com/' });
    if (path.startsWith('/loop')) return send(302, '', { Location: `/loop${Number(path.slice(5) || 0) + 1}` });
    if (path === '/hop') return send(301, '', { Location: '/good' });
    if (path === '/huge') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><body>${'x'.repeat(3 * 1024 * 1024)}</body></html>`);
      return;
    }
    if (path === '/slow') return; // never answers
    send(404, 'nope');
  });
  await new Promise<void>((r) => stub.listen(0, '127.0.0.1', r));
  const a = stub.address();
  port = typeof a === 'object' && a ? a.port : 0;
  process.env.STUDIO_AUDIT_TEST_ALLOW = `127.0.0.1:${port}`;
});

afterAll(async () => {
  delete process.env.STUDIO_AUDIT_TEST_ALLOW;
  stub.closeAllConnections();
  await new Promise<void>((r) => stub.close(() => r()));
});

const site = (p: string) => `http://127.0.0.1:${port}${p}`;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (err) {
    return err instanceof GuardError ? err.code : `other: ${String(err)}`;
  }
};

// ------------------------------------------------------------------------------------------- addresses

describe('blocked addresses (IPv4 and IPv6)', () => {
  test.each([
    '127.0.0.1', '127.9.9.9', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.10', '169.254.169.254', '100.64.0.1', '100.127.255.255',
    '0.0.0.0', '224.0.0.1', '239.255.255.250', '255.255.255.255', '198.18.0.1', '192.0.2.5', '203.0.113.9',
    '::', '::1', 'fe80::1', 'fe80::1%eth0', 'fc00::1', 'fd12:3456::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1',
    '::ffff:a9fe:a9fe', '::127.0.0.1', '64:ff9b::a00:1', '2001:db8::1', '2002:c0a8:101::1', '100::1', '[::1]'
  ])('%s is refused', (ip) => {
    expect(blockedReason(ip)).not.toBeNull();
  });

  test.each(['8.8.8.8', '93.184.216.34', '1.1.1.1', '2606:4700:4700::1111', '2404:6800:4009::200e', '::ffff:8.8.8.8', '172.32.0.1', '100.128.0.1'])('%s is allowed', (ip) => {
    expect(blockedReason(ip)).toBeNull();
  });

  test('parses IPv6 forms', () => {
    expect(parseIPv6('::ffff:127.0.0.1')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
    expect(parseIPv6('2001:db8::1')).toEqual([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]);
    expect(parseIPv6('nonsense')).toBeNull();
  });
});

describe('URL checks', () => {
  const lookup = (map: Record<string, string[]>) => async (host: string) => (map[host] ?? []).map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));

  test('only http(s), ports 80/443, no credentials, no local names', async () => {
    const allow = new Set<string>();
    expect(await code(checkUrl('ftp://example.com/', { allow }))).toBe('bad_url');
    expect(await code(checkUrl('file:///etc/passwd', { allow }))).toBe('bad_url');
    expect(await code(checkUrl('javascript:alert(1)', { allow }))).toBe('bad_url');
    expect(await code(checkUrl('https://user:pw@example.com/', { allow }))).toBe('bad_url');
    expect(await code(checkUrl('http://example.com:8080/', { allow, lookup: lookup({ 'example.com': ['93.184.216.34'] }) }))).toBe('blocked');
    expect(await code(checkUrl('http://localhost/', { allow }))).toBe('blocked');
    expect(await code(checkUrl('http://printer.local/', { allow }))).toBe('blocked');
    expect(await code(checkUrl('http://intranet/', { allow }))).toBe('blocked');
    expect(await code(checkUrl('https://example.com/', { allow, lookup: lookup({ 'example.com': ['93.184.216.34'] }) }))).toBe('ok');
  });

  test('IP literals in every spelling are checked', async () => {
    const allow = new Set<string>();
    for (const u of ['http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://127.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[::ffff:a9fe:a9fe]/', 'http://169.254.169.254/', 'http://[fd00::1]/']) {
      expect(await code(checkUrl(u, { allow })), u).toBe('blocked');
    }
  });

  test('a name that resolves to a private address (or a mix) is refused', async () => {
    const allow = new Set<string>();
    const l = lookup({ 'evil.example': ['10.0.0.5'], 'mixed.example': ['93.184.216.34', '127.0.0.1'], 'v6.example': ['::ffff:192.168.0.1'], 'none.example': [] });
    expect(await code(checkUrl('https://evil.example/', { allow, lookup: l }))).toBe('blocked');
    expect(await code(checkUrl('https://mixed.example/', { allow, lookup: l }))).toBe('blocked');
    expect(await code(checkUrl('https://v6.example/', { allow, lookup: l }))).toBe('blocked');
    expect(await code(checkUrl('https://none.example/', { allow, lookup: l }))).toBe('dns');
  });

  test('the test allow-list only accepts exact loopback host:port pairs', () => {
    expect([...testAllowList({ STUDIO_AUDIT_TEST_ALLOW: '127.0.0.1:4393, 10.0.0.1:80, example.com:443, [::1]:4392, 127.0.0.1' })]).toEqual(['127.0.0.1:4393', '[::1]:4392']);
    expect(testAllowList({}).size).toBe(0);
  });

  test('normalises typed addresses', () => {
    expect(normaliseAuditUrl('sample-gold.example/shop#top')).toBe('https://sample-gold.example/shop');
    expect(normaliseAuditUrl('javascript:alert(1)')).toBe('');
  });
});

describe('safeFetch against a stub site', () => {
  test('sends a generic User-Agent and never cookies or credentials', async () => {
    seen.length = 0;
    const res = await safeFetch(site('/good'));
    expect(res.status).toBe(200);
    const h = seen.find((s) => s.path === '/good')?.headers ?? {};
    expect(h['user-agent']).toBe('AAStudio/1.0 (website audit)');
    expect(h.cookie).toBeUndefined();
    expect(h.authorization).toBeUndefined();
  });

  test('follows a redirect and re-checks every hop', async () => {
    const res = await safeFetch(site('/hop'));
    expect(res.url).toBe(site('/good'));
    expect(res.redirects).toHaveLength(1);
    expect(await code(safeFetch(site('/to-metadata')))).toBe('blocked');
    expect(await code(safeFetch(site('/to-mapped')))).toBe('blocked');
    expect(await code(safeFetch(site('/to-other-port')))).toBe('blocked');
    expect(await code(safeFetch(site('/to-ftp')))).toBe('bad_url');
    expect(await code(safeFetch(site('/loop0')))).toBe('too_many_redirects');
  });

  test('caps the body at 2 MB and times out', async () => {
    const res = await safeFetch(site('/huge'));
    expect(res.truncated).toBe(true);
    expect(res.body.length).toBe(2 * 1024 * 1024);
    const t0 = Date.now();
    expect(await code(safeFetch(site('/slow'), { timeoutMs: 400 }))).toBe('timeout');
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});

describe('robots.txt', () => {
  test('longest match wins, Allow wins ties, our own group beats *', () => {
    const r = parseRobots('User-agent: *\nDisallow: /shop\nAllow: /shop/catalogue\n\nUser-agent: OtherBot\nDisallow: /\n# comment\nSitemap: https://x.example/sitemap.xml');
    expect(robotsAllows(r, '/')).toBe(true);
    expect(robotsAllows(r, '/shop/rings')).toBe(false);
    expect(robotsAllows(r, '/shop/catalogue/1')).toBe(true);
    expect(r.sitemaps).toEqual(['https://x.example/sitemap.xml']);
    const mine = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: AAStudio\nAllow: /\n');
    expect(robotsAllows(mine, '/anything')).toBe(true);
    const wild = parseRobots('User-agent: *\nDisallow: /*.pdf$\nDisallow: /tmp*\n');
    expect(robotsAllows(wild, '/menu.pdf')).toBe(false);
    expect(robotsAllows(wild, '/menu.pdf?x=1')).toBe(true);
    expect(robotsAllows(wild, '/tmpfiles')).toBe(false);
    expect(robotsAllows(parseRobots('User-agent: *\nDisallow:\n'), '/x')).toBe(true);
  });
});

function facts(over: Partial<FetchFacts> = {}): FetchFacts {
  return {
    requestedUrl: 'https://sample-gold.example/',
    finalUrl: 'https://sample-gold.example/',
    status: 200,
    ttfbMs: 300,
    htmlBytes: 3000,
    encodedBytes: 1200,
    contentEncoding: 'br',
    truncated: false,
    redirects: 0,
    headers: { 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'self'", 'x-content-type-options': 'nosniff' },
    httpRedirectsToHttps: true,
    robotsTxt: 'present',
    sitemap: true,
    faviconFile: false,
    year: 2026,
    ...over
  };
}

describe('analyser and score', () => {
  test('a well-built page scores high', () => {
    const html = analyseHtml(GOOD_HTML, 'https://sample-gold.example/');
    expect(html).toMatchObject({ h1Count: 1, ogTitle: true, ogImage: true, whatsapp: true, tel: true, maps: true, iconLink: true, images: 2, imagesWithAlt: 2, copyrightYear: 2026 });
    expect(html.jsonLdTypes).toContain('JewelryStore');
    const findings = evaluate(html, facts());
    expect(findings.filter((f) => f.status === 'fail')).toEqual([]);
    expect(scoreOf(findings)).toBeGreaterThanOrEqual(90);
  });

  test('an old, table-based page without contact links scores low with plain-English findings', () => {
    const html = analyseHtml(BAD_HTML, 'http://old-shop.example/');
    const findings = evaluate(html, facts({ requestedUrl: 'http://old-shop.example/', finalUrl: 'http://old-shop.example/', ttfbMs: 2500, contentEncoding: '', headers: {}, httpRedirectsToHttps: null, sitemap: false, robotsTxt: 'missing' }));
    const by = (id: string) => findings.find((f) => f.id === id);
    expect(by('viewport')?.status).toBe('fail');
    expect(by('https')?.status).toBe('fail');
    expect(by('whatsapp')?.status).toBe('fail');
    expect(by('legacy_tech')?.status).toBe('warn');
    expect(by('copyright')).toMatchObject({ status: 'warn', detail: 'Footer says 2016' });
    expect(by('image_alt')?.status).toBe('fail');
    expect(by('hsts')?.status).toBe('skip');
    expect(by('viewport')?.cost).toMatch(/phone/);
    expect(by('viewport')?.fix).toBeTruthy();
    expect(scoreOf(findings)).toBeLessThan(30);
    const top = topProblems(findings);
    expect(top).toHaveLength(3);
    expect(top[0]?.id).toBe('viewport');
  });

  test('noindex is a failure; copyright ranges use the latest year', () => {
    const findings = evaluate(analyseHtml(NOINDEX_HTML, 'https://x.example/'), facts());
    expect(findings.find((f) => f.id === 'indexable')?.status).toBe('fail');
    expect(copyrightYear('© 2015 - 2024 Sample')).toBe(2024);
    expect(copyrightYear('Copyright (c) 2019 Sample')).toBe(2019);
    expect(copyrightYear('No year here')).toBeNull();
  });
});

describe('runAudit (stub site)', () => {
  test('scores a real fetch, reads robots.txt and the sitemap line', async () => {
    const out = await runAudit(site('/good'));
    expect(out.error).toBe('');
    expect(out.finalUrl).toBe(site('/good'));
    expect(out.findings.find((f) => f.id === 'sitemap')?.status).toBe('pass');
    expect(out.findings.find((f) => f.id === 'https')?.status).toBe('fail');
    expect(out.score).toBeGreaterThan(40);
  });

  test('respects robots.txt Disallow', async () => {
    const out = await runAudit(site('/private/page'));
    expect(out.score).toBeNull();
    expect(out.error).toMatch(/robots\.txt/);
    expect(seen.some((s) => s.path === '/private/page')).toBe(false);
  });

  test('an error page or a blocked redirect is reported, not scored as a site', async () => {
    expect((await runAudit(site('/missing'))).score).toBe(0);
    const blocked = await runAudit(site('/to-metadata'));
    expect(blocked.score).toBeNull();
    expect(blocked.error).toMatch(/not a public website/);
  });
});

describe('audit API and queue', () => {
  let t: TestServer | null = null;
  afterEach(async () => {
    if (t) {
      await queueIdle(t.app.ctx);
      await t.close();
    }
    t = null;
  });

  test('needs a session', async () => {
    const s = await signedIn();
    t = s.t;
    const anon = new Client(s.t);
    expect((await anon.get('/api/audits')).status).toBe(401);
    expect((await anon.post('/api/audits', { url: site('/good') })).status).toBe(401);
    expect((await anon.post('/api/audits/bulk', { lead_ids: [1] })).status).toBe(401);
  });

  test('a single audit for a lead saves the score and a timeline entry', async () => {
    const s = await signedIn();
    t = s.t;
    const lead = await s.c.post('/api/leads', { business_name: 'Sample Gold House', phone: '+91 90000 00001', website: site('/good') });
    const res = await s.c.post('/api/audits', { url: site('/good'), lead_id: lead.json.lead.id });
    expect(res.status).toBe(200);
    await queueIdle(s.t.app.ctx);
    const report = await s.c.get(`/api/audits/${res.json.id}`);
    expect(report.json.audit.status).toBe('done');
    expect(report.json.top.length).toBeGreaterThan(0);
    const after = await s.c.get(`/api/leads/${lead.json.lead.id}`);
    expect(after.json.lead.website_score).toBe(report.json.audit.score);
    expect(after.json.activities.some((a: { summary: string }) => a.summary === `Website audited: ${report.json.audit.score}/100`)).toBe(true);
    const sent = await s.c.post(`/api/audits/${res.json.id}/sent`);
    expect(sent.json.status).toBe('audit_sent');
  });

  test('bad addresses are refused before queueing', async () => {
    const s = await signedIn();
    t = s.t;
    expect((await s.c.post('/api/audits', { url: 'javascript:alert(1)' })).status).toBe(400);
    expect((await s.c.post('/api/audits', { url: 'https://user:pw@example.com' })).status).toBe(400);
  });

  test('bulk audits run at most 3 at a time and skip leads without a website', async () => {
    const s = await signedIn();
    t = s.t;
    let running = 0;
    let peak = 0;
    setAuditRunner(s.t.app.ctx, async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 60));
      running--;
      return { score: 42, findings: [], finalUrl: 'https://x.example/', metrics: {}, error: '' };
    });
    const ids: number[] = [];
    for (let i = 0; i < 7; i++) ids.push((await s.c.post('/api/leads', { business_name: `Sample Shop ${i}`, website: `https://shop${i}.example/` })).json.lead.id);
    ids.push((await s.c.post('/api/leads', { business_name: 'No Site Sample' })).json.lead.id);
    const res = await s.c.post('/api/audits/bulk', { lead_ids: ids });
    expect(res.json.queued).toBe(7);
    expect(res.json.skipped).toEqual([{ id: ids[7], reason: 'no website' }]);
    await queueIdle(s.t.app.ctx);
    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBeGreaterThan(1);
    const list = await s.c.get(`/api/audits?batch=${res.json.batch}`);
    expect(list.json.batch).toMatchObject({ total: 7, done: 7 });
    expect((await s.c.get(`/api/leads/${ids[0]}`)).json.lead.website_score).toBe(42);
  });
});

describe('migration 007', () => {
  test('rebuilding leads keeps the timeline, the id counter and allows source osm', () => {
    const dir = mkdtempSync(path.join(REPO_ROOT, 'test-results', 'studio-unit-mig-'));
    const early = path.join(dir, 'early');
    mkdirSync(early);
    for (const f of listMigrations().filter((m) => m.id < 7)) copyFileSync(f.file, path.join(early, f.name));
    const db = openDb(path.join(dir, 'm.sqlite'));
    try {
      migrate(db, early);
      const now = new Date().toISOString();
      for (const n of ['A', 'B', 'C']) run(db, 'INSERT INTO leads (business_name, created_at, updated_at) VALUES (?, ?, ?)', n, now, now);
      run(db, 'DELETE FROM leads WHERE id = 3');
      run(db, "INSERT INTO activities (at, lead_id, kind, summary) VALUES (?, 1, 'note', 'kept')", now);
      migrate(db);
      expect(all(db, 'SELECT lead_id, summary FROM activities')).toEqual([{ lead_id: 1, summary: 'kept' }]);
      expect(all(db, 'PRAGMA foreign_key_check')).toEqual([]);
      const id = run(db, "INSERT INTO leads (business_name, source, created_at, updated_at) VALUES ('D', 'osm', ?, ?)", now, now).lastInsertRowid;
      expect(id).toBe(4);
      run(db, 'DELETE FROM leads WHERE id = 1');
      expect(all(db, 'SELECT * FROM activities')).toEqual([]);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
