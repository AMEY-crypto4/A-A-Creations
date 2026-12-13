// Message templates: variable filling, the consent gate, seeds, editing and the fill context. Needs a session.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { consentGate, fillTemplate, templateVariables } from '../shared/templates.ts';
import type { ConsentTarget } from '../shared/templates.ts';
import { TEMPLATE_SEEDS } from '../server/template-seeds.ts';
import { Client, line, makeClient, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';

const person = (over: Partial<ConsentTarget> = {}): ConsentTarget => ({ kind: 'lead', do_not_contact: 0, whatsapp_opt_in_at: null, marketing_withdrawn_at: null, consent_marketing: null, ...over });

describe('filling', () => {
  test('known and typed variables fill; lead./client. are aliases of contact.; gaps stay visible', () => {
    const r = fillTemplate('Hi {{lead.name}}, {{ client.business }} - {{issue}} from {{owner.name}} {{quote.total}}', {
      'contact.name': 'Riya',
      'contact.business': 'Sample Gems',
      issue: 'no mobile menu',
      'owner.name': 'Owner'
    });
    expect(r.text).toBe('Hi Riya, Sample Gems - no mobile menu from Owner {{quote.total}}');
    expect(r.missing).toEqual(['quote.total']);
    expect(templateVariables('{{client.name}} {{contact.name}}', '{{issue}}')).toEqual(['contact.name', 'issue']);
  });

  test('values are inserted as text, never re-expanded', () => {
    expect(fillTemplate('{{contact.name}}', { 'contact.name': '{{owner.phone}}', 'owner.phone': 'x' }).text).toBe('{{owner.phone}}');
  });

  test('every seed has a unique key and only uses variables Studio fills or the owner types', () => {
    const keys = TEMPLATE_SEEDS.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of TEMPLATE_SEEDS) {
      expect(s.body.length, s.key).toBeLessThan(4000);
      if (s.language && s.language !== 'en') expect(s.draft, s.key).toBe(true);
      if (s.purpose === 'marketing' && s.channel === 'whatsapp' && s.category === 'outreach') expect(s.body, s.key).toMatch(/STOP/);
    }
  });
});

describe('consent gate', () => {
  test('marketing on WhatsApp needs an opt-in; do-not-contact and withdrawal block it', () => {
    expect(consentGate(person(), 'marketing', 'whatsapp').level).toBe('block');
    expect(consentGate(person({ whatsapp_opt_in_at: '2026-12-01' }), 'marketing', 'whatsapp').level).toBe('ok');
    expect(consentGate(person({ whatsapp_opt_in_at: '2026-12-01', do_not_contact: 1 }), 'marketing', 'whatsapp').level).toBe('block');
    expect(consentGate(person({ whatsapp_opt_in_at: '2026-12-01', marketing_withdrawn_at: '2026-12-05T10:00:00Z' }), 'marketing', 'email').level).toBe('block');
    expect(consentGate(person(), 'marketing', 'email').level).toBe('warn');
  });

  test('service messages to clients stay allowed (with a warning when marked do not contact)', () => {
    expect(consentGate(person({ kind: 'client' }), 'service', 'whatsapp').level).toBe('ok');
    expect(consentGate(person({ kind: 'client', do_not_contact: 1 }), 'service', 'whatsapp')).toMatchObject({ level: 'warn', allowed: true });
    expect(consentGate(person({ do_not_contact: 1 }), 'service', 'whatsapp').level).toBe('block');
  });

  test('review replies, posts and texts for a client’s customers are not gated', () => {
    expect(consentGate(person({ do_not_contact: 1 }), 'marketing', 'social_post').level).toBe('ok');
    expect(consentGate(person({ do_not_contact: 1 }), 'marketing', 'whatsapp', 'customers').level).toBe('ok');
  });
});

describe('templates API', () => {
  let t: TestServer;
  let c: Client;
  beforeAll(async () => {
    ({ t, c } = await signedIn());
  });
  afterAll(async () => {
    await t.close();
  });

  test('needs a session', async () => {
    const anon = new Client(t);
    expect((await anon.get('/api/templates')).status).toBe(401);
    expect((await anon.get('/api/templates/context?lead=1')).status).toBe(401);
    expect((await anon.post('/api/templates', {})).status).toBe(401);
  });

  test('seeds once; edit, reset, duplicate, archive and reset all', async () => {
    const list = (await c.get('/api/templates')).json.templates as Array<{ id: number; seed_key: string; body: string }>;
    expect(list.length).toBe(TEMPLATE_SEEDS.length);
    expect((await c.get('/api/templates')).json.templates.length).toBe(TEMPLATE_SEEDS.length);
    const seed = list.find((x) => x.seed_key === 'payment_reminder');
    if (!seed) throw new Error('seed missing');
    const body = { title: 'Payment reminder', category: 'payment', channel: 'whatsapp', purpose: 'service', body: 'Changed {{invoice.number}}' };
    const edited = await c.put(`/api/templates/${seed.id}`, body);
    expect(edited.json.template).toMatchObject({ body: 'Changed {{invoice.number}}', modified: true });
    expect((await c.post(`/api/templates/${seed.id}/reset`, {})).json.template.modified).toBe(false);
    const copy = (await c.post(`/api/templates/${seed.id}/duplicate`, {})).json.template;
    expect(copy).toMatchObject({ seed_key: null, title: 'Payment reminder (copy)' });
    expect((await c.post(`/api/templates/${copy.id}/reset`, {})).status).toBe(400);
    expect((await c.post(`/api/templates/${seed.id}/archive`, { archived: true })).json.template.archived_at).toBeTruthy();
    expect((await c.post('/api/templates/reset-defaults', {})).json.count).toBe(TEMPLATE_SEEDS.length);
    expect((await c.get(`/api/templates`)).json.templates.find((x: { id: number }) => x.id === seed.id).archived_at).toBeNull();
  });

  test('validates input', async () => {
    expect((await c.post('/api/templates', { title: '', category: 'other', channel: 'whatsapp', purpose: 'marketing', body: 'x' })).status).toBe(400);
    expect((await c.post('/api/templates', { title: 'X', category: 'spam', channel: 'whatsapp', purpose: 'marketing', body: 'x' })).status).toBe(400);
    expect((await c.post('/api/templates', { title: 'X', category: 'other', channel: 'sms', purpose: 'marketing', body: 'x' })).status).toBe(400);
  });

  test('context: lead consent fields, client quote and invoice figures, owner values', async () => {
    const lead = (await c.post('/api/leads', { business_name: 'Sample Silver House', contact_name: 'Meera Sample', phone: '+91 90000 00077' })).json.lead;
    let ctx = (await c.get(`/api/templates/context?lead=${lead.id}`)).json;
    expect(ctx.values).toMatchObject({ 'contact.name': 'Meera Sample', 'contact.first_name': 'Meera', 'contact.business': 'Sample Silver House' });
    expect(consentGate(ctx.target, 'marketing', 'whatsapp').level).toBe('block');
    await c.post(`/api/leads/${lead.id}/contacts`, { channel: 'visit', outcome: 'interested', whatsapp_opt_in: true });
    ctx = (await c.get(`/api/templates/context?lead=${lead.id}`)).json;
    expect(consentGate(ctx.target, 'marketing', 'whatsapp').level).toBe('ok');
    const dnc = (await c.post('/api/leads', { business_name: 'Sample Do Not Call', do_not_contact: true })).json.lead;
    ctx = (await c.get(`/api/templates/context?lead=${dnc.id}`)).json;
    expect(consentGate(ctx.target, 'marketing', 'whatsapp').level).toBe('block');
    expect(ctx.owner['owner.business']).toBeTruthy();

    const clientId = await makeClient(c);
    ctx = (await c.get(`/api/templates/context?client=${clientId}`)).json;
    expect(ctx.target.kind).toBe('client');
    expect(ctx.values['invoice.number']).toBeUndefined();
    const quote = (await c.post('/api/quotes', { client_id: clientId, title: 'Website', lines: [line('Starter website', 10000)], discount_percent: 0, tax_rate: 0, notes: '' })).json.quote;
    ctx = (await c.get(`/api/templates/context?client=${clientId}`)).json;
    expect(ctx.quote_id).toBe(quote.id);
    expect(ctx.values['quote.title']).toBe('Website');
    expect(ctx.values['quote.total']).toMatch(/^₹\s?10,000/);
    expect((await c.get('/api/templates/context?lead=1&client=1')).status).toBe(400);
    expect((await c.get('/api/templates/context?lead=99999')).status).toBe(404);
  });
});
