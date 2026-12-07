import { afterEach, describe, expect, test } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { signedIn } from './helpers.ts';
import type { Client, TestServer } from './helpers.ts';
import { audit } from '../server/audit.ts';
import { backupNow, listBackups, pruneBackups } from '../server/backup.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

async function currentPublic(c: Client): Promise<Record<string, any>> {
  return (await c.get('/api/profile')).json.public;
}

describe('business profile (business.json)', () => {
  test('writes atomically to the configured copy, keeps $comment keys and unlisted keys, logs field names', async () => {
    const s = await signedIn();
    t = s.t;
    const before = readFileSync(t.businessPath, 'utf8');
    const profile = (await s.c.get('/api/profile')).json;
    expect(profile.file).toBe(t.businessPath);
    expect(profile.placeholders).toEqual(expect.arrayContaining(['legal.legalName', 'legal.udyamNumber']));
    expect(profile.comments.legal).toMatch(/Udyam/);
    const pub = profile.public;
    pub.legal.udyamNumber = 'UDYAM-MH-18-0012345';
    pub.legal.legalName = 'Test Legal Name';
    const res = await s.c.put('/api/profile/public', pub);
    expect(res.status).toBe(200);
    expect(res.json.changed.sort()).toEqual(['legal.legalName', 'legal.udyamNumber']);
    expect(res.json.rebuildNeeded).toBe(true);
    const after = JSON.parse(readFileSync(t.businessPath, 'utf8'));
    expect(after.$comment).toBe(JSON.parse(before).$comment);
    expect(after.legal.$comment).toBe(JSON.parse(before).legal.$comment);
    expect(after.owner.$comment).toBeTruthy();
    expect(after.notices).toEqual(JSON.parse(before).notices);
    expect(after.legal.udyamNumber).toBe('UDYAM-MH-18-0012345');
    expect(Object.keys(after)).toEqual(Object.keys(JSON.parse(before)));
    expect(readFileSync(t.businessPath, 'utf8').endsWith('}\n')).toBe(true);
    expect(readdirSync(path.dirname(t.businessPath)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    const row = t.app.ctx.db.prepare("SELECT details FROM audit_log WHERE action = 'profile_update'").get() as { details: string };
    expect(JSON.parse(row.details).fields).toEqual(expect.arrayContaining(['legal.udyamNumber']));
    expect(row.details).not.toContain('Test Legal Name');
    // The repo's real file was not touched
    expect(t.businessPath).not.toMatch(/content[\\/]business\.json$/);
  });

  test('rejects an invalid Udyam number and GSTIN, and needs a GSTIN when GST-registered', async () => {
    const s = await signedIn();
    t = s.t;
    const original = readFileSync(t.businessPath, 'utf8');
    const pub = await currentPublic(s.c);
    const bad1 = await s.c.put('/api/profile/public', { ...pub, legal: { ...pub.legal, udyamNumber: 'UDYAM-MH-1-123' } });
    expect(bad1.status).toBe(400);
    expect(bad1.json.error.fields['legal.udyamNumber']).toMatch(/UDYAM-XX-00-0000000/);
    const bad2 = await s.c.put('/api/profile/public', { ...pub, legal: { ...pub.legal, gstRegistered: true, gstin: '27ABCDE1234F1X5' } });
    expect(bad2.status).toBe(400);
    expect(bad2.json.error.fields['legal.gstin']).toMatch(/15 characters/);
    const bad3 = await s.c.put('/api/profile/public', { ...pub, legal: { ...pub.legal, gstRegistered: true, gstin: '' } });
    expect(bad3.json.error.fields['legal.gstin']).toMatch(/GSTIN/);
    const bad4 = await s.c.put('/api/profile/public', { ...pub, contact: { ...pub.contact, email: 'not-an-email' }, site: { url: 'javascript:alert(1)' } });
    expect(Object.keys(bad4.json.error.fields)).toEqual(expect.arrayContaining(['contact.email', 'site.url']));
    expect(readFileSync(t.businessPath, 'utf8')).toBe(original);
    const ok = await s.c.put('/api/profile/public', { ...pub, legal: { ...pub.legal, gstRegistered: true, gstin: '27abcde1234f1z5' } });
    expect(ok.status).toBe(200);
    expect(JSON.parse(readFileSync(t.businessPath, 'utf8')).legal.gstin).toBe('27ABCDE1234F1Z5');
  });

  test('injected keys are never written to business.json', async () => {
    const s = await signedIn();
    t = s.t;
    const pub = await currentPublic(s.c);
    const res = await s.c.put('/api/profile/public', { ...pub, evil: { x: 1 }, legal: { ...pub.legal, bankAccount: '123456789' } });
    expect(res.status).toBe(200);
    const after = readFileSync(t.businessPath, 'utf8');
    expect(after).not.toContain('evil');
    expect(after).not.toContain('bankAccount');
  });

  test('private fields stay in the database, never in business.json', async () => {
    const s = await signedIn();
    t = s.t;
    const bad = await s.c.put('/api/profile/private', { registered_address: '', bank_account_name: '', bank_name: '', bank_account_number: '12345', bank_ifsc: 'XXXX', upi_id: 'nope' });
    expect(Object.keys(bad.json.error.fields).sort()).toEqual(['bank_account_number', 'bank_ifsc', 'upi_id']);
    const ok = await s.c.put('/api/profile/private', {
      registered_address: 'Test address line',
      bank_account_name: 'Test Account',
      bank_name: 'Test Bank',
      bank_account_number: '000000000001',
      bank_ifsc: 'test0000001',
      upi_id: 'test@upi'
    });
    expect(ok.status).toBe(200);
    expect(ok.json.private.bank_ifsc).toBe('TEST0000001');
    expect(readFileSync(t.businessPath, 'utf8')).not.toContain('000000000001');
    expect(readFileSync(t.businessPath, 'utf8')).not.toContain('test@upi');
    const row = t.app.ctx.db.prepare("SELECT details FROM audit_log WHERE action = 'profile_private_update'").get() as { details: string };
    expect(row.details).not.toContain('000000000001');
  });

  test('price list view uses the workbook margin maths', async () => {
    const s = await signedIn();
    t = s.t;
    const res = (await s.c.get('/api/profile/pricing')).json;
    const growth = res.packages.find((p: { id: string }) => p.id === 'growth');
    expect(growth.margin.cost).toBe(14 * 300);
    expect(growth.margin.profit).toBe(19999 - 4200);
  });
});

describe('audit log', () => {
  test('rejects UPDATE and DELETE (append-only triggers)', async () => {
    const s = await signedIn();
    t = s.t;
    const db = t.app.ctx.db;
    expect(() => db.prepare("UPDATE audit_log SET action = 'x'").run()).toThrow(/append-only/);
    expect(() => db.prepare('DELETE FROM audit_log').run()).toThrow(/append-only/);
    expect((db.prepare('SELECT COUNT(*) AS n FROM audit_log').get() as { n: number }).n).toBeGreaterThan(0);
  });

  test('details never keep personal or secret keys', async () => {
    const s = await signedIn();
    t = s.t;
    const db = t.app.ctx.db;
    audit(db, new Date().toISOString(), { actor: null, action: 'probe', details: { password: 'x', email: 'a@b.c', phone: '1', count: 2, fields: ['phone'] } });
    const row = db.prepare("SELECT details FROM audit_log WHERE action = 'probe'").get() as { details: string };
    expect(JSON.parse(row.details)).toEqual({ count: 2, fields: ['phone'] });
  });

  test('sign-in, backup and export are logged; viewer filters work', async () => {
    const s = await signedIn();
    t = s.t;
    expect((await s.c.post('/api/settings/backups')).status).toBe(200);
    const exp = await s.c.post('/api/settings/export');
    expect(exp.headers['content-disposition']).toMatch(/studio-export-/);
    const data = JSON.parse(exp.text);
    expect(Object.keys(data.tables)).toEqual(expect.arrayContaining(['leads', 'clients', 'quotes', 'invoices', 'audit_log', 'consent_records']));
    expect(exp.text).not.toMatch(/password_hash|totp_secret|token_hash|code_hash/);
    const log = (await s.c.get('/api/settings/audit')).json;
    expect(log.actions).toEqual(expect.arrayContaining(['setup_complete', 'sign_in', 'backup_create', 'data_export']));
    const filtered = (await s.c.get('/api/settings/audit?action=backup')).json;
    expect(filtered.entries.every((e: { action: string }) => e.action.startsWith('backup'))).toBe(true);
  });
});

describe('backups', () => {
  test('VACUUM INTO a timestamped file, listed newest first, pruned to 30', async () => {
    const s = await signedIn();
    t = s.t;
    const dir = t.app.ctx.config.backupsDir;
    const res = await s.c.post('/api/settings/backups');
    expect(res.json.backup.file).toMatch(/^studio-\d{8}-\d{6}(-\d+)?\.sqlite$/);
    expect(existsSync(path.join(dir, res.json.backup.file))).toBe(true);
    for (let i = 0; i < 31; i++) backupNow(t.app.ctx.db, dir, t.clock.now);
    pruneBackups(dir);
    expect(listBackups(dir)).toHaveLength(30);
    // The backup is a working database
    const { DatabaseSync } = await import('node:sqlite');
    const copy = new DatabaseSync(path.join(dir, listBackups(dir)[0]!.file));
    expect((copy.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n).toBe(1);
    copy.close();
  });
});
