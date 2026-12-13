// Compliance centre: consent register and withdrawal, rights requests (verify, erasure preview + confirm token),
// retention dry run vs purge (invoices kept), breach clock maths (incl. the 13 May 2027 start), confirm tokens
// and the session requirement. Test data only (example.com, +91 00000 0xxxx).
import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { all, run } from '../server/db.ts';
import { checkConfirmToken, issueConfirmToken, planHash } from '../server/confirm.ts';
import { HttpError } from '../server/errors.ts';
import { DPDP_IN_FORCE_LABEL, breachClocks, clockState, formatDuration } from '../shared/compliance.ts';
import type { BreachClockInput } from '../shared/compliance.ts';
import { Client, line, makeClient, rawRequest, signedIn } from './helpers.ts';
import { PNG } from './sitegen-fixtures.ts';
import type { TestServer } from './helpers.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

const HOUR = 3_600_000;
const HEADER = 'name,phone,email,business,website,message,form,request_type,consent_service,consent_marketing,notice_version,submitted_at,source_page';
const CSV = [
  HEADER,
  'Asha K,+91 00000 00401,asha@example.com,Asha Jewels,,Please audit my site,audit,,true,false,2026-12-04.v1,2026-12-01T09:00:00Z,/free-audit',
  'Ravi S,+91 00000 00402,ravi@example.com,=HYPERLINK("x"),,Need a catalogue,contact,,true,true,2026-12-04.v1,2026-12-01T10:00:00Z,/contact'
].join('\n');

async function setup() {
  const s = await signedIn();
  t = s.t;
  return { ...s, db: s.t.app.ctx.db };
}

describe('session and CSRF', () => {
  test('every compliance, data-request and proposal route needs a session; writes need X-Studio', async () => {
    const s = await setup();
    const anon = new Client(s.t);
    const mine = s.t.app.router.routes.filter((r) => /^\/api\/(compliance|data-requests|proposals|agreements)/.test(r.path));
    expect(mine.length).toBeGreaterThan(30);
    for (const route of mine) {
      expect(route.access).toBe('session');
      const res = await anon.req(route.method, route.path.replace(/:[A-Za-z]+/g, route.path.endsWith(':kind') ? 'dpa' : '1'), route.method === 'GET' ? undefined : {});
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
    }
    const noHeader = await rawRequest(s.t.port, 'POST', '/api/compliance/retention/preview', { Cookie: s.c.cookie, Origin: s.t.base, 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json' }, '{}');
    expect(noHeader.status).toBe(403);
  });
});

describe('consent register', () => {
  test('rows from imports and clients, filters, formula-safe CSV, withdrawal sets the fields and logs it', async () => {
    const { c, db } = await setup();
    expect((await c.post('/api/leads/import', { csv: CSV })).json).toMatchObject({ created: 2 });
    const clientId = await makeClient(c, { business_name: 'Kept Client', phone: '+91 00000 00403', email: 'kept@example.com' });
    // A name a spreadsheet would run as a formula, to check the CSV export
    run(db, "UPDATE clients SET consent_marketing = 1, business_name = '=1+2', contact_name = '' WHERE id = ?", clientId);

    const reg = (await c.get('/api/compliance/consent')).json;
    const rows = reg.rows as Array<{ key: string; who: string; purpose: string; status: string; notice_version: string; source: string; given_at: string; evidence: number; subject_id: number; subject_type: string }>;
    expect(rows.filter((r) => r.purpose === 'service_enquiry')).toHaveLength(2);
    const ravi = rows.find((r) => r.purpose === 'marketing' && r.who.includes('Ravi'))!;
    expect(ravi).toMatchObject({ notice_version: '2026-12-04.v1', given_at: '2026-12-01T10:00:00Z', evidence: 1 });
    expect(ravi.source).toContain('/contact');
    expect(rows.find((r) => r.subject_type === 'client')).toMatchObject({ purpose: 'marketing', status: 'given' });
    expect(rows.find((r) => r.who.includes('Asha') && r.purpose === 'marketing')).toMatchObject({ status: 'not_given' });

    const onlyMarketing = (await c.get('/api/compliance/consent?purpose=marketing&status=given')).json.rows as unknown[];
    expect(onlyMarketing).toHaveLength(2);
    expect((await c.get('/api/compliance/consent?purpose=bogus')).status).toBe(400);

    const csv = await c.post('/api/compliance/consent/export', { purpose: 'marketing' });
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text.split('\r\n')[0]).toBe('record,who,purpose,status,given_at,notice_version,source,withdrawn_at,do_not_contact,evidence_records');
    expect(csv.text).toContain(",'=1+2,"); // a cell that a spreadsheet would run is neutralised
    expect(csv.text).not.toMatch(/(^|,)=1\+2/m);

    // Withdrawal: "stop all contact" on Ravi's lead
    const before = Date.parse('2026-12-07T10:30:00.000Z');
    const w = await c.post('/api/compliance/consent/withdraw', { subject_type: 'lead', subject_id: ravi.subject_id, scope: 'all', channel: 'whatsapp', at: new Date(Math.min(before, Date.now())).toISOString() });
    expect(w.status).toBe(200);
    expect(w.json.changed).toBe(1);
    const lead = (await c.get(`/api/leads/${ravi.subject_id}`)).json;
    expect(lead.lead.consent_marketing).toBe(0);
    expect(lead.lead.do_not_contact).toBe(1);
    expect(lead.lead.marketing_withdrawn_at).toBeTruthy();
    expect(lead.activities.some((a: { summary: string }) => a.summary.startsWith('Marketing consent withdrawn (by WhatsApp'))).toBe(true);
    const events = all<{ event: string; channel: string; subject_hash: string }>(db, 'SELECT event, channel, subject_hash FROM consent_events ORDER BY id');
    expect(events.map((e) => e.event)).toEqual(['marketing_withdrawn', 'do_not_contact']);
    expect(events[0]!.subject_hash).toMatch(/^[0-9a-f]{64}$/);
    // Append-only
    expect(() => run(db, "UPDATE consent_events SET channel = 'email'")).toThrow(/append-only/);

    const after = (await c.get('/api/compliance/consent?status=withdrawn')).json.rows as Array<{ subject_id: number; withdrawn_at: string; do_not_contact: boolean }>;
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ subject_id: ravi.subject_id, do_not_contact: true });

    // Again: nothing changes; future time refused; audit holds no personal data
    expect((await c.post('/api/compliance/consent/withdraw', { subject_type: 'lead', subject_id: ravi.subject_id, scope: 'all', channel: 'email' })).json.changed).toBe(0);
    expect((await c.post('/api/compliance/consent/withdraw', { subject_type: 'lead', subject_id: ravi.subject_id, scope: 'marketing', channel: 'email', at: '2099-01-01T00:00:00Z' })).status).toBe(400);
    const audit = (await c.get('/api/settings/audit?action=consent_')).json;
    expect(audit.entries.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(audit.entries)).not.toMatch(/example\.com|Ravi|00402/);
  });
});

describe('rights requests', () => {
  test('logged from WhatsApp with a 30-day clock; erasure needs verification, a preview token and keeps invoices', async () => {
    const { c, db, t: srv } = await setup();
    expect((await c.post('/api/leads/import', { csv: CSV })).json).toMatchObject({ created: 2 });
    const clientId = await makeClient(c, { business_name: 'Asha Jewels Pvt', phone: '+91 00000 00401', email: 'asha@example.com' });
    const q = (await c.post('/api/quotes', { client_id: clientId, title: 'Website', lines: [line('Growth', 19999)], discount_percent: 0, tax_rate: 18, notes: '' })).json.quote;
    await c.post(`/api/quotes/${q.id}/status`, { status: 'accepted' });
    expect((await c.post(`/api/quotes/${q.id}/deposit-invoice`)).status).toBe(200);
    // A generated website with a photo: it holds contact details, so erasure removes it with its files
    const site = (await c.post('/api/sitegen/sites', { client_id: clientId, template: 'jeweller' })).json.site;
    expect((await c.post(`/api/sitegen/sites/${site.id}/images`, { kind: 'catalogue', filename: 'ring.png', data: PNG.toString('base64') })).status).toBe(200);
    const siteFolder = path.join(srv.dir, 'data', 'sites', String(site.id));
    expect(existsSync(siteFolder)).toBe(true);

    const received = new Date(srv.clock.now - 2 * 24 * HOUR).toISOString();
    expect((await c.post('/api/data-requests', { request_type: 'erasure', channel: 'whatsapp', received_at: received, name: 'Asha K', phone: '', email: '', message: '' })).status).toBe(400);
    const created = await c.post('/api/data-requests', { request_type: 'erasure', channel: 'whatsapp', received_at: received, name: 'Asha K', phone: '+91 00000 00401', email: '', message: 'Please delete my details' });
    expect(created.status).toBe(200);
    const id = created.json.id as number;

    const list = (await c.get('/api/data-requests?status=active')).json;
    expect(list.open).toBe(1);
    expect(list.requests[0]).toMatchObject({ id, channel: 'whatsapp', days_left: 28, label: 'Erasure' });

    const detail = (await c.get(`/api/data-requests/${id}`)).json;
    expect(detail.matches.leads).toHaveLength(1);
    expect(detail.matches.clients).toHaveLength(1);
    expect(detail.clock.days_left).toBe(28);

    // Not verified yet
    expect((await c.post(`/api/data-requests/${id}/erasure/preview`)).status).toBe(409);
    expect((await c.post(`/api/data-requests/${id}/verify`, { method: 'reply_from_contact' })).status).toBe(200);

    const preview = (await c.post(`/api/data-requests/${id}/erasure/preview`)).json;
    expect(preview.summary).toMatchObject({ leads: 1, clients: 0, restricted: 1 });
    expect(preview.plan.restricted[0]).toMatchObject({ id: clientId, fields: expect.arrayContaining(['contact_name', 'phone', 'email']) });
    expect(preview.plan.kept.map((k: { what: string }) => k.what)).toContain('Invoices and payments');
    expect(preview.confirm.token).toMatch(/^\d{13}\./);

    // No token, a forged token, a token for another request
    expect((await c.post(`/api/data-requests/${id}/erasure`, {})).status).toBe(400);
    expect((await c.post(`/api/data-requests/${id}/erasure`, { token: 'nope' })).status).toBe(400);
    const other = preview.confirm.token.replace(/.$/, (ch: string) => (ch === 'A' ? 'B' : 'A'));
    expect((await c.post(`/api/data-requests/${id}/erasure`, { token: other })).status).toBe(409);

    const done = await c.post(`/api/data-requests/${id}/erasure`, { token: preview.confirm.token });
    expect(done.status).toBe(200);
    expect(done.json.summary).toMatchObject({ leads: 1, restricted: 1 });
    expect(all(db, "SELECT id FROM leads WHERE phone = '+91 00000 00401'")).toHaveLength(0);
    const kept = (await c.get(`/api/clients/${clientId}`)).json.client;
    expect(kept).toMatchObject({ business_name: 'Asha Jewels Pvt', contact_name: '', phone: '', email: '', do_not_contact: 1 });
    expect(all(db, 'SELECT id FROM invoices WHERE client_id = ?', clientId)).toHaveLength(1);
    expect(all(db, 'SELECT id FROM sites WHERE client_id = ?', clientId)).toHaveLength(0);
    expect(existsSync(siteFolder)).toBe(false);
    // The same token cannot run twice (the plan changed)
    expect((await c.post(`/api/data-requests/${id}/erasure`, { token: preview.confirm.token })).status).toBe(409);

    // Action log and audit: ids and counts, no personal data
    const actions = (await c.get(`/api/data-requests/${id}`)).json.actions as Array<{ action: string; summary: string }>;
    expect(actions.map((a) => a.action)).toEqual(['logged', 'verified', 'erasure']);
    expect(actions[2]!.summary).toMatch(/Erased 1 lead \(#\d+\)/);
    const audit = (await c.get('/api/settings/audit?action=dsr_')).json;
    expect(JSON.stringify(audit.entries)).not.toMatch(/example\.com|Asha|00401/);
    expect(audit.entries.find((e: { action: string }) => e.action === 'dsr_erasure').details).toContain(`client_restricted:${clientId}`);

    // Close needs a resolution
    expect((await c.post(`/api/data-requests/${id}/close`, { status: 'done', resolution: '' })).status).toBe(400);
    expect((await c.post(`/api/data-requests/${id}/close`, { status: 'done', resolution: 'Erased; invoice kept for tax. Replied on WhatsApp.' })).status).toBe(200);
    expect((await c.get(`/api/data-requests/${id}`)).json.request).toMatchObject({ status: 'done', resolution: 'Erased; invoice kept for tax. Replied on WhatsApp.' });
    expect((await c.post(`/api/data-requests/${id}/verify`, { method: 'known_client' })).status).toBe(409);
  });
});

describe('retention', () => {
  test('dry run removes nothing; purge needs the token, removes only what was shown and keeps invoices', async () => {
    const { c, db, t: srv } = await setup();
    const old = '2024-01-01T00:00:00.000Z';
    const cold = (await c.post('/api/leads', { business_name: 'Old Cold Lead', source: 'other' })).json.lead.id as number;
    const fresh = (await c.post('/api/leads', { business_name: 'Fresh Lead', source: 'other' })).json.lead.id as number;
    run(db, 'UPDATE leads SET created_at = ?, updated_at = ? WHERE id = ?', old, old, cold);
    run(db, 'UPDATE activities SET at = ? WHERE lead_id = ?', old, cold);

    // A client with an accepted quote and an invoice: never purged, however old
    const billed = await makeClient(c, { business_name: 'Billed Client', phone: '+91 00000 00411', email: 'billed@example.com' });
    const q = (await c.post('/api/quotes', { client_id: billed, title: 'Site', lines: [line('Starter', 7999)], discount_percent: 0, tax_rate: 18, notes: '' })).json.quote;
    await c.post(`/api/quotes/${q.id}/status`, { status: 'accepted' });
    await c.post(`/api/quotes/${q.id}/deposit-invoice`);
    // An old quote that was never accepted, and an old client with no work at all
    const q2 = (await c.post('/api/quotes', { client_id: billed, title: 'Old idea', lines: [line('Extra', 1999)], discount_percent: 0, tax_rate: 18, notes: '' })).json.quote;
    run(db, "UPDATE quotes SET issue_date = '2024-01-01', status = 'declined' WHERE id = ?", q2.id);
    run(db, "UPDATE clients SET updated_at = ?, stage = 'lead' WHERE id = ?", old, billed);
    run(db, 'UPDATE activities SET at = ? WHERE client_id = ?', old, billed);
    const empty = await makeClient(c, { business_name: 'Empty Client', phone: '+91 00000 00412', email: 'empty@example.com' });
    run(db, "UPDATE clients SET updated_at = ?, stage = 'lost' WHERE id = ?", old, empty);
    run(db, 'UPDATE activities SET at = ? WHERE client_id = ?', old, empty);
    const invoicesBefore = all(db, 'SELECT id FROM invoices').length;
    expect(invoicesBefore).toBe(1);

    const preview = (await c.post('/api/compliance/retention/preview')).json;
    const byId = Object.fromEntries((preview.plan.rules as Array<{ id: string; count: number; ids: number[] }>).map((r) => [r.id, r]));
    expect(byId.cold_leads).toMatchObject({ count: 1, ids: [cold] });
    expect(byId.quotes).toMatchObject({ count: 1, ids: [q2.id] });
    expect(byId.clients).toMatchObject({ count: 1, ids: [empty] });
    expect(preview.plan.total).toBe(3);
    expect(preview.plan.kept.find((k: { what: string }) => k.what === 'Invoices and payments').count).toBe(1);
    // Dry run removed nothing and was logged with counts only
    expect(all(db, 'SELECT id FROM leads WHERE id = ?', cold)).toHaveLength(1);
    const runs = all<{ mode: string; counts: string; total: number }>(db, 'SELECT mode, counts, total FROM retention_runs');
    expect(runs).toEqual([{ mode: 'dry_run', counts: expect.stringContaining('"cold_leads":1'), total: 3 }]);

    // Missing, forged, stale and expired tokens
    expect((await c.post('/api/compliance/retention/purge', {})).status).toBe(400);
    expect((await c.post('/api/compliance/retention/purge', { token: '123.abc' })).status).toBe(400);
    run(db, 'UPDATE leads SET created_at = ?, updated_at = ? WHERE id = ?', old, old, fresh);
    run(db, 'UPDATE activities SET at = ? WHERE lead_id = ?', old, fresh);
    expect((await c.post('/api/compliance/retention/purge', { token: preview.confirm.token })).status).toBe(409); // data changed since the preview
    const again = (await c.post('/api/compliance/retention/preview')).json;
    expect(again.plan.total).toBe(4);
    srv.clock.now += 11 * 60_000;
    expect((await c.post('/api/compliance/retention/purge', { token: again.confirm.token })).status).toBe(409); // older than 10 minutes
    const third = (await c.post('/api/compliance/retention/preview')).json;
    const purged = await c.post('/api/compliance/retention/purge', { token: third.confirm.token });
    expect(purged.status).toBe(200);
    expect(purged.json).toMatchObject({ total: 4, counts: { cold_leads: 2, quotes: 1, clients: 1 } });

    expect(all(db, 'SELECT id FROM leads')).toHaveLength(0);
    expect(all(db, 'SELECT id FROM clients ORDER BY id').map((x: any) => x.id)).toEqual([billed]);
    expect(all(db, 'SELECT id FROM quotes').map((x: any) => x.id)).toEqual([q.id]);
    expect(all(db, 'SELECT id FROM invoices')).toHaveLength(invoicesBefore);
    const audit = (await c.get('/api/settings/audit?action=retention_purge')).json.entries;
    expect(audit).toHaveLength(1);
    expect(JSON.parse(audit[0].details)).toMatchObject({ mode: 'purge', count: 4, cold_leads: 2 });
    expect(audit[0].details).not.toMatch(/Cold|Empty|example/);
    // Nothing left: no token is issued
    expect((await c.post('/api/compliance/retention/preview')).json.confirm).toBeNull();
  });

  test('rule periods are validated within their limits', async () => {
    const { c } = await setup();
    const cur = (await c.get('/api/compliance/retention')).json.plan.rules as Array<{ id: string; months: number }>;
    const months = Object.fromEntries(cur.map((r) => [r.id, r.months]));
    expect((await c.put('/api/compliance/retention/rules', { months: { ...months, cold_leads: 0 } })).status).toBe(400);
    const ok = await c.put('/api/compliance/retention/rules', { months: { ...months, cold_leads: 9 } });
    expect(ok.status).toBe(200);
    expect(ok.json.months.cold_leads).toBe(9);
  });
});

describe('breach clocks', () => {
  const base: BreachClockInput = { aware_at: '2026-12-08T10:00:00.000Z', role: 'fiduciary', cert_in_applies: 1, cert_in_sent_at: null, board_initial_sent_at: null, board_detailed_sent_at: null, principals_notified_at: null, client_notified_at: null };
  const byKind = (b: BreachClockInput) => Object.fromEntries(breachClocks(b).map((c) => [c.kind, c]));

  test('CERT-In 6 h today; Board without delay and 72 h only from 13 May 2027; client 24 h when A&A is processor', () => {
    expect(DPDP_IN_FORCE_LABEL).toBe('from 13 May 2027');
    const c = byKind(base);
    expect(c.cert_in).toMatchObject({ dueAt: '2026-12-08T16:00:00.000Z', inForce: true, applies: true });
    expect(c.board_initial).toMatchObject({ dueAt: null, deadline: 'Without delay', inForce: false });
    expect(c.board_detailed).toMatchObject({ dueAt: '2026-12-11T10:00:00.000Z', inForce: false });
    expect(c.board_detailed!.basis).toContain('from 13 May 2027');
    expect(c.client).toMatchObject({ applies: false });

    const now = Date.parse(base.aware_at);
    expect(clockState(c.cert_in!, now + 5 * HOUR)).toEqual({ state: 'running', msLeft: HOUR });
    expect(clockState(c.cert_in!, now + 7 * HOUR)).toEqual({ state: 'overdue', msLeft: -HOUR });
    expect(clockState(c.board_detailed!, now).state).toBe('not_in_force');
    expect(clockState(c.client!, now).state).toBe('not_needed');

    // 13 May 2027 00:00 IST is the first moment the DPDP clocks run
    expect(byKind({ ...base, aware_at: '2027-05-12T18:29:59.000Z' }).board_detailed!.inForce).toBe(false);
    const may = byKind({ ...base, aware_at: '2027-05-13T00:00:00+05:30' });
    expect(may.board_detailed).toMatchObject({ inForce: true, dueAt: '2027-05-15T18:30:00.000Z' });
    expect(clockState(may.board_initial!, Date.parse('2027-05-13T00:00:00+05:30')).state).toBe('asap');

    const proc = byKind({ ...base, role: 'processor', client_notified_at: null });
    expect(proc.client).toMatchObject({ applies: true, inForce: true, dueAt: '2026-12-09T10:00:00.000Z' });
    expect(proc.board_detailed!.applies).toBe(false);
    expect(clockState(byKind({ ...base, cert_in_sent_at: '2026-12-08T12:00:00.000Z' }).cert_in!, now + 9 * HOUR).state).toBe('sent');
    expect(clockState(byKind({ ...base, cert_in_applies: 0 }).cert_in!, now).state).toBe('not_needed');

    expect(formatDuration(5 * HOUR + 3 * 60_000 + 9_000)).toBe('5 h 03 min 09 s');
    expect(formatDuration(-(2 * 24 * HOUR + 4 * HOUR + 10 * 60_000))).toBe('2 d 4 h 10 min');
    expect(formatDuration(59_000)).toBe('0 min 59 s');
  });

  test('record, tick notices, templates A to D, lessons and close', async () => {
    const { c, t: srv } = await setup();
    const clientId = await makeClient(c);
    const aware = new Date(srv.clock.now - 2 * HOUR).toISOString();
    const detected = new Date(srv.clock.now - 3 * HOUR).toISOString();
    const body = { title: 'Form spam bot read submissions', description: 'A misconfigured form exposed enquiries.', detected_at: detected, aware_at: aware, role: 'processor', client_id: null, data_categories: ['names', 'phones'], systems: ['N3'], people_affected: 12, cert_in_applies: true, cause: '', mitigation: 'Form disabled and keys rotated.', remediation: '', lessons: '' };
    expect((await c.post('/api/compliance/breaches', body)).status).toBe(400); // processor needs a client
    expect((await c.post('/api/compliance/breaches', { ...body, client_id: clientId, detected_at: aware, aware_at: detected })).status).toBe(400); // detected after aware
    expect((await c.post('/api/compliance/breaches', { ...body, client_id: clientId, aware_at: '2099-01-01T00:00:00Z' })).status).toBe(400);
    const created = await c.post('/api/compliance/breaches', { ...body, client_id: clientId });
    expect(created.status).toBe(200);
    const id = created.json.breach.id as number;
    expect(created.json.breach.clocks.map((x: { kind: string }) => x.kind)).toEqual(['cert_in', 'board_initial', 'board_detailed', 'principals', 'client']);

    const detail = (await c.get(`/api/compliance/breaches/${id}`)).json;
    expect(detail.templates.map((x: { id: string }) => x.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(detail.templates[2].text).toContain('incident@cert-in.org.in');
    expect(detail.templates[3].text).toContain('Test Jewellers');
    expect(detail.templates[0].text).toContain('names, phone numbers');

    const tick = await c.post(`/api/compliance/breaches/${id}/notice`, { kind: 'cert_in', sent: true });
    expect(tick.status).toBe(200);
    const cert = tick.json.breach.clocks.find((x: { kind: string }) => x.kind === 'cert_in');
    expect(cert.sentAt).toBe(new Date(srv.clock.now).toISOString());
    expect((await c.post(`/api/compliance/breaches/${id}/notice`, { kind: 'client', sent: true, at: new Date(srv.clock.now - HOUR).toISOString() })).status).toBe(200);
    const untick = (await c.post(`/api/compliance/breaches/${id}/notice`, { kind: 'cert_in', sent: false })).json.breach;
    expect(untick.cert_in_sent_at).toBeNull();

    expect((await c.post(`/api/compliance/breaches/${id}/close`, { lessons: '' })).status).toBe(400);
    expect((await c.post(`/api/compliance/breaches/${id}/close`, { lessons: 'Check form settings after every deploy.' })).json.breach).toMatchObject({ status: 'closed' });
    expect((await c.put(`/api/compliance/breaches/${id}`, { ...body, client_id: clientId })).status).toBe(409);
    expect((await c.post(`/api/compliance/breaches/${id}/reopen`)).json.breach.status).toBe('open');

    const overview = (await c.get('/api/compliance/overview')).json;
    expect(overview.breaches).toHaveLength(1);
    expect(overview.review).toMatchObject({ last_done_on: null, overdue: true });
    const audit = (await c.get('/api/settings/audit?action=breach_')).json.entries;
    expect(JSON.stringify(audit)).not.toMatch(/spam|misconfigured|Jewellers/);
  });
});

describe('confirm tokens', () => {
  test('bound to action, target and plan; expire after 10 minutes', () => {
    const now = Date.parse('2026-12-08T10:00:00Z');
    const h = planHash({ ids: [1, 2] });
    const { token } = issueConfirmToken('dsr_erasure', 7, h, now);
    expect(() => checkConfirmToken(token, 'dsr_erasure', 7, h, now + 60_000)).not.toThrow();
    const status = (fn: () => void) => {
      try {
        fn();
        return 200;
      } catch (e) {
        return (e as HttpError).status;
      }
    };
    expect(status(() => checkConfirmToken(token, 'dsr_erasure', 8, h, now))).toBe(409);
    expect(status(() => checkConfirmToken(token, 'retention_purge', 7, h, now))).toBe(409);
    expect(status(() => checkConfirmToken(token, 'dsr_erasure', 7, planHash({ ids: [1] }), now))).toBe(409);
    expect(status(() => checkConfirmToken(token, 'dsr_erasure', 7, h, now + 10 * 60_000 + 1))).toBe(409);
    expect(status(() => checkConfirmToken(undefined, 'dsr_erasure', 7, h, now))).toBe(400);
    expect(status(() => checkConfirmToken(`${token}x`, 'dsr_erasure', 7, h, now))).toBe(400);
  });
});

describe('documents and reviews', () => {
  test('DPA and checklists fill from the business profile and the client; ISMS review tracks last-done dates', async () => {
    const { c } = await setup();
    const clientId = await makeClient(c, { industry: 'clinics' });
    expect((await c.get('/api/compliance/documents/dpa')).status).toBe(400);
    const dpa = (await c.get(`/api/compliance/documents/dpa?client_id=${clientId}`)).json.doc;
    expect(dpa.notice).toBe('Template, not legal advice; have a lawyer review before relying on it.');
    expect(dpa.parties[0]).toMatchObject({ role: 'Client (Data Fiduciary)', name: 'Test Jewellers' });
    expect(JSON.stringify(dpa)).toContain('within 24 hours');
    expect(JSON.stringify(dpa)).not.toMatch(/certified|compliant/i);
    const pre = (await c.get(`/api/compliance/documents/prelaunch?client_id=${clientId}`)).json.doc;
    expect(JSON.stringify(pre)).toContain('health data is sensitive');
    expect((await c.get('/api/compliance/documents/bogus')).status).toBe(400);

    expect((await c.post('/api/compliance/reviews', { done_on: '2099-01-01', items: [], notes: '' })).status).toBe(400);
    const today = (await c.get('/api/compliance/overview')).json.today as string;
    expect((await c.post('/api/compliance/reviews', { done_on: today, items: ['mfa', 'restore'], restore_tested_on: today, notes: 'All fine.' })).status).toBe(200);
    const st = (await c.get('/api/compliance/reviews')).json.status;
    expect(st).toMatchObject({ last_done_on: today, overdue: false });
    expect(st.items.find((i: { id: string }) => i.id === 'mfa').last_done).toBe(today);
    expect(st.items.find((i: { id: string }) => i.id === 'deps').last_done).toBeNull();
    const isms = (await c.get('/api/compliance/documents/isms-review')).json.doc;
    expect(isms.sections[0].table.rows[0][2]).toBe(today);
  });
});
