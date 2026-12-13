// One website audit: robots.txt first, then the page (through the SSRF guard, redirects re-checked and
// re-checked against robots.txt), then a few small requests (http:// probe, sitemap, favicon). Polite: at
// most about six requests to the site, one at a time. Nothing from the page is stored except the findings.
import type { AuditFinding } from '../../shared/finder.ts';
import { GuardError, safeFetch } from '../netguard.ts';
import type { GuardOptions } from '../netguard.ts';
import { analyseHtml } from './html.ts';
import { parseRobots, robotsAllows } from './robots.ts';
import type { Robots } from './robots.ts';
import { evaluate, fatalFinding, scoreOf } from './checks.ts';

export interface AuditOutcome {
  /** null when the page could not be checked (robots.txt, blocked or invalid address). */
  score: number | null;
  findings: AuditFinding[];
  finalUrl: string;
  metrics: Record<string, number | string | boolean>;
  /** Plain-English reason when score is null or the site did not load. */
  error: string;
}

export interface RunOptions extends GuardOptions {
  /** Studio clock (ms), for the copyright-year check. */
  now?: number;
  timeoutMs?: number;
}

/** "example.com/shop" -> "https://example.com/shop". Returns '' when it cannot be a web address. */
export function normaliseAuditUrl(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s.replace(/^\/+/, '')}`;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    u.hash = '';
    return u.href.slice(0, 500);
  } catch {
    return '';
  }
}

export async function runAudit(rawUrl: string, opts: RunOptions = {}): Promise<AuditOutcome> {
  const year = new Date(opts.now ?? Date.now()).getFullYear();
  const robotsCache = new Map<string, { robots: Robots | null; state: 'present' | 'missing' | 'error' }>();
  const guard: GuardOptions = { ...(opts.lookup ? { lookup: opts.lookup } : {}), ...(opts.allow ? { allow: opts.allow } : {}) };

  const robotsFor = async (origin: string) => {
    const hit = robotsCache.get(origin);
    if (hit) return hit;
    let entry: { robots: Robots | null; state: 'present' | 'missing' | 'error' };
    try {
      const res = await safeFetch(`${origin}/robots.txt`, { ...guard, timeoutMs: 6000, maxBytes: 512 * 1024, accept: 'text/plain,*/*;q=0.5' });
      if (res.status >= 200 && res.status < 300) entry = { robots: parseRobots(res.body.toString('utf8')), state: 'present' };
      else if (res.status >= 400 && res.status < 500) entry = { robots: null, state: 'missing' };
      else entry = { robots: { groups: [{ agents: ['*'], rules: [{ allow: false, path: '/' }] }], sitemaps: [] }, state: 'error' };
    } catch (err) {
      if (err instanceof GuardError && (err.code === 'blocked' || err.code === 'bad_url')) throw err;
      // Unreachable robots.txt: RFC 9309 says assume "disallow all". The page request will tell us why.
      entry = { robots: null, state: 'error' };
    }
    robotsCache.set(origin, entry);
    return entry;
  };

  const beforeHop = async (url: URL) => {
    const r = await robotsFor(url.origin);
    if (r.state === 'error' && r.robots) throw new GuardError('robots', 'robots.txt could not be read (server error), so the page was not fetched.');
    if (r.robots && !robotsAllows(r.robots, `${url.pathname}${url.search}`)) throw new GuardError('robots', 'The website\'s robots.txt asks automated tools not to read this page, so Studio did not.');
  };

  const metrics: Record<string, number | string | boolean> = {};
  let page;
  try {
    page = await safeFetch(rawUrl, { ...guard, beforeHop, ...(opts.timeoutMs ? { timeoutMs: opts.timeoutMs } : {}) });
  } catch (err) {
    if (!(err instanceof GuardError)) throw err;
    metrics.error_code = err.code;
    if (err.code === 'robots' || err.code === 'blocked' || err.code === 'bad_url') return { score: null, findings: [], finalUrl: '', metrics, error: err.message };
    if (err.code === 'tls') return { score: 0, findings: [fatalFinding('The secure (HTTPS) certificate is broken', err.message, 'tls')], finalUrl: '', metrics, error: err.message };
    return { score: 0, findings: [fatalFinding('The website does not load', err.message, 'down')], finalUrl: '', metrics, error: err.message };
  }

  metrics.status = page.status;
  metrics.ttfb_ms = page.ttfbMs;
  metrics.download_ms = page.totalMs;
  metrics.html_bytes = page.decodedBytes;
  metrics.transfer_bytes = page.encodedBytes;
  metrics.redirects = page.redirects.length;
  metrics.truncated = page.truncated;
  const type = (page.headers['content-type'] ?? '').toLowerCase();
  if (page.status >= 400) {
    const msg = `The home page answers with an error (HTTP ${page.status}).`;
    return { score: 0, findings: [fatalFinding('The home page shows an error', msg, 'error_page')], finalUrl: page.url, metrics, error: msg };
  }
  if (page.status < 200 || page.status >= 300 || (type && !/html|xml/.test(type))) {
    const msg = `The address did not return a web page (HTTP ${page.status}${type ? `, ${type.split(';')[0]}` : ''}).`;
    return { score: 0, findings: [fatalFinding('The address does not show a web page', msg, 'error_page')], finalUrl: page.url, metrics, error: msg };
  }

  const final = new URL(page.url);
  const html = analyseHtml(page.body.toString('utf8'), page.url);

  // Does http:// move people to https://? (headers only, no body read)
  let httpRedirectsToHttps: boolean | null = null;
  if (final.protocol === 'https:') {
    try {
      const probe = await safeFetch(`http://${final.host}${final.pathname}`, { ...guard, timeoutMs: 5000, followRedirects: false, headersOnly: true });
      const loc = probe.headers.location ?? '';
      httpRedirectsToHttps = probe.status >= 300 && probe.status < 400 ? /^https:\/\//i.test(new URL(loc, `http://${final.host}`).href) : false;
    } catch {
      httpRedirectsToHttps = null;
    }
  }

  const robots = await robotsFor(final.origin).catch(() => ({ robots: null, state: 'error' as const }));
  let sitemap = !!robots.robots?.sitemaps.length;
  if (!sitemap && (!robots.robots || robotsAllows(robots.robots, '/sitemap.xml'))) {
    try {
      const sm = await safeFetch(`${final.origin}/sitemap.xml`, { ...guard, timeoutMs: 5000, maxBytes: 64 * 1024, accept: 'application/xml,text/xml;q=0.9,*/*;q=0.5' });
      sitemap = sm.status >= 200 && sm.status < 300 && /<(urlset|sitemapindex)\b/i.test(sm.body.toString('utf8'));
    } catch {
      sitemap = false;
    }
  }
  let faviconFile = false;
  if (!html.iconLink && (!robots.robots || robotsAllows(robots.robots, '/favicon.ico'))) {
    try {
      const fav = await safeFetch(`${final.origin}/favicon.ico`, { ...guard, timeoutMs: 5000, maxBytes: 64 * 1024, accept: 'image/*' });
      faviconFile = fav.status >= 200 && fav.status < 300 && fav.decodedBytes > 0 && /image|icon|octet-stream/i.test(fav.headers['content-type'] ?? 'image');
    } catch {
      faviconFile = false;
    }
  }

  const findings = evaluate(html, {
    requestedUrl: rawUrl,
    finalUrl: page.url,
    status: page.status,
    ttfbMs: page.ttfbMs,
    htmlBytes: page.decodedBytes,
    encodedBytes: page.encodedBytes,
    contentEncoding: page.contentEncoding,
    truncated: page.truncated,
    redirects: page.redirects.length,
    headers: page.headers,
    httpRedirectsToHttps,
    robotsTxt: robots.state,
    sitemap,
    faviconFile,
    year
  });
  return { score: scoreOf(findings), findings, finalUrl: page.url, metrics, error: '' };
}
