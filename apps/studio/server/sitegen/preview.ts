// Live preview of a generated client site, served by Studio at /preview/<siteId>/<token>/<path>.
//
// Why a token in the path: the preview runs in <iframe sandbox> without allow-same-origin, plus a `sandbox`
// CSP on every response, so the generated pages get an opaque origin and can never read Studio's cookies,
// storage or DOM. Requests from an opaque origin do not reliably carry Studio's SameSite=Strict cookie (and
// fonts are always fetched in CORS mode without credentials), so each build gets a random 192-bit token
// instead. The token is bound to the session that built it: when that session is signed out, revoked, idle
// for 30 minutes or older than 12 hours, the preview stops working (401). Builds live in memory only.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { CSP_HEADER } from '@aa/sitegen';
import type { GeneratedFile } from '@aa/sitegen';
import { one } from '../db.ts';
import type { AppContext } from '../router.ts';
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from '../../shared/constants.ts';

/**
 * The generated site's own strict CSP, with three changes for the preview only: `sandbox` (opaque origin,
 * scripts allowed so filters and the enquiry list work, popups allowed so WhatsApp and Maps links can be
 * tested in a new tab), frame-ancestors 'self' instead of 'none' (Studio frames it), and no
 * upgrade-insecure-requests (Studio is plain http on 127.0.0.1).
 */
export const PREVIEW_CSP = [
  'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox',
  CSP_HEADER.replace("frame-ancestors 'none'", "frame-ancestors 'self'").replace(/;\s*upgrade-insecure-requests/, '')
].join('; ');
if (!PREVIEW_CSP.includes("frame-ancestors 'self'") || PREVIEW_CSP.includes('upgrade-insecure-requests')) {
  throw new Error('PREVIEW_CSP: the generated site CSP changed shape; update server/sitegen/preview.ts');
}

const MAX_BUILDS = 8;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const SEGMENT_RE = /^[A-Za-z0-9_][A-Za-z0-9 ._()-]*$/;

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  woff2: 'font/woff2',
  csv: 'text/csv; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  toml: 'text/plain; charset=utf-8',
  md: 'text/plain; charset=utf-8'
};

interface Build {
  siteId: number;
  sessionId: number;
  files: Map<string, Buffer>;
  lastUsed: number;
}

const stores = new WeakMap<AppContext, Map<string, Build>>();

function store(app: AppContext): Map<string, Build> {
  let s = stores.get(app);
  if (!s) {
    s = new Map();
    stores.set(app, s);
  }
  return s;
}

/** Keeps a build in memory and returns its URL. Replaces the previous build of the same site in the same session. */
export function storePreview(app: AppContext, siteId: number, sessionId: number, files: GeneratedFile[]): string {
  const s = store(app);
  for (const [token, b] of s) if (b.siteId === siteId && b.sessionId === sessionId) s.delete(token);
  while (s.size >= MAX_BUILDS) {
    const oldest = [...s.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
    if (!oldest) break;
    s.delete(oldest[0]);
  }
  const token = randomBytes(24).toString('base64url');
  const map = new Map<string, Buffer>();
  for (const f of files) map.set(f.path, typeof f.content === 'string' ? Buffer.from(f.content, 'utf8') : Buffer.from(f.content));
  s.set(token, { siteId, sessionId, files: map, lastUsed: app.now() });
  return `/preview/${siteId}/${token}/index.html`;
}

/** Forgets every build of a site (after the site is deleted). */
export function dropPreviews(app: AppContext, siteId: number): void {
  const s = store(app);
  for (const [token, b] of s) if (b.siteId === siteId) s.delete(token);
}

function sessionLive(app: AppContext, sessionId: number): boolean {
  const row = one<{ created_at: number; last_seen_at: number; revoked_at: number | null }>(app.db, 'SELECT created_at, last_seen_at, revoked_at FROM sessions WHERE id = ?', sessionId);
  if (!row || row.revoked_at) return false;
  const now = app.now();
  return now - row.created_at <= SESSION_ABSOLUTE_MS && now - row.last_seen_at <= SESSION_IDLE_MS;
}

function plain(res: ServerResponse, status: number, text: string, extra: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(text);
}

/** Handles GET/HEAD /preview/<siteId>/<token>/<path>. Security headers were already set by the app. */
export function handlePreview(app: AppContext, req: IncomingMessage, res: ServerResponse, url: URL): void {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    plain(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    return;
  }
  const parts = url.pathname.split('/').slice(2);
  const [idPart = '', token = '', ...rest] = parts;
  if (!/^\d{1,12}$/.test(idPart) || !TOKEN_RE.test(token)) {
    plain(res, 404, 'Not found');
    return;
  }
  const s = store(app);
  const build = s.get(token);
  if (!build || build.siteId !== Number(idPart)) {
    plain(res, 404, 'This preview has expired. Build it again in Studio.');
    return;
  }
  if (!sessionLive(app, build.sessionId)) {
    s.delete(token);
    plain(res, 401, 'Sign in to Studio again, then rebuild the preview.');
    return;
  }
  build.lastUsed = app.now();
  let segments: string[];
  try {
    segments = rest.map((p) => decodeURIComponent(p));
  } catch {
    plain(res, 400, 'Bad path');
    return;
  }
  if (!segments.length || (segments.length === 1 && segments[0] === '')) segments = ['index.html'];
  if (!segments.every((p) => SEGMENT_RE.test(p))) {
    plain(res, 404, 'Not found');
    return;
  }
  const filePath = segments.join('/');
  let body = build.files.get(filePath);
  let status = 200;
  let ext = (/\.([a-z0-9]+)$/i.exec(filePath)?.[1] ?? '').toLowerCase();
  if (!body) {
    body = build.files.get('404.html');
    status = 404;
    ext = 'html';
    if (!body) {
      plain(res, 404, 'Not found');
      return;
    }
  }
  // Overrides of the Studio defaults set in setSecurityHeaders(), for this route only.
  res.setHeader('Content-Security-Policy', PREVIEW_CSP);
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  // The sandboxed page has an opaque origin, so its own CSS, scripts and images are cross-origin requests.
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  if (ext === 'woff2') res.setHeader('Access-Control-Allow-Origin', 'null');
  res.writeHead(status, {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  });
  res.end(method === 'HEAD' ? undefined : body);
}
