// A tiny router. Routes are declared with an access level and allowed roles; the route table is exported so
// tests can prove every non-public route rejects anonymous requests.
import type { IncomingMessage } from 'node:http';
import type { DB } from './db.ts';
import type { StudioConfig } from './config.ts';
import type { Role } from '../shared/constants.ts';
import { ROLES } from '../shared/constants.ts';
import { forbidden, unauthorized } from './errors.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type Access = 'public' | 'session';

export interface AuthUser {
  id: number;
  username: string;
  role: Role;
}

export interface PendingTotp {
  secret: string;
  expiresAt: number;
  userId: number | null;
}

export interface AppContext {
  db: DB;
  config: StudioConfig;
  now: () => number;
  /** Short-lived TOTP secrets waiting for their first valid code (setup and TOTP reset). Memory only. */
  pendingTotp: Map<string, PendingTotp>;
}

export interface Ctx {
  app: AppContext;
  req: IncomingMessage;
  method: Method;
  url: URL;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  user: AuthUser | null;
  sessionId: number | null;
  userAgent: string;
  /** Adds a Set-Cookie header to the response. */
  setCookie: (cookie: string) => void;
}

const REPLY = Symbol('studio-reply');
export interface Reply {
  [REPLY]: true;
  status: number;
  body: unknown;
  raw: string | Buffer | null;
  headers: Record<string, string>;
}

/** JSON reply with a status and optional headers. */
export function reply(status: number, body: unknown, headers: Record<string, string> = {}): Reply {
  return { [REPLY]: true, status, body, raw: null, headers };
}

/** Non-JSON reply (CSV, file download). */
export function rawReply(body: string | Buffer, contentType: string, headers: Record<string, string> = {}, status = 200): Reply {
  return { [REPLY]: true, status, body: null, raw: body, headers: { 'Content-Type': contentType, ...headers } };
}

export function isReply(x: unknown): x is Reply {
  return !!x && typeof x === 'object' && REPLY in (x as object);
}

export type Handler = (ctx: Ctx) => unknown | Promise<unknown>;

export interface RouteOpts {
  /** 'session' (default) needs a valid signed-in session. 'public' is only for status, setup and login. */
  access?: Access;
  /** Roles allowed. Default: all roles for GET, owner and collaborator for writes. */
  roles?: Role[];
  /** Maximum JSON body size in bytes (default 64 KB). */
  bodyLimit?: number;
}

export interface Route {
  method: Method;
  path: string;
  access: Access;
  roles: Role[];
  bodyLimit: number;
  handler: Handler;
  segments: string[];
}

export const DEFAULT_BODY_LIMIT = 64 * 1024;

export class Router {
  routes: Route[] = [];

  add(method: Method, path: string, handler: Handler, opts: RouteOpts = {}): void {
    if (!path.startsWith('/api/')) throw new Error(`Route must start with /api/: ${path}`);
    const access = opts.access ?? 'session';
    const roles = opts.roles ?? (method === 'GET' ? [...ROLES] : ['owner', 'collaborator']);
    const dup = this.routes.find((r) => r.method === method && r.path === path);
    if (dup) throw new Error(`Duplicate route ${method} ${path}`);
    this.routes.push({ method, path, access, roles, bodyLimit: opts.bodyLimit ?? DEFAULT_BODY_LIMIT, handler, segments: path.split('/').filter(Boolean) });
  }

  get(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add('GET', path, handler, opts);
  }
  post(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add('POST', path, handler, opts);
  }
  put(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add('PUT', path, handler, opts);
  }
  patch(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add('PATCH', path, handler, opts);
  }
  delete(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add('DELETE', path, handler, opts);
  }

  /** Finds a route. Static segments win over :params at the same position. */
  match(method: string, pathname: string): { route: Route; params: Record<string, string> } | { allowed: Method[] } | null {
    const parts = pathname.split('/').filter(Boolean).map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return '\u0000';
      }
    });
    const candidates: Array<{ route: Route; params: Record<string, string>; score: number }> = [];
    for (const route of this.routes) {
      if (route.segments.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let score = 0;
      let ok = true;
      for (let i = 0; i < parts.length; i++) {
        const seg = route.segments[i] as string;
        const part = parts[i] as string;
        if (seg.startsWith(':')) params[seg.slice(1)] = part;
        else if (seg === part) score += 1;
        else {
          ok = false;
          break;
        }
      }
      if (ok) candidates.push({ route, params, score });
    }
    if (!candidates.length) return null;
    const forMethod = candidates.filter((c) => c.route.method === method).sort((a, b) => b.score - a.score);
    const best = forMethod[0];
    if (best) {
      // A static match for another method must not be shadowed by a param route for this one.
      const topScore = Math.max(...candidates.map((c) => c.score));
      if (best.score === topScore) return { route: best.route, params: best.params };
    }
    const topScore = Math.max(...candidates.map((c) => c.score));
    const allowed = [...new Set(candidates.filter((c) => c.score === topScore).map((c) => c.route.method))];
    return { allowed };
  }
}

/** Throws 401/403 unless the request has a user with one of the roles. */
export function requireRole(ctx: Ctx, roles: readonly Role[]): AuthUser {
  if (!ctx.user) throw unauthorized();
  if (!roles.includes(ctx.user.role)) throw forbidden('Your role cannot do this.');
  return ctx.user;
}

/** The signed-in user (for handlers on session routes). */
export function currentUser(ctx: Ctx): AuthUser {
  if (!ctx.user) throw unauthorized();
  return ctx.user;
}
