// Backups: VACUUM INTO a timestamped copy in <data>/backups, keep the newest 30, and take one
// automatically at start-up when the newest is older than 24 hours.
// Restore: stop Studio, copy a backup over <data>/studio.sqlite (delete studio.sqlite-wal and -shm), start.
// These copies are not encrypted and stay on this PC. For an encrypted copy to carry away (pendrive, cloud),
// see backup-cli.ts and docs/backups.md.
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { one } from './db.ts';
import type { DB } from './db.ts';

export const BACKUP_KEEP = 30;
export const AUTO_BACKUP_AFTER_MS = 24 * 60 * 60 * 1000;
const NAME_RE = /^studio-(\d{8})-(\d{6})(?:-(\d+))?\.sqlite$/;

export interface BackupInfo {
  file: string;
  size: number;
  created_at: string;
}

/** Local time as YYYYMMDD-HHMMSS (also used by backup-cli.ts for export and restore names). */
export function stamp(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function listBackups(dir: string): BackupInfo[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .map((f) => {
      const st = statSync(path.join(dir, f));
      return { file: f, size: st.size, created_at: st.mtime.toISOString() };
    })
    .sort((a, b) => sortKey(b.file).localeCompare(sortKey(a.file)));
}

/** studio-YYYYMMDD-HHMMSS[-n].sqlite -> sortable key (same-second copies ordered by n). */
function sortKey(file: string): string {
  const m = NAME_RE.exec(file);
  return m ? `${m[1]}${m[2]}${String(Number(m[3] ?? 1)).padStart(6, '0')}` : file;
}

export function pruneBackups(dir: string, keep = BACKUP_KEEP): string[] {
  const removed: string[] = [];
  for (const b of listBackups(dir).slice(keep)) {
    unlinkSync(path.join(dir, b.file));
    removed.push(b.file);
  }
  return removed;
}

export function backupNow(db: DB, dir: string, nowMs: number): BackupInfo {
  mkdirSync(dir, { recursive: true });
  const base = `studio-${stamp(nowMs)}`;
  let file = `${base}.sqlite`;
  for (let i = 2; existsSync(path.join(dir, file)); i++) file = `${base}-${i}.sqlite`;
  const target = path.join(dir, file);
  db.prepare('VACUUM INTO ?').run(target);
  const st = statSync(target);
  pruneBackups(dir);
  return { file, size: st.size, created_at: st.mtime.toISOString() };
}

/** True when there is data worth backing up and no backup from the last 24 hours. */
export function autoBackupDue(db: DB, dir: string, nowMs: number): boolean {
  const hasOwner = one<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM users')?.n ?? 0;
  if (!hasOwner) return false;
  const newest = listBackups(dir)[0];
  if (!newest) return true;
  return nowMs - Date.parse(newest.created_at) > AUTO_BACKUP_AFTER_MS;
}
