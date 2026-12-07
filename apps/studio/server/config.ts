// Configuration: a tiny .env loader (no package) and the resolved Studio settings.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const STUDIO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_ROOT = path.resolve(STUDIO_DIR, '..', '..');
export const MIGRATIONS_DIR = path.join(STUDIO_DIR, 'server', 'migrations');

/** The only address Studio listens on. Studio is a local tool; it must never be reachable from the network. */
export const BIND_HOST = '127.0.0.1';
export const DEFAULT_PORT = 4310;
/** Vite dev server port (only allowed as an Origin in --dev mode). */
export const VITE_DEV_PORT = 5173;

/**
 * Parses KEY=value lines. Supports comments (#), blank lines, optional `export `, and single or double
 * quoted values (double quotes understand \n). No variable expansion, no multi-line values.
 */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1] as string;
    let value = (m[2] ?? '').trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"');
    } else if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
      value = value.slice(1, -1);
    } else {
      const hash = value.indexOf(' #');
      if (hash >= 0) value = value.slice(0, hash).trim();
    }
    out[key] = value;
  }
  return out;
}

/**
 * Reads apps/studio/.env, then <repo>/.env, if present (see apps/studio/.env.example). Values already in the
 * environment win, then the first file that sets a key.
 */
export function loadDotEnv(files: string | string[] = [path.join(STUDIO_DIR, '.env'), path.join(REPO_ROOT, '.env')], env: NodeJS.ProcessEnv = process.env): void {
  for (const file of Array.isArray(files) ? files : [files]) {
    if (!existsSync(file)) continue;
    const parsed = parseEnv(readFileSync(file, 'utf8'));
    for (const [k, v] of Object.entries(parsed)) {
      if (env[k] === undefined) env[k] = v;
    }
  }
}

export interface StudioConfig {
  dataDir: string;
  dbPath: string;
  backupsDir: string;
  port: number;
  dev: boolean;
  businessJsonPath: string;
  distDir: string;
  version: string;
  /** Milliseconds since epoch. Injectable so tests can move the clock. */
  now: () => number;
}

function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(path.join(STUDIO_DIR, 'package.json'), 'utf8')) as { version?: string };
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export function resolveConfig(opts: { dev?: boolean; env?: NodeJS.ProcessEnv; now?: () => number } = {}): StudioConfig {
  const env = opts.env ?? process.env;
  const host = env.STUDIO_HOST;
  if (host && host !== BIND_HOST) {
    throw new Error(`Studio only listens on ${BIND_HOST}. Remove STUDIO_HOST=${host} from your environment.`);
  }
  const port = env.STUDIO_PORT ? Number(env.STUDIO_PORT) : DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('STUDIO_PORT must be a port number');
  const dataDir = path.resolve(env.STUDIO_DATA_DIR || path.join(REPO_ROOT, 'studio-data'));
  return {
    dataDir,
    dbPath: path.join(dataDir, 'studio.sqlite'),
    backupsDir: path.join(dataDir, 'backups'),
    port,
    dev: !!opts.dev,
    businessJsonPath: path.resolve(env.STUDIO_BUSINESS_JSON || path.join(REPO_ROOT, 'content', 'business.json')),
    // STUDIO_DIST_DIR lets parallel test runs serve their own build; normally apps/studio/dist.
    distDir: path.resolve(env.STUDIO_DIST_DIR || path.join(STUDIO_DIR, 'dist')),
    version: readVersion(),
    now: opts.now ?? (() => Date.now())
  };
}

/** Host headers we answer to. Anything else (DNS rebinding, LAN access) is refused. */
export function allowedHosts(cfg: StudioConfig): string[] {
  return [`127.0.0.1:${cfg.port}`, `localhost:${cfg.port}`];
}

/** Origins allowed to send mutating requests. */
export function allowedOrigins(cfg: StudioConfig): string[] {
  const list = [`http://127.0.0.1:${cfg.port}`, `http://localhost:${cfg.port}`];
  if (cfg.dev) list.push(`http://127.0.0.1:${VITE_DEV_PORT}`, `http://localhost:${VITE_DEV_PORT}`);
  return list;
}
