// Security headers, Host allow-list (DNS-rebinding guard) and CSRF checks.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { allowedHosts, allowedOrigins, VITE_DEV_PORT } from './config.ts';
import type { StudioConfig } from './config.ts';
import { HttpError } from './errors.ts';

/**
 * CSP for the UI. No inline scripts. Styles come from the built CSS file only: React style props are
 * applied through the CSSOM, which CSP does not block, so 'unsafe-inline' is not needed.
 * img-src allows data: and blob: for QR codes; frame-src 'self' is reserved for wave-2 previews.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'"
].join('; ');

export function setSecurityHeaders(res: ServerResponse): void {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

/** Rejects requests whose Host is not 127.0.0.1/localhost on our port (blocks DNS rebinding). */
export function checkHost(req: IncomingMessage, cfg: StudioConfig): void {
  const host = (req.headers.host ?? '').toLowerCase();
  const hosts = allowedHosts(cfg);
  if (cfg.dev) hosts.push(`127.0.0.1:${VITE_DEV_PORT}`, `localhost:${VITE_DEV_PORT}`);
  if (!hosts.includes(host)) throw new HttpError(421, 'bad_host', 'Studio only answers on 127.0.0.1.');
}

/**
 * Mutating requests need X-Studio: 1 (a custom header forces a CORS preflight that we never approve) and a
 * same-origin Origin. When the browser sends Origin "null" or none, Sec-Fetch-Site must say same-origin.
 */
export function checkCsrf(req: IncomingMessage, cfg: StudioConfig): void {
  if (req.headers['x-studio'] !== '1') throw new HttpError(403, 'csrf', 'Missing X-Studio header.');
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') throw new HttpError(403, 'csrf', 'Cross-site request refused.');
  if (origin && origin !== 'null') {
    if (!allowedOrigins(cfg).includes(origin)) throw new HttpError(403, 'csrf', 'Cross-origin request refused.');
    return;
  }
  if (site !== 'same-origin') throw new HttpError(403, 'csrf', 'Request origin could not be verified.');
}
