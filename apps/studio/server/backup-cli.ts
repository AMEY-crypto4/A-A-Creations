// Encrypted backup export and import for Studio (format: server/backup-archive.ts, guide: docs/backups.md).
//
//   npm run backup:export -w @aa/studio -- E:\                    encrypted copy to E:\ (default: current folder)
//   npm run backup:import -w @aa/studio -- E:\aa-studio-backup-20261214-1530.aasb [--business]
//   (or: node apps/studio/server/backup-cli.ts export [folder] | import <file> [--business])
//
// Export takes a consistent VACUUM INTO snapshot of the live database (Studio may be running), adds
// business.json and every file under <data>/sites, and writes one encrypted .aasb file. The automatic
// backups folder is not included. Import refuses while Studio is running, decrypts and verifies the file,
// checks the database, then moves the current data folder aside (never deletes it) and puts the restored
// one in its place.
//
// The passphrase is typed on the terminal without echo, or read from the STUDIO_BACKUP_PASSPHRASE
// environment variable for scripts (a value in a .env file is ignored). It is never printed, logged or stored.
import { closeSync, existsSync, fsyncSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { connect } from 'node:net';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BIND_HOST, REPO_ROOT, loadDotEnv, resolveConfig } from './config.ts';
import type { StudioConfig } from './config.ts';
import { stamp } from './backup.ts';
import { audit } from './audit.ts';
import {
  BACKUP_EXTENSION,
  BackupError,
  MAX_BACKUP_FILE_BYTES,
  MIN_PASSPHRASE_CHARS,
  archivePathProblem,
  createBackupFile,
  formatBytes,
  openBackupFile,
  passphraseProblem
} from './backup-archive.ts';
import type { ArchiveEntry, KdfParams } from './backup-archive.ts';

export const PASSPHRASE_ENV = 'STUDIO_BACKUP_PASSPHRASE';

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** True when something accepts TCP connections on host:port (Studio listens on 127.0.0.1:<port>). */
export function studioIsRunning(port: number, host = BIND_HOST, timeoutMs = 1500): Promise<boolean> {
  if (!port) return Promise.resolve(false);
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const done = (running: boolean) => {
      socket.destroy();
      resolve(running);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

// ---------------------------------------------------------------------------------------------------------
// Export

/** Every regular file under <dataDir>/sites as "sites/..." entries. Links and unsafe names are skipped. */
function collectSiteFiles(dataDir: string): { entries: ArchiveEntry[]; skipped: string[] } {
  const entries: ArchiveEntry[] = [];
  const skipped: string[] = [];
  const root = path.join(dataDir, 'sites');
  if (!existsSync(root)) return { entries, skipped };
  const walk = (dir: string, rel: string): void => {
    for (const d of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const relPath = `${rel}/${d.name}`;
      const full = path.join(dir, d.name);
      if (d.isSymbolicLink()) skipped.push(`${relPath} (a link)`);
      else if (d.isDirectory()) walk(full, relPath);
      else if (!d.isFile()) skipped.push(`${relPath} (not a regular file)`);
      else if (archivePathProblem(relPath)) skipped.push(`${relPath} (${archivePathProblem(relPath)})`);
      else entries.push({ path: relPath, data: readFileSync(full) });
    }
  };
  walk(root, 'sites');
  return { entries, skipped };
}

/** aa-studio-backup-YYYYMMDD-HHMM.aasb, with -2, -3 ... if that name is taken. */
export function exportFileName(folder: string, nowMs: number): string {
  const base = `aa-studio-backup-${stamp(nowMs).slice(0, 13)}`;
  let name = `${base}${BACKUP_EXTENSION}`;
  for (let i = 2; existsSync(path.join(folder, name)); i++) name = `${base}-${i}${BACKUP_EXTENSION}`;
  return name;
}

/** Writes to a temporary name, flushes to the device (pendrives), then renames into place. */
function writeDurably(target: string, data: Buffer): void {
  const partial = `${target}.${randomBytes(4).toString('hex')}.partial`;
  const fd = openSync(partial, 'wx');
  try {
    try {
      let off = 0;
      while (off < data.length) off += writeSync(fd, data, off, Math.min(data.length - off, 16 * 1024 * 1024));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(partial, target);
  } catch (err) {
    if (existsSync(partial)) unlinkSync(partial);
    throw err;
  }
}

export interface ExportOptions {
  config: StudioConfig;
  /** Folder to write the .aasb file into. */
  folder: string;
  passphrase: string;
  now?: number;
  /** Tests only: cheaper scrypt settings. */
  kdf?: KdfParams;
}

export interface ExportResult {
  file: string;
  bytes: number;
  files: number;
  siteFiles: number;
  business: boolean;
  skipped: string[];
  audited: boolean;
  auditError: string | null;
}

const SNAPSHOT_PREFIX = '.export-';

/** Removes plain-text snapshot folders left by an export that was killed part-way (older than an hour). */
function removeStaleSnapshots(dataDir: string): void {
  for (const d of readdirSync(dataDir, { withFileTypes: true })) {
    if (!d.isDirectory() || !/^\.export-[A-Za-z0-9]{6}$/.test(d.name)) continue;
    const full = path.join(dataDir, d.name);
    if (Date.now() - statSync(full).mtimeMs > 60 * 60 * 1000) rmSync(full, { recursive: true, force: true });
  }
}

/** Checks there is a database to export and a usable destination folder. Returns the resolved folder. */
export function checkExportTarget(config: StudioConfig, folderArg: string): string {
  if (!existsSync(config.dbPath)) throw new BackupError('no_data', `No Studio database at ${config.dbPath}. Nothing to export.`);
  const folder = path.resolve(folderArg);
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    throw new BackupError('no_folder', `Folder not found: ${folder}. Plug in the pendrive or create the folder, then try again.`);
  }
  if (isInside(folder, config.dataDir)) throw new BackupError('bad_folder', 'Choose a folder outside the Studio data folder, for example your pendrive.');
  return folder;
}

export function exportBackup(o: ExportOptions): ExportResult {
  const { config } = o;
  const nowMs = o.now ?? config.now();
  const folder = checkExportTarget(config, o.folder);
  const weak = passphraseProblem(o.passphrase);
  if (weak) throw new BackupError('weak_passphrase', weak);

  removeStaleSnapshots(config.dataDir);
  const db = new DatabaseSync(config.dbPath);
  let tmp: string | null = null;
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    // Plain-text snapshot: kept inside the data folder (same protection as the live database), removed below.
    tmp = mkdtempSync(path.join(config.dataDir, SNAPSHOT_PREFIX));
    const snapshot = path.join(tmp, 'studio.sqlite');
    db.prepare('VACUUM INTO ?').run(snapshot);
    const entries: ArchiveEntry[] = [{ path: 'studio.sqlite', data: readFileSync(snapshot) }];
    rmSync(tmp, { recursive: true, force: true });
    tmp = null;

    const business = existsSync(config.businessJsonPath) && statSync(config.businessJsonPath).isFile();
    if (business) entries.push({ path: 'business.json', data: readFileSync(config.businessJsonPath) });
    const sites = collectSiteFiles(config.dataDir);
    entries.push(...sites.entries);

    const bytes = createBackupFile(entries, o.passphrase, { kdf: o.kdf });
    const name = exportFileName(folder, nowMs);
    const file = path.join(folder, name);
    writeDurably(file, bytes);
    if (!readFileSync(file).equals(bytes)) {
      throw new BackupError('write_failed', `The file on ${folder} does not match what was written. The drive may be faulty; try another one.`);
    }

    let audited = false;
    let auditError: string | null = null;
    try {
      audit(db, new Date(nowMs).toISOString(), {
        actor: null,
        action: 'backup_export',
        targetType: 'backup',
        details: { file: name, count: entries.length, bytes: bytes.length, mode: 'encrypted' }
      });
      audited = true;
    } catch (err) {
      auditError = errorText(err);
    }
    return { file, bytes: bytes.length, files: entries.length, siteFiles: sites.entries.length, business, skipped: sites.skipped, audited, auditError };
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
    db.close();
  }
}

// ---------------------------------------------------------------------------------------------------------
// Import

/** PRAGMA integrity_check must say "ok", and the file must hold Studio's tables. */
export function checkRestoredDatabase(file: string): void {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(file);
    const rows = db.prepare('PRAGMA integrity_check').all();
    const messages = rows.map((r) => String(Object.values(r)[0]));
    if (messages.length !== 1 || messages[0] !== 'ok') {
      throw new BackupError('bad_database', `The database in the backup failed the SQLite integrity check (${messages.slice(0, 3).join('; ')}). Nothing was changed.`);
    }
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('migrations', 'audit_log')").all();
    if (tables.length !== 2) throw new BackupError('bad_database', 'The backup does not contain a Studio database. Nothing was changed.');
  } catch (err) {
    if (err instanceof BackupError) throw err;
    throw new BackupError('bad_database', `The database in the backup could not be opened (${errorText(err)}). Nothing was changed.`);
  } finally {
    db?.close();
  }
}

function freeName(base: string): string {
  let name = base;
  for (let i = 2; existsSync(name); i++) name = `${base}-${i}`;
  return name;
}

export interface ImportOptions {
  config: StudioConfig;
  /** The .aasb file. */
  file: string;
  passphrase: string;
  /** Overwrite config.businessJsonPath instead of writing <dataDir>/restored-business.json. */
  business?: boolean;
  now?: number;
}

export interface ImportResult {
  dataDir: string;
  /** Where the previous data folder was moved, or null if there was none (or it was empty). */
  movedTo: string | null;
  files: number;
  bytes: number;
  siteFiles: number;
  /** Where business.json from the backup was written, or null if the backup had none. */
  businessWrittenTo: string | null;
  /** Copy of the business.json that --business replaced, or null. */
  previousBusiness: string | null;
  audited: boolean;
  auditError: string | null;
}

export async function importBackup(o: ImportOptions): Promise<ImportResult> {
  const { config } = o;
  const nowMs = o.now ?? config.now();
  if (await studioIsRunning(config.port)) {
    throw new BackupError('studio_running', `Studio is running on http://${BIND_HOST}:${config.port}. Stop it first (Ctrl+C in its window), then run the import again.`);
  }
  const file = path.resolve(o.file);
  if (!existsSync(file) || !statSync(file).isFile()) throw new BackupError('no_file', `Backup file not found: ${file}`);
  if (statSync(file).size > MAX_BACKUP_FILE_BYTES) throw new BackupError('too_large', `${path.basename(file)} is larger than any Studio backup can be (${formatBytes(MAX_BACKUP_FILE_BYTES)}).`);

  const entries = openBackupFile(readFileSync(file), o.passphrase);
  if (!entries.some((e) => e.path === 'studio.sqlite')) throw new BackupError('damaged', 'The backup has no database (studio.sqlite) in it. Nothing was changed.');
  const businessEntry = entries.find((e) => e.path === 'business.json');
  if (o.business) {
    if (!businessEntry) throw new BackupError('no_business', 'This backup has no business.json, so --business cannot be used. Nothing was changed.');
    try {
      JSON.parse(businessEntry.data.toString('utf8'));
    } catch {
      throw new BackupError('damaged', 'business.json in the backup is not valid JSON. Run the import without --business. Nothing was changed.');
    }
  }

  const dataDir = path.resolve(config.dataDir);
  const ts = stamp(nowMs);
  mkdirSync(path.dirname(dataDir), { recursive: true });
  const staging = mkdtempSync(`${dataDir}.restoring-`);
  let movedTo: string | null = null;
  try {
    for (const e of entries) {
      let rel = e.path;
      if (rel === 'business.json') {
        if (o.business) continue;
        rel = 'restored-business.json';
      }
      const target = path.resolve(staging, ...rel.split('/'));
      if (target === staging || !isInside(target, staging)) throw new BackupError('unsafe_path', `Unsafe path in backup: ${JSON.stringify(e.path)}`);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, e.data, { flag: 'wx' });
    }
    checkRestoredDatabase(path.join(staging, 'studio.sqlite'));

    if (existsSync(dataDir)) {
      if (readdirSync(dataDir).length > 0) {
        movedTo = freeName(`${dataDir}.before-restore-${ts}`);
        try {
          renameSync(dataDir, movedTo);
        } catch (err) {
          movedTo = null;
          throw new BackupError('busy', `Could not move the current data folder aside (${(err as { code?: string }).code ?? errorText(err)}). Close any program or window using ${dataDir} and try again. Nothing was changed.`);
        }
        // The default data folder sits in the repo, where only "studio-data/" is git-ignored. Keep the
        // moved-aside copy (client data and photos) out of git as well.
        try {
          writeFileSync(path.join(movedTo, '.gitignore'), '# Studio data moved aside by a restore. Private: never commit.\n*\n', { flag: 'wx' });
        } catch {
          /* already has one, or read-only: not needed for the restore */
        }
      } else {
        rmdirSync(dataDir);
      }
    }
    try {
      renameSync(staging, dataDir);
    } catch (err) {
      if (movedTo) {
        try {
          renameSync(movedTo, dataDir);
          movedTo = null;
        } catch {
          /* leave it where it is; the message below says where */
        }
      }
      throw new BackupError('busy', `Could not put the restored data in place (${(err as { code?: string }).code ?? errorText(err)}).${movedTo ? ` Your previous data is in ${movedTo}.` : ' Nothing was changed.'}`);
    }
  } catch (err) {
    if (existsSync(staging)) rmSync(staging, { recursive: true, force: true });
    throw err;
  }

  let businessWrittenTo: string | null = businessEntry ? path.join(dataDir, 'restored-business.json') : null;
  let previousBusiness: string | null = null;
  if (o.business && businessEntry) {
    const target = config.businessJsonPath;
    if (existsSync(target)) {
      const old = readFileSync(target);
      if (!old.equals(businessEntry.data)) {
        previousBusiness = freeName(path.join(dataDir, `business.before-restore-${ts}.json`));
        writeFileSync(previousBusiness, old, { flag: 'wx' });
      }
    }
    mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.${randomBytes(4).toString('hex')}.tmp`;
    writeFileSync(tmp, businessEntry.data, { flag: 'wx' });
    renameSync(tmp, target);
    businessWrittenTo = target;
  }

  let audited = false;
  let auditError: string | null = null;
  try {
    const db = new DatabaseSync(path.join(dataDir, 'studio.sqlite'));
    try {
      db.exec('PRAGMA busy_timeout = 5000');
      audit(db, new Date(nowMs).toISOString(), {
        actor: null,
        action: 'backup_import',
        targetType: 'backup',
        details: { file: path.basename(file), count: entries.length, mode: o.business ? 'with-business' : 'data' }
      });
      audited = true;
    } finally {
      db.close();
    }
  } catch (err) {
    auditError = errorText(err);
  }

  return {
    dataDir,
    movedTo,
    files: entries.length,
    bytes: entries.reduce((n, e) => n + e.data.length, 0),
    siteFiles: entries.filter((e) => e.path.startsWith('sites/')).length,
    businessWrittenTo,
    previousBusiness,
    audited,
    auditError
  };
}

// ---------------------------------------------------------------------------------------------------------
// Terminal

/** Reads one line from the terminal without echoing it. */
export function readHidden(prompt: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY) {
    return Promise.reject(
      new BackupError('no_terminal', `No terminal to type the passphrase in. Run this in PowerShell or Command Prompt, or set ${PASSPHRASE_ENV} for scripts.`)
    );
  }
  return new Promise((resolve, reject) => {
    process.stderr.write(prompt);
    const wasRaw = input.isRaw;
    input.setRawMode(true);
    input.setEncoding('utf8');
    input.resume();
    let value = '';
    const finish = (err?: Error): void => {
      input.removeListener('data', onData);
      input.setRawMode(wasRaw);
      input.pause();
      process.stderr.write('\n');
      if (err) reject(err);
      else resolve(value);
    };
    const onData = (chunk: string): void => {
      if (chunk.startsWith('\u001b')) return; // arrow keys and other escape sequences
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return finish();
        if (ch === '\u0003' || (ch === '\u0004' && !value)) return finish(new BackupError('cancelled', 'Cancelled.'));
        if (ch === '\u007f' || ch === '\b') value = [...value].slice(0, -1).join('');
        else if (ch >= ' ') value += ch;
      }
    };
    input.on('data', onData);
  });
}

async function askPassphrase(fromEnv: string | undefined, confirm: boolean): Promise<string> {
  if (fromEnv) {
    if (confirm) {
      const weak = passphraseProblem(fromEnv);
      if (weak) throw new BackupError('weak_passphrase', `${PASSPHRASE_ENV}: ${weak}`);
    }
    return fromEnv;
  }
  if (!confirm) {
    const p = await readHidden('Passphrase: ');
    if (!p) throw new BackupError('wrong_passphrase', 'No passphrase given.');
    return p;
  }
  const first = await readHidden(`Choose a passphrase (at least ${MIN_PASSPHRASE_CHARS} characters, not shown): `);
  const weak = passphraseProblem(first);
  if (weak) throw new BackupError('weak_passphrase', `${weak} Nothing was written.`);
  const second = await readHidden('Type it again: ');
  if (first !== second) throw new BackupError('passphrase_mismatch', 'The two passphrases do not match. Nothing was written.');
  return first;
}

function usage(dataDir: string): string {
  return [
    'A&A Studio encrypted backups',
    '',
    '  export [folder]             Write an encrypted copy of the database, the site files and business.json',
    '                              as aa-studio-backup-YYYYMMDD-HHMM.aasb in the folder (default: current folder).',
    '                              Studio can keep running.',
    '  import <file> [--business]  Restore a backup into the data folder. Stop Studio first. The current data',
    '                              folder is moved aside, never deleted. business.json from the backup is saved as',
    '                              restored-business.json in the data folder; --business replaces the live',
    '                              business.json instead.',
    '',
    `The passphrase is typed on the terminal and not shown. For scripts, set ${PASSPHRASE_ENV}.`,
    'There is no way to open a backup without its passphrase.',
    `Data folder: ${dataDir}`
  ].join('\n');
}

/** Runs the CLI. Returns the process exit code. */
export async function main(argv: string[]): Promise<number> {
  // Only a real environment variable may carry the passphrase; take it before .env files are read.
  const fromEnv = process.env[PASSPHRASE_ENV] || undefined;
  delete process.env[PASSPHRASE_ENV];
  loadDotEnv();
  if (process.env[PASSPHRASE_ENV] !== undefined) {
    delete process.env[PASSPHRASE_ENV];
    console.error(`Note: ${PASSPHRASE_ENV} in a .env file is ignored. Do not keep the passphrase in a file.`);
  }

  let config: StudioConfig;
  try {
    config = resolveConfig();
  } catch (err) {
    console.error(`Error: ${errorText(err)}`);
    return 1;
  }
  // npm runs scripts inside apps/studio; INIT_CWD is the folder the owner ran npm from.
  const base = process.env.INIT_CWD || process.cwd();
  const [command, ...rest] = argv;
  const flags = rest.filter((a) => a.startsWith('--'));
  const positional = rest.filter((a) => !a.startsWith('--'));

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    console.log(usage(config.dataDir));
    return command ? 0 : 2;
  }

  try {
    if (command === 'export') {
      if (flags.length || positional.length > 1) {
        console.error(usage(config.dataDir));
        return 2;
      }
      const folder = checkExportTarget(config, path.resolve(base, positional[0] ?? '.'));
      const passphrase = await askPassphrase(fromEnv, true);
      console.log(`Exporting ${config.dataDir} ...`);
      const r = exportBackup({ config, folder, passphrase });
      console.log(`Encrypted backup written: ${r.file}`);
      console.log(`Size: ${formatBytes(r.bytes)} (${r.bytes} bytes). Contains the database${r.business ? ', business.json' : ''} and ${r.siteFiles} site file${r.siteFiles === 1 ? '' : 's'}.`);
      if (!r.business) console.log(`Note: ${config.businessJsonPath} was not found, so business.json is not in this backup.`);
      if (r.skipped.length) {
        console.log(`Skipped ${r.skipped.length} item${r.skipped.length === 1 ? '' : 's'} under sites/:`);
        for (const s of r.skipped.slice(0, 20)) console.log(`  ${s}`);
      }
      if (isInside(r.file, REPO_ROOT)) console.log('Note: this file is inside the code folder. Move it to your pendrive or backup place, and never commit it.');
      if (!r.audited) console.log(`Note: the export could not be recorded in the audit log (${r.auditError}).`);
      console.log('Without the passphrase this backup cannot be opened, and nobody can recover a lost passphrase.');
      console.log('Keep the passphrase somewhere safe, and not on the same pendrive.');
      return 0;
    }

    if (command === 'import') {
      const unknown = flags.filter((f) => f !== '--business');
      if (unknown.length || positional.length !== 1) {
        console.error(usage(config.dataDir));
        return 2;
      }
      const file = path.resolve(base, positional[0] as string);
      if (!existsSync(file) || !statSync(file).isFile()) throw new BackupError('no_file', `Backup file not found: ${file}`);
      if (await studioIsRunning(config.port)) {
        throw new BackupError('studio_running', `Studio is running on http://${BIND_HOST}:${config.port}. Stop it first (Ctrl+C in its window), then run the import again.`);
      }
      const passphrase = await askPassphrase(fromEnv, false);
      console.log(`Checking ${path.basename(file)} ...`);
      const r = await importBackup({ config, file, passphrase, business: flags.includes('--business') });
      console.log(`Restored ${r.files} files (${formatBytes(r.bytes)}) into ${r.dataDir}: the database and ${r.siteFiles} site file${r.siteFiles === 1 ? '' : 's'}.`);
      if (r.movedTo) console.log(`Your previous data folder was moved to ${r.movedTo} (nothing was deleted).`);
      if (r.businessWrittenTo && flags.includes('--business')) {
        console.log(`business.json replaced: ${r.businessWrittenTo}`);
        if (r.previousBusiness) console.log(`The previous business.json was saved as ${r.previousBusiness}`);
      } else if (r.businessWrittenTo) {
        console.log(`business.json from the backup was saved as ${r.businessWrittenTo}`);
        console.log(`(the live ${config.businessJsonPath} was not changed; run again with --business to replace it).`);
      }
      if (!r.audited) console.log(`Note: the import could not be recorded in the audit log (${r.auditError}).`);
      console.log('Start Studio and sign in with the password and authenticator that were in use when the backup was made.');
      return 0;
    }

    console.error(`Unknown command: ${command}\n`);
    console.error(usage(config.dataDir));
    return 2;
  } catch (err) {
    if (err instanceof BackupError) {
      console.error(err.code === 'cancelled' ? err.message : `Error: ${err.message}`);
      return err.code === 'cancelled' ? 130 : 1;
    }
    console.error('Unexpected error:');
    console.error(err instanceof Error ? (err.stack ?? err.message) : String(err));
    return 1;
  }
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
