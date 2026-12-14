// Builds the Studio request handler: security headers on every response, Host check, CSRF check on writes,
// server-side session + role check on every non-public /api route, JSON body limits, safe JSON errors.
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { openDb, migrate } from './db.ts';
import type { StudioConfig } from './config.ts';
import { Router, isReply } from './router.ts';
import type { AppContext, AuthUser, Ctx, Method } from './router.ts';
import { HttpError, badRequest, errorBody, forbidden, notFound, tooLarge, unauthorized } from './errors.ts';
import { checkCsrf, checkHost, isRemoteRequest, setSecurityHeaders } from './security.ts';
import { checkSession, clearSessionCookie, cookieName, readCookie } from './auth/sessions.ts';
import { serveStatic } from './static.ts';
import { registerRoutes } from './routes/index.ts';
import { handlePreview } from './sitegen/preview.ts';

export interface StudioApp {
  ctx: AppContext;
  router: Router;
  handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
  close: () => void;
}

const METHODS: Method[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

async function readJsonBody(req: IncomingMessage, limit: number): Promise<unknown> {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > limit) {
    req.resume();
    throw tooLarge();
  }
  const chunks: Buffer[] = [];
  let size = 0;
  let over = false;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) over = true;
    else chunks.push(chunk);
    if (size > limit * 8) break;
  }
  if (over) throw tooLarge();
  if (!size) return undefined;
  const type = String(req.headers['content-type'] ?? '');
  if (!/^application\/json\b/i.test(type)) throw new HttpError(415, 'unsupported_media_type', 'Send JSON (Content-Type: application/json).');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw badRequest('The request body is not valid JSON.');
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  if (res.headersSent) return;
  const text = JSON.stringify(body ?? {});
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text), ...headers });
  res.end(text);
}

export function createApp(config: StudioConfig): StudioApp {
  mkdirSync(config.dataDir, { recursive: true });
  const db = openDb(config.dbPath);
  migrate(db);
  const ctxBase: AppContext = { db, config, now: config.now, pendingTotp: new Map() };
  const router = new Router();
  registerRoutes(router);

  async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    const method = (req.method ?? 'GET').toUpperCase();
    const cookies: string[] = [];
    try {
      if (!METHODS.includes(method as Method)) throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
      const found = router.match(method, url.pathname);
      if (!found) throw notFound('No such API route.');
      if ('allowed' in found) throw new HttpError(405, 'method_not_allowed', 'Method not allowed.', undefined, { Allow: found.allowed.join(', ') });
      const { route, params } = found;

      if (method !== 'GET') checkCsrf(req, config);

      const name = cookieName(config.port);
      const token = readCookie(req, name);
      let user: AuthUser | null = null;
      let sessionId: number | null = null;
      if (route.access === 'session') {
        const s = checkSession(db, token, ctxBase.now());
        if (!s.ok) {
          if (token) cookies.push(clearSessionCookie(config.port, isRemoteRequest(req, config)));
          throw unauthorized(
            s.reason === 'idle'
              ? 'You were signed out after 30 minutes without activity. Sign in again.'
              : s.reason === 'expired'
                ? 'Sessions last 12 hours at most. Sign in again.'
                : 'Please sign in.'
          );
        }
        user = s.user;
        sessionId = s.sessionId;
        if (!route.roles.includes(user.role)) throw forbidden('Your role cannot do this.');
      } else if (token) {
        const s = checkSession(db, token, ctxBase.now(), false);
        if (s.ok) {
          user = s.user;
          sessionId = s.sessionId;
        }
      }

      const body = method === 'GET' ? undefined : await readJsonBody(req, route.bodyLimit);
      const ctx: Ctx = {
        app: ctxBase,
        req,
        method: method as Method,
        url,
        params,
        query: url.searchParams,
        body,
        user,
        sessionId,
        userAgent: String(req.headers['user-agent'] ?? '').slice(0, 160),
        setCookie: (c) => cookies.push(c)
      };
      const result = await route.handler(ctx);
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      if (isReply(result)) {
        if (result.raw !== null) {
          const buf = typeof result.raw === 'string' ? Buffer.from(result.raw, 'utf8') : result.raw;
          res.writeHead(result.status, { 'Content-Length': buf.length, ...result.headers });
          res.end(buf);
        } else sendJson(res, result.status, result.body, result.headers);
      } else sendJson(res, 200, result);
    } catch (err) {
      if (cookies.length && !res.headersSent) res.setHeader('Set-Cookie', cookies);
      if (err instanceof HttpError) {
        sendJson(res, err.status, errorBody(err), err.headers);
      } else {
        const id = randomUUID();
        // Full detail stays in the local console only; the browser gets a reference id.
        console.error(`[studio] internal error ${id}:`, err);
        sendJson(res, 500, { error: { code: 'internal', message: `Something went wrong (ref ${id.slice(0, 8)}). Check the Studio console.` } });
      }
    }
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    setSecurityHeaders(res);
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      sendJson(res, 400, { error: { code: 'bad_request', message: 'Bad URL.' } });
      return;
    }
    try {
      checkHost(req, config);
    } catch (err) {
      if (err instanceof HttpError) sendJson(res, err.status, errorBody(err));
      return;
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    // Site generator preview (/preview/<siteId>/<token>/<path>): token bound to a live session, served with the
    // generated site's CSP plus `sandbox`. See server/sitegen/preview.ts. Before the dev check so Vite can proxy it.
    if (url.pathname.startsWith('/preview/')) {
      handlePreview(ctxBase, req, res, url);
      return;
    }
    if (config.dev) {
      sendJson(res, 404, { error: { code: 'not_found', message: 'Dev mode: open the UI from Vite at http://127.0.0.1:5173.' } });
      return;
    }
    serveStatic(config.distDir, url.pathname, (req.method ?? 'GET').toUpperCase(), res);
  }

  return {
    ctx: ctxBase,
    router,
    handle,
    close: () => db.close()
  };
}
