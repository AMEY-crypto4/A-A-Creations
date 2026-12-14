// Settings: backups, audit log viewer, full data export, about/version.
import { all, appliedMigrations, one } from '../db.ts';
import { currentUser, rawReply } from '../router.ts';
import type { Router } from '../router.ts';
import { audit } from '../audit.ts';
import { isoNow, today } from '../util.ts';
import { backupNow, BACKUP_KEEP, listBackups } from '../backup.ts';

/** Columns never exported: credentials and session secrets. */
const EXPORT_EXCLUDE: Record<string, string[]> = {
  users: ['password_hash', 'totp_secret', 'totp_last_step'],
  sessions: ['token_hash'],
  recovery_codes: ['code_hash']
};

export default function settingsRoutes(r: Router): void {
  r.get(
    '/api/settings/backups',
    (ctx) => ({ backups: listBackups(ctx.app.config.backupsDir), keep: BACKUP_KEEP, dir: ctx.app.config.backupsDir }),
    { roles: ['owner'] }
  );

  r.post(
    '/api/settings/backups',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const b = backupNow(app.db, app.config.backupsDir, app.now());
      audit(app.db, isoNow(app), { actor: me, action: 'backup_create', targetType: 'backup', details: { file: b.file, mode: 'manual' } });
      return { backup: b, backups: listBackups(app.config.backupsDir) };
    },
    { roles: ['owner'] }
  );

  r.get(
    '/api/settings/audit',
    (ctx) => {
      const q = ctx.query;
      const where: string[] = [];
      const params: Array<string | number> = [];
      const action = (q.get('action') ?? '').slice(0, 60);
      if (action) {
        // Prefix match; LIKE wildcards in the filter are escaped (action names contain underscores).
        where.push("action LIKE ? ESCAPE '!'");
        params.push(`${action.replace(/[!%_]/g, '!$&')}%`);
      }
      const result = q.get('result') ?? '';
      if (['ok', 'denied', 'failed'].includes(result)) {
        where.push('result = ?');
        params.push(result);
      }
      const from = q.get('from') ?? '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
        where.push('at >= ?');
        params.push(`${from}T00:00:00`);
      }
      const to = q.get('to') ?? '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        where.push('at <= ?');
        params.push(`${to}T23:59:59.999Z`);
      }
      const page = Math.max(0, Math.min(10000, Number(q.get('page') ?? 0) || 0));
      const size = 100;
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const total = one<{ n: number }>(ctx.app.db, `SELECT COUNT(*) AS n FROM audit_log ${whereSql}`, ...params)?.n ?? 0;
      const entries = all(ctx.app.db, `SELECT * FROM audit_log ${whereSql} ORDER BY id DESC LIMIT ${size} OFFSET ${page * size}`, ...params);
      const actions = all<{ action: string }>(ctx.app.db, 'SELECT DISTINCT action FROM audit_log ORDER BY action').map((a) => a.action);
      return { entries, total, page, size, actions };
    },
    { roles: ['owner'] }
  );

  r.post(
    '/api/settings/export',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const tables = all<{ name: string }>(app.db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
      const data: Record<string, unknown[]> = {};
      let rows = 0;
      for (const t of tables) {
        const exclude = EXPORT_EXCLUDE[t] ?? [];
        const list = all<Record<string, unknown>>(app.db, `SELECT * FROM "${t.replace(/"/g, '""')}"`).map((row) => {
          for (const col of exclude) delete row[col];
          return row;
        });
        rows += list.length;
        data[t] = list;
      }
      audit(app.db, isoNow(app), { actor: me, action: 'data_export', targetType: 'database', details: { tables: tables.length, rows } });
      const body = JSON.stringify(
        { exportedAt: isoNow(app), app: 'A&A Studio', version: app.config.version, note: 'Passwords, TOTP secrets, recovery codes and session tokens are not exported.', tables: data },
        null,
        2
      );
      return rawReply(body, 'application/json; charset=utf-8', { 'Content-Disposition': `attachment; filename="studio-export-${today(app)}.json"` });
    },
    { roles: ['owner'], bodyLimit: 1024 }
  );

  r.get('/api/settings/about', (ctx) => {
    const app = ctx.app;
    return {
      version: app.config.version,
      node: process.version,
      sqlite: one<{ v: string }>(app.db, 'SELECT sqlite_version() AS v')?.v ?? '',
      dataDir: app.config.dataDir,
      businessJson: app.config.businessJsonPath,
      migrations: appliedMigrations(app.db),
      listening: `http://127.0.0.1:${app.config.port}`,
      // Private remote access through Tailscale Serve: the address and the allowed Tailscale logins, or null.
      remote: app.config.remote ? { address: app.config.remote.origin, logins: app.config.remote.logins } : null
    };
  });
}
