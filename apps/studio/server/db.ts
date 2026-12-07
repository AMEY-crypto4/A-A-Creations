// SQLite access (node:sqlite). WAL mode, foreign keys on, numbered migrations, small typed helpers.
//
// Migrations: server/migrations/NNN_name.sql, applied in order inside a transaction each, recorded in the
// `migrations` table. Never edit an applied migration; add a new file with the next number.
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { MIGRATIONS_DIR } from './config.ts';

export type DB = DatabaseSync;
export type Param = SQLInputValue | boolean | undefined;

export function openDb(file: string): DB {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA synchronous = NORMAL');
  return db;
}

function norm(params: Param[]): SQLInputValue[] {
  return params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : p));
}

export function one<T>(db: DB, sql: string, ...params: Param[]): T | undefined {
  return db.prepare(sql).get(...norm(params)) as T | undefined;
}

export function all<T>(db: DB, sql: string, ...params: Param[]): T[] {
  return db.prepare(sql).all(...norm(params)) as T[];
}

export function run(db: DB, sql: string, ...params: Param[]): { changes: number; lastInsertRowid: number } {
  const r = db.prepare(sql).run(...norm(params));
  return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
}

/**
 * Runs fn inside BEGIN IMMEDIATE ... COMMIT (takes the write lock up front, so two writers can never
 * interleave). Nested calls join the outer transaction.
 */
export function tx<T>(db: DB, fn: () => T): T {
  if (db.isTransaction) return fn();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw err;
  }
}

export interface MigrationFile {
  id: number;
  name: string;
  file: string;
}

export function listMigrations(dir = MIGRATIONS_DIR): MigrationFile[] {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const seen = new Set<number>();
  return files.map((name) => {
    const m = /^(\d{3})_[a-z0-9_]+\.sql$/.exec(name);
    if (!m) throw new Error(`Bad migration file name: ${name} (use NNN_snake_name.sql)`);
    const id = Number(m[1]);
    if (seen.has(id)) throw new Error(`Two migrations share number ${m[1]}`);
    seen.add(id);
    return { id, name, file: path.join(dir, name) };
  });
}

/** Applies pending migrations in order. Returns the names applied in this call. */
export function migrate(db: DB, dir = MIGRATIONS_DIR): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS migrations (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`);
  const applied = new Set(all<{ name: string }>(db, 'SELECT name FROM migrations').map((r) => r.name));
  const done: string[] = [];
  for (const m of listMigrations(dir)) {
    if (applied.has(m.name)) continue;
    const sql = readFileSync(m.file, 'utf8');
    tx(db, () => {
      db.exec(sql);
      run(db, 'INSERT INTO migrations (id, name) VALUES (?, ?)', m.id, m.name);
    });
    done.push(m.name);
  }
  return done;
}

export function appliedMigrations(db: DB): Array<{ id: number; name: string; applied_at: string }> {
  return all(db, 'SELECT id, name, applied_at FROM migrations ORDER BY id');
}
