import { afterEach, describe, expect, test } from 'vitest';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import type { AddressInfo, Server } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { REPO_ROOT, STUDIO_DIR, resolveConfig } from '../server/config.ts';
import { migrate, openDb } from '../server/db.ts';
import {
  BACKUP_MAGIC,
  BackupError,
  DEFAULT_KDF,
  DEFAULT_LIMITS,
  HEADER_BYTES,
  PACK_MAGIC,
  PACK_VERSION,
  archivePathProblem,
  createBackupFile,
  decryptBackup,
  encryptBackup,
  openBackupFile,
  packArchive,
  readBackupHeader,
  unpackArchive
} from '../server/backup-archive.ts';
import type { ArchiveEntry } from '../server/backup-archive.ts';
import { importBackup, studioIsRunning } from '../server/backup-cli.ts';

const PASS = 'correct horse battery staple';
/** Cheap scrypt settings for unit tests (the CLI tests below use the real default). */
const FAST = { N: 2 ** 14, r: 8, p: 1 };
const CLI = path.join(STUDIO_DIR, 'server', 'backup-cli.ts');

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn();
});

function tempRoot(): string {
  const base = path.join(REPO_ROOT, 'test-results', 'studio-unit');
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(path.join(base, 'backup-'));
  cleanups.push(() => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* Windows may hold a file briefly; the folder is under test-results/ anyway */
    }
  });
  return dir;
}

function sampleEntries(): ArchiveEntry[] {
  return [
    { path: 'studio.sqlite', data: randomBytes(64 * 1024) },
    { path: 'business.json', data: Buffer.from('{"name":"Sample Jewellers","phone":"+91 00000 00001"}\n') },
    { path: 'sites/1/.studio-site', data: Buffer.from('marker\n') },
    { path: 'sites/1/images/shop-front.jpg', data: randomBytes(5000) },
    { path: 'sites/12/images/logo.svg', data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') },
    { path: 'sites/12/empty.txt', data: Buffer.alloc(0) }
  ];
}

/** Builds archive bytes by hand (no path checks), to feed unpackArchive things packArchive would refuse. */
function rawPack(entries: Array<{ path: string | Buffer; data: Buffer }>, opts: { magic?: Buffer; count?: number; trailing?: Buffer } = {}): Buffer {
  const head = Buffer.alloc(PACK_MAGIC.length + 6);
  (opts.magic ?? PACK_MAGIC).copy(head, 0);
  head.writeUInt16BE(PACK_VERSION, PACK_MAGIC.length);
  head.writeUInt32BE(opts.count ?? entries.length, PACK_MAGIC.length + 2);
  const parts: Buffer[] = [head];
  for (const e of entries) {
    const name = Buffer.isBuffer(e.path) ? e.path : Buffer.from(e.path, 'utf8');
    const meta = Buffer.alloc(2 + name.length + 8);
    meta.writeUInt16BE(name.length, 0);
    name.copy(meta, 2);
    meta.writeBigUInt64BE(BigInt(e.data.length), 2 + name.length);
    parts.push(meta, e.data);
  }
  if (opts.trailing) parts.push(opts.trailing);
  return gzipSync(Buffer.concat(parts));
}

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof BackupError) return err.code;
    throw err;
  }
  throw new Error('expected a BackupError, but nothing was thrown');
}

describe('archive round trip and encryption', () => {
  test('pack, encrypt, decrypt and unpack give back the same files', () => {
    const entries = sampleEntries();
    const file = createBackupFile(entries, PASS, { kdf: FAST });
    expect(file.subarray(0, BACKUP_MAGIC.length).equals(BACKUP_MAGIC)).toBe(true);
    const header = readBackupHeader(file);
    expect(header).toMatchObject({ version: 1, kdf: FAST });
    expect(header.salt.length).toBe(16);
    expect(header.iv.length).toBe(12);
    // Nothing readable leaks through.
    expect(file.includes(Buffer.from('Sample Jewellers'))).toBe(false);
    expect(file.includes(Buffer.from('shop-front'))).toBe(false);

    const back = openBackupFile(file, PASS);
    expect(back.map((e) => e.path)).toEqual(entries.map((e) => e.path));
    back.forEach((e, i) => expect(e.data.equals((entries[i] as ArchiveEntry).data)).toBe(true));

    // Fresh salt and IV every time.
    const again = createBackupFile(entries, PASS, { kdf: FAST });
    expect(again.equals(file)).toBe(false);
    expect(again.subarray(32, 60).equals(file.subarray(32, 60))).toBe(false);
  });

  test('the default key settings are strong: scrypt N=2^17, r=8, p=1', () => {
    expect(DEFAULT_KDF).toEqual({ N: 2 ** 17, r: 8, p: 1 });
  });

  test('a passphrase shorter than 12 characters is refused', () => {
    expect(codeOf(() => encryptBackup(Buffer.from('x'), 'short pass', FAST))).toBe('weak_passphrase');
    expect(codeOf(() => encryptBackup(Buffer.from('x'), '', FAST))).toBe('weak_passphrase');
  });

  test('a wrong passphrase is reported as such', () => {
    const file = createBackupFile(sampleEntries(), PASS, { kdf: FAST });
    expect(codeOf(() => decryptBackup(file, 'correct horse battery stapler'))).toBe('wrong_passphrase');
    expect(codeOf(() => decryptBackup(file, ''))).toBe('wrong_passphrase');
  });

  test('changing any single header byte makes the file fail', () => {
    const file = createBackupFile(sampleEntries(), PASS, { kdf: FAST });
    const seen = new Set<string>();
    for (let i = 0; i < HEADER_BYTES; i++) {
      const bad = Buffer.from(file);
      bad[i] = (bad[i] as number) ^ 0x01;
      const code = codeOf(() => openBackupFile(bad, PASS));
      expect(['not_backup', 'unsupported_version', 'damaged', 'truncated', 'wrong_passphrase']).toContain(code);
      seen.add(code);
    }
    // Salt, IV and the header check all depend on the passphrase-derived key.
    const iv = Buffer.from(file);
    iv[50] = (iv[50] as number) ^ 0xff;
    expect(codeOf(() => openBackupFile(iv, PASS))).toBe('wrong_passphrase');
    expect(seen.has('not_backup')).toBe(true);
  }, 30_000);

  test('a changed body byte or authentication tag is reported as damaged', () => {
    const file = createBackupFile(sampleEntries(), PASS, { kdf: FAST });
    const body = Buffer.from(file);
    const mid = HEADER_BYTES + Math.floor((file.length - HEADER_BYTES) / 2);
    body[mid] = (body[mid] as number) ^ 0x01;
    expect(codeOf(() => openBackupFile(body, PASS))).toBe('damaged');
    const tag = Buffer.from(file);
    tag[tag.length - 1] = (tag[tag.length - 1] as number) ^ 0x80;
    expect(codeOf(() => openBackupFile(tag, PASS))).toBe('damaged');
    const first = Buffer.from(file);
    first[HEADER_BYTES] = (first[HEADER_BYTES] as number) ^ 0x01;
    expect(codeOf(() => openBackupFile(first, PASS))).toBe('damaged');
  });

  test('a truncated file is reported as incomplete; extra bytes as damaged', () => {
    const file = createBackupFile(sampleEntries(), PASS, { kdf: FAST });
    for (const len of [0, 5, 16, 17, 40, HEADER_BYTES - 1, HEADER_BYTES, HEADER_BYTES + 10, file.length - 16, file.length - 1]) {
      expect(codeOf(() => openBackupFile(file.subarray(0, len), PASS)), `length ${len}`).toBe('truncated');
    }
    expect(codeOf(() => openBackupFile(Buffer.concat([file, Buffer.from([0])]), PASS))).toBe('damaged');
  });

  test('other files and future format versions get a clear error', () => {
    expect(codeOf(() => openBackupFile(Buffer.from('PK\u0003\u0004 this is a zip file, not a backup'), PASS))).toBe('not_backup');
    expect(codeOf(() => openBackupFile(randomBytes(500), PASS))).toBe('not_backup');
    const file = createBackupFile(sampleEntries(), PASS, { kdf: FAST });
    const future = Buffer.from(file);
    future.writeUInt16BE(2, 16);
    try {
      openBackupFile(future, PASS);
      throw new Error('should have failed');
    } catch (err) {
      expect(err).toBeInstanceOf(BackupError);
      expect((err as BackupError).code).toBe('unsupported_version');
      expect((err as BackupError).message).toMatch(/newer version of Studio/);
    }
  });

  test('absurd key settings in a header are refused before any work is done', () => {
    const file = createBackupFile(sampleEntries(), PASS, { kdf: FAST });
    for (const [offset, value] of [
      [20, 2 ** 30],
      [20, 3000],
      [24, 0],
      [24, 1000],
      [28, 0],
      [28, 64]
    ] as const) {
      const bad = Buffer.from(file);
      bad.writeUInt32BE(value, offset);
      expect(codeOf(() => readBackupHeader(bad))).toBe('damaged');
    }
  });
});

describe('unpack refuses unsafe archives', () => {
  const UNSAFE = [
    '/etc/passwd',
    '/studio.sqlite',
    'C:/Windows/win.ini',
    'c:studio.sqlite',
    'D:\\studio.sqlite',
    '..',
    '../studio.sqlite',
    'sites/../../evil.txt',
    'sites/1/../../../x',
    'sites\\1\\images\\a.jpg',
    'sites/1\\..\\..\\x',
    './studio.sqlite',
    'sites/./1/a.jpg',
    'sites//a.jpg',
    'sites/',
    'sites',
    'sites/1/a.jpg:hidden',
    'sites/1/CON',
    'sites/1/nul.txt',
    'sites/1/a.',
    'sites/1/a ',
    'sites/1/a\u0000.jpg',
    'sites/1/a\nb.jpg',
    '',
    `sites/${'a'.repeat(300)}`,
    'backups/studio-20261201-000000.sqlite',
    'studio.sqlite-wal',
    'Studio.sqlite',
    'notes.txt',
    '.env'
  ];

  test.each(UNSAFE)('refuses %j', (p) => {
    expect(archivePathProblem(p)).not.toBeNull();
    expect(codeOf(() => unpackArchive(rawPack([{ path: p, data: Buffer.from('x') }])))).toMatch(/^(unsafe_path)$/);
    expect(codeOf(() => packArchive([{ path: p, data: Buffer.from('x') }]))).toBe('unsafe_path');
  });

  test('allows only studio.sqlite, business.json and sites/...', () => {
    for (const p of ['studio.sqlite', 'business.json', 'sites/1/.studio-site', 'sites/1/images/rg-104.jpg', 'sites/README.txt']) {
      expect(archivePathProblem(p), p).toBeNull();
    }
  });

  test('refuses duplicates (also differing only in case) and a file used as a folder', () => {
    const d = Buffer.from('x');
    expect(codeOf(() => unpackArchive(rawPack([{ path: 'sites/1/a.jpg', data: d }, { path: 'sites/1/a.jpg', data: d }])))).toBe('unsafe_path');
    expect(codeOf(() => unpackArchive(rawPack([{ path: 'sites/1/a.jpg', data: d }, { path: 'sites/1/A.JPG', data: d }])))).toBe('unsafe_path');
    expect(codeOf(() => unpackArchive(rawPack([{ path: 'studio.sqlite', data: d }, { path: 'studio.sqlite', data: d }])))).toBe('unsafe_path');
    expect(codeOf(() => unpackArchive(rawPack([{ path: 'sites/1', data: d }, { path: 'sites/1/a.jpg', data: d }])))).toBe('unsafe_path');
    expect(codeOf(() => packArchive([{ path: 'sites/1/a.jpg', data: d }, { path: 'sites/1/a.jpg', data: d }]))).toBe('unsafe_path');
  });

  test('refuses a path that is not valid UTF-8', () => {
    expect(codeOf(() => unpackArchive(rawPack([{ path: Buffer.from([0x73, 0x69, 0x74, 0x65, 0x73, 0x2f, 0xff, 0xfe]), data: Buffer.from('x') }])))).toBe('unsafe_path');
  });

  test('enforces size limits, including on decompression', () => {
    const entries = [
      { path: 'studio.sqlite', data: Buffer.alloc(2000, 1) },
      { path: 'sites/1/a.jpg', data: Buffer.alloc(10, 2) }
    ];
    const gz = rawPack(entries);
    expect(unpackArchive(gz)).toHaveLength(2);
    expect(codeOf(() => unpackArchive(gz, { ...DEFAULT_LIMITS, maxFileBytes: 1000 }))).toBe('too_large');
    expect(codeOf(() => unpackArchive(gz, { ...DEFAULT_LIMITS, maxTotalBytes: 1500 }))).toBe('too_large');
    expect(codeOf(() => unpackArchive(gz, { ...DEFAULT_LIMITS, maxEntries: 1 }))).toBe('too_large');
    expect(codeOf(() => packArchive(entries, { ...DEFAULT_LIMITS, maxFileBytes: 1000 }))).toBe('too_large');
    // A small gzip that inflates to 50 MB stops at the limit instead of filling memory.
    const bomb = gzipSync(Buffer.concat([rawHeader(1), Buffer.alloc(50 * 1024 * 1024)]));
    expect(bomb.length).toBeLessThan(1024 * 1024);
    expect(codeOf(() => unpackArchive(bomb, { ...DEFAULT_LIMITS, maxEntries: 1, maxTotalBytes: 1024 * 1024 }))).toBe('too_large');
  });

  test('refuses damaged archives', () => {
    const d = Buffer.from('hello');
    expect(codeOf(() => unpackArchive(randomBytes(200)))).toBe('damaged');
    expect(codeOf(() => unpackArchive(rawPack([{ path: 'studio.sqlite', data: d }], { magic: Buffer.from('NOTAPACK') })))).toBe('damaged');
    expect(codeOf(() => unpackArchive(rawPack([{ path: 'studio.sqlite', data: d }], { count: 2 })))).toBe('damaged');
    expect(codeOf(() => unpackArchive(rawPack([{ path: 'studio.sqlite', data: d }], { trailing: Buffer.from('junk') })))).toBe('damaged');
  });
});

function rawHeader(count: number): Buffer {
  const head = Buffer.alloc(PACK_MAGIC.length + 6);
  PACK_MAGIC.copy(head, 0);
  head.writeUInt16BE(PACK_VERSION, PACK_MAGIC.length);
  head.writeUInt32BE(count, PACK_MAGIC.length + 2);
  return head;
}

// ---------------------------------------------------------------------------------------------------------
// CLI

interface CliResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function runCli(args: string[], env: Record<string, string>): Promise<CliResult> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !k.startsWith('STUDIO_') && k !== 'INIT_CWD') clean[k] = v;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], { env: { ...clean, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c: Buffer) => (stdout += c.toString('utf8')));
    child.stderr.on('data', (c: Buffer) => (stderr += c.toString('utf8')));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

async function listen(): Promise<Server> {
  const server = createServer((s) => s.destroy());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanups.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return server;
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

/** A migrated Studio database with one client, two site folders and an automatic backup. */
function makeStudioData(dir: string): { siteImage: Buffer } {
  mkdirSync(dir, { recursive: true });
  const db = openDb(path.join(dir, 'studio.sqlite'));
  try {
    migrate(db);
    const at = new Date().toISOString();
    db.prepare('INSERT INTO clients (business_name, phone, stage_changed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run('Fixture Jewellers', '+91 00000 00099', at, at, at);
  } finally {
    db.close();
  }
  const siteImage = randomBytes(20_000);
  mkdirSync(path.join(dir, 'sites', '1', 'images'), { recursive: true });
  writeFileSync(path.join(dir, 'sites', '1', '.studio-site'), 'marker\n');
  writeFileSync(path.join(dir, 'sites', '1', 'images', 'shop-front.jpg'), siteImage);
  mkdirSync(path.join(dir, 'sites', '7', 'images'), { recursive: true });
  writeFileSync(path.join(dir, 'sites', '7', 'images', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  mkdirSync(path.join(dir, 'backups'), { recursive: true });
  writeFileSync(path.join(dir, 'backups', 'studio-20261201-000000.sqlite'), 'old automatic backup');
  return { siteImage };
}

function clientNames(dbFile: string): string[] {
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    return (db.prepare('SELECT business_name FROM clients ORDER BY id').all() as Array<{ business_name: string }>).map((r) => r.business_name);
  } finally {
    db.close();
  }
}

function auditActions(dbFile: string): string[] {
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    return (db.prepare('SELECT action FROM audit_log ORDER BY id').all() as Array<{ action: string }>).map((r) => r.action);
  } finally {
    db.close();
  }
}

describe('backup CLI', () => {
  test('export, then import into another data folder (and again with --business)', async () => {
    const root = tempRoot();
    const src = path.join(root, 'src-data');
    const { siteImage } = makeStudioData(src);
    const srcBusiness = path.join(root, 'business.json');
    writeFileSync(srcBusiness, '{"name":"Fixture Business"}\n');
    const out = path.join(root, 'pendrive');
    mkdirSync(out);
    const port = String(await freePort());

    const exp = await runCli(['export', out], { STUDIO_DATA_DIR: src, STUDIO_BUSINESS_JSON: srcBusiness, STUDIO_PORT: port, STUDIO_BACKUP_PASSPHRASE: PASS });
    expect(exp.code, exp.stderr).toBe(0);
    expect(exp.stdout).toContain('Encrypted backup written');
    expect(exp.stdout).toMatch(/cannot be opened/);
    expect(exp.stdout + exp.stderr).not.toContain(PASS);
    const written = readdirSync(out);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatch(/^aa-studio-backup-\d{8}-\d{4}\.aasb$/);
    const backupFile = path.join(out, written[0] as string);
    // The temporary snapshot is gone and the export is in the audit log.
    expect(readdirSync(src).filter((f) => f.startsWith('.export-'))).toEqual([]);
    expect(auditActions(path.join(src, 'studio.sqlite'))).toContain('backup_export');

    const bytes = readFileSync(backupFile);
    expect(bytes.includes(Buffer.from('SQLite format 3'))).toBe(false);
    expect(bytes.includes(Buffer.from('Fixture Jewellers'))).toBe(false);
    expect(readBackupHeader(bytes).kdf).toEqual(DEFAULT_KDF);
    const inside = openBackupFile(bytes, PASS).map((e) => e.path).sort();
    expect(inside).toEqual(['business.json', 'sites/1/.studio-site', 'sites/1/images/shop-front.jpg', 'sites/7/images/logo.svg', 'studio.sqlite']);

    // Import into a folder that already holds data: it is moved aside, not deleted.
    const dst = path.join(root, 'dst-data');
    mkdirSync(dst);
    writeFileSync(path.join(dst, 'keep-me.txt'), 'previous data');
    const dstBusiness = path.join(root, 'dst-business.json');
    writeFileSync(dstBusiness, '{"name":"Old Business"}\n');
    const env = { STUDIO_DATA_DIR: dst, STUDIO_BUSINESS_JSON: dstBusiness, STUDIO_PORT: port, STUDIO_BACKUP_PASSPHRASE: PASS };

    const imp = await runCli(['import', backupFile], env);
    expect(imp.code, imp.stderr).toBe(0);
    expect(imp.stdout).toContain('Restored');
    expect(imp.stdout + imp.stderr).not.toContain(PASS);
    expect(clientNames(path.join(dst, 'studio.sqlite'))).toEqual(['Fixture Jewellers']);
    expect(auditActions(path.join(dst, 'studio.sqlite'))).toContain('backup_import');
    expect(readFileSync(path.join(dst, 'sites', '1', 'images', 'shop-front.jpg')).equals(siteImage)).toBe(true);
    expect(existsSync(path.join(dst, 'sites', '7', 'images', 'logo.svg'))).toBe(true);
    expect(existsSync(path.join(dst, 'backups'))).toBe(false);
    expect(readFileSync(path.join(dst, 'restored-business.json'), 'utf8')).toContain('Fixture Business');
    expect(readFileSync(dstBusiness, 'utf8')).toContain('Old Business');
    const aside = readdirSync(root).filter((f) => f.startsWith('dst-data.before-restore-'));
    expect(aside).toHaveLength(1);
    expect(readFileSync(path.join(root, aside[0] as string, 'keep-me.txt'), 'utf8')).toBe('previous data');
    expect(readFileSync(path.join(root, aside[0] as string, '.gitignore'), 'utf8')).toContain('*');
    expect(readdirSync(root).filter((f) => f.includes('.restoring-'))).toEqual([]);

    // --business replaces the live business.json and keeps a copy of the old one.
    const again = await runCli(['import', backupFile, '--business'], env);
    expect(again.code, again.stderr).toBe(0);
    expect(readFileSync(dstBusiness, 'utf8')).toContain('Fixture Business');
    const previous = readdirSync(dst).filter((f) => f.startsWith('business.before-restore-'));
    expect(previous).toHaveLength(1);
    expect(readFileSync(path.join(dst, previous[0] as string), 'utf8')).toContain('Old Business');
    expect(existsSync(path.join(dst, 'restored-business.json'))).toBe(false);
    expect(readdirSync(root).filter((f) => f.startsWith('dst-data.before-restore-'))).toHaveLength(2);
  }, 60_000);

  test('wrong passphrase and damaged file: clear message, no stack trace, nothing changed', async () => {
    const root = tempRoot();
    const backupFile = path.join(root, 'b.aasb');
    writeFileSync(backupFile, createBackupFile(sampleEntries(), PASS, { kdf: FAST }));
    const dst = path.join(root, 'data');
    mkdirSync(dst);
    writeFileSync(path.join(dst, 'keep-me.txt'), 'x');
    const env = { STUDIO_DATA_DIR: dst, STUDIO_BUSINESS_JSON: path.join(root, 'business.json'), STUDIO_PORT: String(await freePort()) };

    const wrong = await runCli(['import', backupFile], { ...env, STUDIO_BACKUP_PASSPHRASE: 'not the right passphrase' });
    expect(wrong.code).toBe(1);
    expect(wrong.stderr).toMatch(/Wrong passphrase/);
    expect(wrong.stderr).not.toMatch(/\n\s+at /);
    expect(wrong.stderr).not.toContain('not the right passphrase');

    const damagedFile = path.join(root, 'damaged.aasb');
    const bytes = readFileSync(backupFile);
    bytes[bytes.length - 40] = (bytes[bytes.length - 40] as number) ^ 0x01;
    writeFileSync(damagedFile, bytes);
    const damaged = await runCli(['import', damagedFile], { ...env, STUDIO_BACKUP_PASSPHRASE: PASS });
    expect(damaged.code).toBe(1);
    expect(damaged.stderr).toMatch(/damaged or has been changed/);
    expect(damaged.stderr).not.toMatch(/\n\s+at /);

    expect(readdirSync(dst)).toEqual(['keep-me.txt']);
    expect(readdirSync(root).filter((f) => f.includes('before-restore') || f.includes('.restoring-'))).toEqual([]);
  }, 60_000);

  test('import refuses while Studio (anything) is listening on the port', async () => {
    const root = tempRoot();
    const backupFile = path.join(root, 'b.aasb');
    writeFileSync(backupFile, createBackupFile(sampleEntries(), PASS, { kdf: FAST }));
    const dst = path.join(root, 'data');
    mkdirSync(dst);
    writeFileSync(path.join(dst, 'keep-me.txt'), 'x');
    const server = await listen();
    const port = (server.address() as AddressInfo).port;
    expect(await studioIsRunning(port)).toBe(true);

    const res = await runCli(['import', backupFile], { STUDIO_DATA_DIR: dst, STUDIO_PORT: String(port), STUDIO_BACKUP_PASSPHRASE: PASS });
    expect(res.code).toBe(1);
    expect(res.stderr).toMatch(/Studio is running on http:\/\/127\.0\.0\.1:\d+\. Stop it first/);
    expect(readdirSync(dst)).toEqual(['keep-me.txt']);

    const config = resolveConfig({ env: { STUDIO_DATA_DIR: dst, STUDIO_PORT: String(port) } });
    await expect(importBackup({ config, file: backupFile, passphrase: PASS })).rejects.toMatchObject({ code: 'studio_running' });
  }, 30_000);

  test('export refuses a short passphrase and writes nothing', async () => {
    const root = tempRoot();
    const src = path.join(root, 'data');
    makeStudioData(src);
    const out = path.join(root, 'out');
    mkdirSync(out);
    const res = await runCli(['export', out], { STUDIO_DATA_DIR: src, STUDIO_BACKUP_PASSPHRASE: 'too short', STUDIO_PORT: '0' });
    expect(res.code).toBe(1);
    expect(res.stderr).toMatch(/at least 12 characters/);
    expect(readdirSync(out)).toEqual([]);
  }, 30_000);

  test('a backup whose database fails the integrity check is refused before anything moves', async () => {
    const root = tempRoot();
    const backupFile = path.join(root, 'b.aasb');
    // sampleEntries() holds random bytes as studio.sqlite: valid encryption, unusable database.
    writeFileSync(backupFile, createBackupFile(sampleEntries(), PASS, { kdf: FAST }));
    const dst = path.join(root, 'data');
    mkdirSync(dst);
    writeFileSync(path.join(dst, 'keep-me.txt'), 'x');
    const config = resolveConfig({ env: { STUDIO_DATA_DIR: dst, STUDIO_PORT: '0' } });
    await expect(importBackup({ config, file: backupFile, passphrase: PASS })).rejects.toMatchObject({ code: 'bad_database' });
    expect(readdirSync(dst)).toEqual(['keep-me.txt']);
    expect(readdirSync(root).filter((f) => f.includes('before-restore') || f.includes('.restoring-'))).toEqual([]);
  });
});
