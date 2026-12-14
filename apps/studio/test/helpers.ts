// Test harness: boots Studio in-process on an ephemeral 127.0.0.1 port with a throwaway data folder and a
// temp copy of business.json, plus a tiny cookie-keeping HTTP client and a TOTP code generator.
import { createServer, request } from 'node:http';
import type { Server } from 'node:http';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createApp } from '../server/app.ts';
import type { StudioApp } from '../server/app.ts';
import { REPO_ROOT, resolveConfig } from '../server/config.ts';
import { base32Decode, hotp, timeStep } from '../server/auth/totp.ts';

export const PASSWORD = 'correct horse battery staple';

export interface TestServer {
  base: string;
  port: number;
  app: StudioApp;
  dir: string;
  businessPath: string;
  clock: { now: number };
  server: Server;
  close: () => Promise<void>;
}

export async function startTestServer(opts: { editBusiness?: (b: Record<string, any>) => void; env?: Record<string, string> } = {}): Promise<TestServer> {
  const root = path.join(REPO_ROOT, 'test-results', 'studio-unit');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(path.join(root, 'run-'));
  const businessPath = path.join(dir, 'business.json');
  copyFileSync(path.join(REPO_ROOT, 'content', 'business.json'), businessPath);
  if (opts.editBusiness) {
    const b = JSON.parse(readFileSync(businessPath, 'utf8')) as Record<string, any>;
    opts.editBusiness(b);
    writeFileSync(businessPath, `${JSON.stringify(b, null, 2)}\n`);
  }
  const clock = { now: Date.now() };
  const config = resolveConfig({
    env: { STUDIO_DATA_DIR: path.join(dir, 'data'), STUDIO_BUSINESS_JSON: businessPath, STUDIO_PORT: '0', ...opts.env },
    now: () => clock.now
  });
  const app = createApp(config);
  const server = createServer((req, res) => {
    void app.handle(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  config.port = port;
  return {
    base: `http://127.0.0.1:${port}`,
    port,
    app,
    dir,
    businessPath,
    clock,
    server,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      app.close();
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        /* Windows may hold the WAL file briefly; the folder is under test-results/ anyway */
      }
    }
  };
}

export interface Res {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  text: string;
  json: any;
}

/** Raw request with full header control (Origin, Sec-Fetch-Site, Host). */
export function rawRequest(port: number, method: string, urlPath: string, headers: Record<string, string> = {}, body?: string): Promise<Res> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path: urlPath, headers: { ...headers, ...(body !== undefined ? { 'Content-Length': String(Buffer.byteLength(body)) } : {}) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
        resolve({ status: res.statusCode ?? 0, headers: res.headers as Res['headers'], text, json });
      });
    });
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** Browser-like client: keeps the session cookie and sends X-Studio + same-origin Origin on writes. */
export class Client {
  t: TestServer;
  cookie = '';
  secret = '';
  lastStep = 0;
  recoveryCodes: string[] = [];
  /** Headers sent on every request (remote-access tests send Tailscale's Host and identity headers). */
  baseHeaders: Record<string, string> = {};
  /** Origin sent on writes. Empty means the local address. */
  origin = '';

  constructor(t: TestServer) {
    this.t = t;
  }

  async req(method: string, urlPath: string, body?: unknown, extra: Record<string, string> = {}): Promise<Res> {
    const headers: Record<string, string> = { Accept: 'application/json', ...this.baseHeaders, ...extra };
    if (this.cookie) headers.Cookie = this.cookie;
    if (method !== 'GET') {
      headers['X-Studio'] = '1';
      headers.Origin = this.origin || this.t.base;
      headers['Sec-Fetch-Site'] = 'same-origin';
    }
    let payload: string | undefined;
    if (body !== undefined) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
    }
    const res = await rawRequest(this.t.port, method, urlPath, headers, payload);
    const setCookie = res.headers['set-cookie'];
    for (const c of Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : []) {
      const [pair] = c.split(';');
      const [, value] = (pair ?? '').split('=');
      this.cookie = value ? (pair as string) : '';
    }
    return res;
  }

  get(p: string) {
    return this.req('GET', p);
  }
  post(p: string, body: unknown = {}) {
    return this.req('POST', p, body);
  }
  put(p: string, body: unknown) {
    return this.req('PUT', p, body);
  }
  del(p: string) {
    return this.req('DELETE', p);
  }

  /** A valid, not-yet-used TOTP code (moves the test clock forward when needed). */
  code(): string {
    let step = Math.max(timeStep(this.t.clock.now), this.lastStep + 1);
    if (step > timeStep(this.t.clock.now) + 1) {
      this.t.clock.now += 30_000;
      step = Math.max(timeStep(this.t.clock.now), this.lastStep + 1);
    }
    this.lastStep = step;
    return hotp(base32Decode(this.secret), step);
  }

  async setup(password = PASSWORD): Promise<void> {
    const start = await this.post('/api/auth/setup/start');
    if (start.status !== 200) throw new Error(`setup/start ${start.status} ${start.text}`);
    this.secret = start.json.secret;
    const finish = await this.post('/api/auth/setup/finish', { setupId: start.json.setupId, password, code: this.code() });
    if (finish.status !== 200) throw new Error(`setup/finish ${finish.status} ${finish.text}`);
    this.recoveryCodes = finish.json.recoveryCodes;
  }

  async login(password = PASSWORD): Promise<Res> {
    return this.post('/api/auth/login', { password, code: this.code() });
  }
}

export async function signedIn(opts: Parameters<typeof startTestServer>[0] = {}): Promise<{ t: TestServer; c: Client }> {
  const t = await startTestServer(opts);
  const c = new Client(t);
  await c.setup();
  return { t, c };
}

export function line(description: string, rupees: number, qty = 1, extra: Record<string, unknown> = {}) {
  return { description, sac: '998314', qty, unit_paise: Math.round(rupees * 100), source_id: '', est_hours: 0, ...extra };
}

export async function makeClient(c: Client, data: Record<string, unknown> = {}): Promise<number> {
  const res = await c.post('/api/clients', { business_name: 'Test Jewellers', contact_name: 'Test Owner', phone: '+91 00000 00001', email: 'owner@example.com', city: 'Mumbai', state: 'Maharashtra', industry: 'jewellers', ...data });
  if (res.status !== 200) throw new Error(`client create ${res.status} ${res.text}`);
  return res.json.client.id as number;
}
