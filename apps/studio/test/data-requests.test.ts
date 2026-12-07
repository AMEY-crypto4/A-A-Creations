// Website data-request form rows in the Netlify Forms export: logged as data requests (never leads),
// "n/a" consents accepted, withdraw-consent withdraws marketing consent on matching leads and clients.
import { afterEach, describe, expect, test } from 'vitest';
import { isDataRequestForm, matchDsrType } from '../server/dsr.ts';
import { makeClient, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

const HEADER = 'name,phone,email,business,website,message,form,request_type,consent_service,consent_marketing,notice_version,submitted_at,source_page';
const NETLIFY_13 = [
  HEADER,
  'Asha K,+91 00000 00301,asha@example.com,Asha Jewels,,Please audit my site,audit,,true,false,2026-12-04.v1,2026-12-01T09:00:00Z,/free-audit',
  'Ravi S,+91 00000 00302,ravi@example.com,Ravi Sweets,,Need a catalogue,contact,,true,true,2026-12-04.v1,2026-12-01T10:00:00Z,/contact',
  'Meena P,+91 00000 00303,meena@example.com,,,Send me my data,data-request,access,n/a,n/a,2026-12-04.v1,2026-12-02T08:00:00Z,/data-request',
  'Ravi S,,ravi@example.com,,,Stop marketing messages,data-request,withdraw-consent,n/a,n/a,2026-12-04.v1,2026-12-03T11:00:00Z,/data-request',
  'Client Person,+91 00000 00304,,,,No more offers please,data-request,Withdraw consent,n/a,n/a,2026-12-04.v1,2026-12-03T12:00:00Z,/data-request',
  'Odd One,,odd@example.com,,,?,data-request,delete-everything,n/a,n/a,2026-12-04.v1,2026-12-03T13:00:00Z,/data-request'
].join('\n');

describe('data request helpers', () => {
  test('form and type names', () => {
    expect(isDataRequestForm('data-request')).toBe(true);
    expect(isDataRequestForm('Data Request')).toBe(true);
    expect(isDataRequestForm('contact')).toBe(false);
    expect(matchDsrType('withdraw_consent')).toBe('withdraw-consent');
    expect(matchDsrType('Grievance')).toBe('grievance');
    expect(matchDsrType('delete-everything')).toBeNull();
  });
});

describe('Netlify export with data requests', () => {
  test('data-request rows are logged, not imported as leads; withdraw-consent reaches leads and clients', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    const clientId = await makeClient(c, { business_name: 'Existing Client', phone: '+91 00000 00304', email: 'client@example.com' });

    const preview = (await c.post('/api/leads/import/preview', { csv: NETLIFY_13 })).json;
    expect(preview).toMatchObject({ format: 'netlify', total: 6, dataRequests: 3, errors: 1 });
    expect(preview.mapping).toMatchObject({ form_name: 'form', request_type: 'request_type', consent_marketing: 'consent_marketing' });
    expect(preview.fields).toContain('request_type');
    expect(preview.rows[2]).toMatchObject({ lead: null, error: '', dataRequest: { type: 'access', name: 'Meena P' } });
    expect(preview.rows[4].dataRequest).toMatchObject({ type: 'withdraw-consent' });
    expect(preview.rows[5]).toMatchObject({ lead: null, dataRequest: null });
    expect(preview.rows[5].error).toMatch(/Unknown data request type/);
    // "n/a" consents raise no warnings
    expect(preview.rows.flatMap((r: { warnings: string[] }) => r.warnings)).toEqual([]);

    const result = (await c.post('/api/leads/import', { csv: NETLIFY_13, mapping: preview.mapping })).json;
    expect(result).toMatchObject({ format: 'netlify', created: 2, dataRequests: 3, dataRequestsKnown: 0, consentWithdrawn: { leads: 1, clients: 1 } });
    expect(result.errors).toHaveLength(1);

    // Only the audit and contact rows became leads
    const leads = (await c.get('/api/leads?status=')).json.leads as Array<{ id: number; business_name: string; contact_name: string }>;
    expect(leads.map((l) => l.business_name).sort()).toEqual(['Asha Jewels', 'Ravi Sweets']);
    expect(leads.some((l) => l.contact_name === 'Meena P' || l.contact_name === 'Odd One')).toBe(false);

    // Ravi gave marketing consent on 1 Dec and withdrew it on 3 Dec
    const ravi = leads.find((l) => l.business_name === 'Ravi Sweets')!;
    const rd = (await c.get(`/api/leads/${ravi.id}`)).json;
    expect(rd.lead).toMatchObject({ consent_service: 1, consent_marketing: 0, marketing_withdrawn_at: '2026-12-03T11:00:00Z' });
    expect(rd.consents.map((x: { purpose: string }) => x.purpose).sort()).toEqual(['marketing', 'service_enquiry']); // evidence kept
    expect(rd.activities.some((a: { summary: string }) => a.summary === 'Marketing consent withdrawn (website data request, 2026-12-03)')).toBe(true);

    const client = (await c.get(`/api/clients/${clientId}`)).json;
    expect(client.client).toMatchObject({ consent_marketing: 0, marketing_withdrawn_at: '2026-12-03T12:00:00Z' });
    expect(client.activities.some((a: { summary: string }) => a.summary.startsWith('Marketing consent withdrawn'))).toBe(true);

    // The staging list for the compliance centre
    const list = (await c.get('/api/data-requests')).json;
    expect(list.open).toBe(3);
    expect(list.requests.map((x: { request_type: string }) => x.request_type).sort()).toEqual(['access', 'withdraw-consent', 'withdraw-consent']);
    expect(list.requests.find((x: { request_type: string }) => x.request_type === 'access')).toMatchObject({ name: 'Meena P', email: 'meena@example.com', status: 'open', label: 'Access to data' });

    // The audit log counts requests without personal data
    const audit = (await c.get('/api/settings/audit?action=data_requests_import')).json;
    expect(audit.total).toBe(1);
    expect(audit.entries[0].details).not.toContain('example.com');

    // Re-importing (even with "update") neither duplicates requests nor re-grants the withdrawn consent
    const again = (await c.post('/api/leads/import', { csv: NETLIFY_13, mapping: preview.mapping, duplicates: 'update' })).json;
    expect(again).toMatchObject({ created: 0, updated: 2, dataRequests: 0, dataRequestsKnown: 3, consentWithdrawn: { leads: 0, clients: 0 } });
    expect((await c.get(`/api/leads/${ravi.id}`)).json.lead.consent_marketing).toBe(0);
    expect((await c.get('/api/data-requests')).json.requests).toHaveLength(3);
  });

  test('a withdrawal already logged keeps an older submission from re-granting marketing consent', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    const withdrawal = [HEADER, 'Ravi S,,ravi@example.com,,,Stop,data-request,withdraw-consent,n/a,n/a,v1,2026-12-03T11:00:00Z,/data-request'].join('\n');
    expect((await c.post('/api/leads/import', { csv: withdrawal })).json).toMatchObject({ created: 0, dataRequests: 1, consentWithdrawn: { leads: 0, clients: 0 } });
    const older = [HEADER, 'Ravi S,+91 00000 00302,ravi@example.com,Ravi Sweets,,Hi,contact,,true,true,v1,2026-12-01T10:00:00Z,/contact'].join('\n');
    expect((await c.post('/api/leads/import', { csv: older })).json).toMatchObject({ created: 1 });
    const lead = (await c.get('/api/leads?q=Ravi')).json.leads[0];
    expect(lead).toMatchObject({ consent_marketing: 0, marketing_withdrawn_at: '2026-12-03T11:00:00Z' });
  });

  test('converting a lead carries its marketing withdrawal to the client', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    await c.post('/api/leads/import', { csv: NETLIFY_13 });
    const ravi = (await c.get('/api/leads?q=Ravi')).json.leads[0];
    const { clientId } = (await c.post(`/api/leads/${ravi.id}/convert`)).json;
    expect((await c.get(`/api/clients/${clientId}`)).json.client).toMatchObject({ consent_marketing: 0, marketing_withdrawn_at: '2026-12-03T11:00:00Z' });
  });
});
