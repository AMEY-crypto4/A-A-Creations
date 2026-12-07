import { afterEach, describe, expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { parseCsv, toCsv, detectFormat } from '../server/csv.ts';
import { signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

const GENERIC = [
  'business_name,contact_name,phone,email,city,industry,source,status,notes,website,instagram,follow_up_date',
  'Sample Jewellers,Asha K,+91 00000 00011,asha@example.com,Mumbai,Jewellers,Walk-in,Contacted,"Wants a catalogue, maybe ""Diwali"" offer",sample-jewellers.example,,2026-12-10',
  'Demo Clinic,,+91 00000 00012,,Pune,clinic,Google Maps,new,,https://demo-clinic.example,,',
  ',,,,,,,,,,,'
].join('\r\n');

const NETLIFY = [
  'name,phone,email,business,website,message,form,consent_service,consent_marketing,notice_version,submitted_at,source_page',
  'Ravi S,+91 00000 00021,ravi@example.com,Ravi Sweets,https://www.instagram.com/ravisweets.example,Need a website,audit-request,true,false,2026-12-04.v1,2026-12-05T10:00:00Z,/audit',
  'Meena P,,meena@example.com,Meena Salon,meena-salon.example,Price?,contact,on,on,2026-12-04.v1,2026-12-06T11:30:00Z,/contact'
].join('\n');

describe('CSV parsing', () => {
  test('quotes, doubled quotes, CRLF, BOM, embedded newlines', () => {
    const rows = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","multi\nline"\n');
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'multi\nline']
    ]);
  });

  test('format detection', () => {
    expect(detectFormat(['business_name', 'phone'])).toBe('generic');
    expect(detectFormat(['name', 'phone', 'email', 'business', 'website', 'message'])).toBe('netlify');
  });

  test('export neutralises spreadsheet formulas', () => {
    const csv = toCsv([['name', 'note'], ['=HYPERLINK("http://evil")', '+1+2'], ['-3', '@SUM(A1)'], ['\tTab', 'normal, with comma']]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain("'+1+2");
    expect(csv).toContain("'-3,'@SUM(A1)");
    expect(csv).toContain(`'\tTab,"normal, with comma"`);
  });
});

describe('lead import', () => {
  test('generic template: preview maps columns, import creates leads, skips empty rows', async () => {
    const s = await signedIn();
    t = s.t;
    const preview = await s.c.post('/api/leads/import/preview', { csv: GENERIC });
    expect(preview.status).toBe(200);
    expect(preview.json.format).toBe('generic');
    expect(preview.json.mapping.business_name).toBe('business_name');
    expect(preview.json.total).toBe(2);
    const first = preview.json.rows[0].lead;
    expect(first).toMatchObject({ business_name: 'Sample Jewellers', industry: 'jewellers', source: 'walk_in', status: 'contacted', follow_up_date: '2026-12-10', website: 'https://sample-jewellers.example/' });
    expect(first.notes).toBe('Wants a catalogue, maybe "Diwali" offer');
    expect(preview.json.rows[1].lead).toMatchObject({ industry: 'clinics', source: 'google_maps' });
    const imp = await s.c.post('/api/leads/import', { csv: GENERIC, mapping: preview.json.mapping, duplicates: 'skip' });
    expect(imp.json).toMatchObject({ created: 2, updated: 0, skipped: 0, consentRecords: 0 });
    const again = await s.c.post('/api/leads/import', { csv: GENERIC, mapping: preview.json.mapping, duplicates: 'skip' });
    expect(again.json).toMatchObject({ created: 0, skipped: 2 });
    const upd = await s.c.post('/api/leads/import', { csv: GENERIC, mapping: preview.json.mapping, duplicates: 'update' });
    expect(upd.json).toMatchObject({ created: 0, updated: 2 });
    const audit = t.app.ctx.db.prepare("SELECT details FROM audit_log WHERE action = 'leads_import'").all();
    expect(audit).toHaveLength(3);
    expect(String(audit[0]?.details)).not.toContain('asha');
  });

  test('a custom column mapping is applied', async () => {
    const s = await signedIn();
    t = s.t;
    const csv = 'Shop,Owner,Mobile\nTest Store,Owner One,+91 00000 00031\n';
    const preview = await s.c.post('/api/leads/import/preview', { csv });
    expect(preview.json.mapping.business_name).toBe('');
    const mapping = { ...preview.json.mapping, business_name: 'Shop', contact_name: 'Owner', phone: 'Mobile' };
    const imp = await s.c.post('/api/leads/import', { csv, mapping, duplicates: 'skip' });
    expect(imp.json.created).toBe(1);
    const leads = (await s.c.get('/api/leads?q=Test%20Store')).json.leads;
    expect(leads[0]).toMatchObject({ business_name: 'Test Store', contact_name: 'Owner One', phone: '+91 00000 00031' });
  });

  test('website (Netlify Forms) export: consent fields stored on the lead + one consent record per purpose', async () => {
    const s = await signedIn();
    t = s.t;
    const preview = await s.c.post('/api/leads/import/preview', { csv: NETLIFY });
    expect(preview.json.format).toBe('netlify');
    expect(preview.json.mapping).toMatchObject({ contact_name: 'name', business_name: 'business', notes: 'message', consent_service: 'consent_service' });
    const imp = await s.c.post('/api/leads/import', { csv: NETLIFY, mapping: preview.json.mapping, duplicates: 'skip' });
    expect(imp.json).toMatchObject({ format: 'netlify', created: 2, consentRecords: 3 });
    const leads = (await s.c.get('/api/leads')).json.leads as any[];
    const ravi = leads.find((l) => l.business_name === 'Ravi Sweets');
    expect(ravi).toMatchObject({ source: 'website_form', consent_service: 1, consent_marketing: 0, notice_version: '2026-12-04.v1', form_name: 'audit-request', website: '', instagram: 'https://www.instagram.com/ravisweets.example' });
    const records = t.app.ctx.db.prepare('SELECT * FROM consent_records ORDER BY id').all() as any[];
    expect(records.map((r) => r.purpose)).toEqual(['service_enquiry', 'service_enquiry', 'marketing']);
    expect(records[0]).toMatchObject({ channel: 'website', notice_version: '2026-12-04.v1', given_at: '2026-12-05T10:00:00Z', subject_kind: 'email' });
    expect(records[0].subject_hash).toBe(createHash('sha256').update('ravi@example.com').digest('hex'));
    expect(JSON.stringify(records)).not.toContain('ravi@example.com');
    // Re-import: no duplicate consent records; records are insert-only
    const again = await s.c.post('/api/leads/import', { csv: NETLIFY, mapping: preview.json.mapping, duplicates: 'skip' });
    expect(again.json).toMatchObject({ created: 0, skipped: 2, consentRecords: 0 });
    expect(() => t!.app.ctx.db.prepare("UPDATE consent_records SET purpose = 'marketing'").run()).toThrow(/insert-only/);
    // The lead page shows them
    const detail = (await s.c.get(`/api/leads/${ravi.id}`)).json;
    expect(detail.consents).toHaveLength(1);
  });

  test('export: formulas neutralised, contact fields only on request, export is logged', async () => {
    const s = await signedIn();
    t = s.t;
    await s.c.post('/api/leads', { business_name: '=cmd|"/c calc"!A1', contact_name: '@risky', phone: '+91 00000 00041', email: 'x@example.com', notes: '-2+3' });
    const csvRes = await s.c.post('/api/leads/export', {});
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.headers['content-disposition']).toMatch(/attachment; filename="leads-/);
    const rows = parseCsv(csvRes.text);
    expect(rows[0]?.slice(0, 12)).toEqual(['business_name', 'contact_name', 'phone', 'email', 'city', 'industry', 'source', 'status', 'notes', 'website', 'instagram', 'follow_up_date']);
    expect(rows[0]?.slice(12)).toEqual(['priority', 'tags', 'source_ref', 'website_score', 'whatsapp_opt_in_at', 'do_not_contact', 'lost_reason', 'last_contacted_at', 'contact_count', 'created_at']);
    expect(rows[1]?.[0]).toBe(`'=cmd|"/c calc"!A1`);
    expect(rows[1]?.[1]).toBe("'@risky");
    expect(rows[1]?.[2]).toBe('');
    expect(rows[1]?.[8]).toBe("'-2+3");
    const exported = (await s.c.post('/api/leads/export', { includeContact: true })).text;
    const withContact = parseCsv(exported);
    expect(withContact[1]?.[2]).toBe("'+91 00000 00041"); // a leading + is a formula to a spreadsheet
    // Our own export re-imports cleanly (the guard apostrophe is removed on import)
    const preview = await s.c.post('/api/leads/import/preview', { csv: exported });
    expect(preview.json.rows[0].lead).toMatchObject({ phone: '+91 00000 00041', business_name: '=cmd|"/c calc"!A1' });
    expect(preview.json.rows[0].duplicateOf.id).toBeGreaterThan(0);
    const n = t.app.ctx.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'leads_export'").get() as { n: number };
    expect(n.n).toBe(2);
  });

  test('convert to client links the lead, logs it and copies the details', async () => {
    const s = await signedIn();
    t = s.t;
    const lead = (await s.c.post('/api/leads', { business_name: 'Convert Me', contact_name: 'Owner', phone: '+91 00000 00051', status: 'audit_sent', industry: 'shops' })).json.lead;
    const conv = await s.c.post(`/api/leads/${lead.id}/convert`);
    expect(conv.status).toBe(200);
    const client = (await s.c.get(`/api/clients/${conv.json.clientId}`)).json;
    expect(client.client).toMatchObject({ business_name: 'Convert Me', stage: 'audit_sent', industry: 'shops' });
    expect(client.leads[0].id).toBe(lead.id);
    const after = (await s.c.get(`/api/leads/${lead.id}`)).json;
    expect(after.lead).toMatchObject({ status: 'won', client_id: conv.json.clientId });
    expect((await s.c.post(`/api/leads/${lead.id}/convert`)).status).toBe(409);
    expect((await s.c.del(`/api/leads/${lead.id}`)).status).toBe(200);
    const actions = t.app.ctx.db.prepare('SELECT action FROM audit_log').all().map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['lead_convert', 'lead_delete']));
  });
});
