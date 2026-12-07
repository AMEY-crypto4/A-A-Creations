// Outreach: follow-up cadence, vCard parsing, ICS output, log contact, Today list, calendar export, playbook
// CSV and vCard imports, and history kept when a lead becomes a client.
import { afterEach, describe, expect, test } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { suggestNext, addDaysIso } from '../shared/cadence.ts';
import { parseVCards, vcardRows } from '../server/vcard.ts';
import { buildFollowUpsIcs, icsEscape, icsFold } from '../server/ics.ts';
import { notesTags, normTags } from '../server/routes/leads.ts';
import { REPO_ROOT } from '../server/config.ts';
import { makeClient, signedIn } from './helpers.ts';
import type { Client, TestServer } from './helpers.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

describe('follow-up cadence (Day 0, 2, 5, 10, 30)', () => {
  const d0 = '2026-12-01';
  test('walks the cadence from the first contact', () => {
    const first = suggestNext({ firstContactOn: null, contactOn: d0, outcome: 'no_reply', status: 'new' });
    expect(first).toMatchObject({ day: 0, nextDay: 2, followUpDate: '2026-12-03', status: 'follow_up' });
    expect(suggestNext({ firstContactOn: d0, contactOn: '2026-12-03', outcome: 'no_reply', status: 'follow_up' })).toMatchObject({ day: 2, nextDay: 5, followUpDate: '2026-12-06', status: null });
    expect(suggestNext({ firstContactOn: d0, contactOn: '2026-12-06', outcome: 'no_reply', status: 'follow_up' })).toMatchObject({ nextDay: 10, followUpDate: '2026-12-11' });
    expect(suggestNext({ firstContactOn: d0, contactOn: '2026-12-11', outcome: 'no_reply', status: 'follow_up' })).toMatchObject({ nextDay: 30, followUpDate: '2026-12-31' });
  });

  test('a late touch lands on the next cadence day, not a fixed gap', () => {
    expect(suggestNext({ firstContactOn: d0, contactOn: '2026-12-08', outcome: 'no_reply', status: 'follow_up' })).toMatchObject({ day: 7, nextDay: 10, followUpDate: '2026-12-11' });
  });

  test('after Day 30 with no reply it suggests Lost (no response)', () => {
    const s = suggestNext({ firstContactOn: d0, contactOn: addDaysIso(d0, 30), outcome: 'no_reply', status: 'follow_up' });
    expect(s).toMatchObject({ day: 30, followUpDate: null, status: 'lost', lostReason: 'no response', doNotContact: false });
    expect(suggestNext({ firstContactOn: d0, contactOn: addDaysIso(d0, 45), outcome: 'no_reply', status: 'follow_up' }).status).toBe('lost');
  });

  test('replies keep the cadence going and move new leads to contacted', () => {
    expect(suggestNext({ firstContactOn: null, contactOn: d0, outcome: 'interested', status: 'new' })).toMatchObject({ status: 'contacted', followUpDate: '2026-12-03' });
    expect(suggestNext({ firstContactOn: d0, contactOn: addDaysIso(d0, 31), outcome: 'replied', status: 'follow_up' })).toMatchObject({ status: null, followUpDate: addDaysIso(d0, 38) });
  });

  test('stop, not interested, wrong number and closed leads', () => {
    expect(suggestNext({ firstContactOn: d0, contactOn: d0, outcome: 'opted_out', status: 'contacted' })).toMatchObject({ status: 'lost', lostReason: 'opted out', doNotContact: true, followUpDate: null });
    expect(suggestNext({ firstContactOn: d0, contactOn: d0, outcome: 'not_interested', status: 'contacted' })).toMatchObject({ status: 'lost', lostReason: 'not interested' });
    expect(suggestNext({ firstContactOn: d0, contactOn: d0, outcome: 'wrong_number', status: 'new' })).toMatchObject({ status: null, followUpDate: null });
    expect(suggestNext({ firstContactOn: d0, contactOn: d0, outcome: 'replied', status: 'won' })).toMatchObject({ status: null, followUpDate: null });
  });

  test('clients get follow-up dates but never a lead status', () => {
    const s = suggestNext({ firstContactOn: null, contactOn: d0, outcome: 'no_reply', status: null });
    expect(s).toMatchObject({ status: null, followUpDate: '2026-12-03' });
    expect(suggestNext({ firstContactOn: d0, contactOn: addDaysIso(d0, 30), outcome: 'no_reply', status: null }).status).toBeNull();
  });
});

describe('vCard parsing', () => {
  test('vCard 3.0: several cards, folded lines, escapes, groups, preferred mobile', () => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Asha Kapoor',
      'N:Kapoor;Asha;;;',
      'ORG:Sample Jewellers\\, Zaveri Bazaar;Sales',
      'TEL;TYPE=WORK,VOICE:+91 22 0000 0000',
      'item1.TEL;TYPE=CELL:+91 00000 00071',
      'EMAIL;TYPE=INTERNET:Asha@Example.com',
      'URL:https://sample-jewellers.example',
      'NOTE:Met at the trade fair\\nwants a catalogue; ',
      ' call after Diwali',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:Shah;Ravi;;;',
      'TEL:0000000072',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'END:VCARD'
    ].join('\r\n');
    const cards = parseVCards(`﻿${vcf}`);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toEqual({
      name: 'Asha Kapoor',
      org: 'Sample Jewellers, Zaveri Bazaar',
      phone: '+91 00000 00071',
      email: 'asha@example.com',
      url: 'https://sample-jewellers.example',
      note: 'Met at the trade fair\nwants a catalogue; call after Diwali'
    });
    expect(cards[1]).toMatchObject({ name: 'Ravi Shah', org: '', phone: '0000000072' });
  });

  test('vCard 4.0 tel: URIs and PREF; vCard 2.1 quoted-printable', () => {
    const v4 = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:Meena P', 'TEL;VALUE=uri;TYPE=home:tel:+91-00000-00073', 'TEL;VALUE=uri;PREF=1;TYPE=cell:tel:+91-00000-00074', 'EMAIL;PREF=1:meena@example.com', 'END:VCARD'].join('\n');
    expect(parseVCards(v4)[0]).toMatchObject({ name: 'Meena P', phone: '+91-00000-00074', email: 'meena@example.com' });
    const v21 = ['BEGIN:VCARD', 'VERSION:2.1', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Caf=C3=A9 Owner', 'ORG;ENCODING=QUOTED-PRINTABLE:Caf=C3=A9 =', 'Mumbai', 'TEL;CELL;PREF:+910000000075', 'END:VCARD'].join('\r\n');
    expect(parseVCards(v21)[0]).toMatchObject({ name: 'Café Owner', org: 'Café Mumbai', phone: '+910000000075' });
  });

  test('rows for the import pipeline', () => {
    const rows = vcardRows('BEGIN:VCARD\nVERSION:3.0\nFN:A\nORG:B\nTEL:+91 00000 00076\nEND:VCARD\n');
    expect(rows[0]).toEqual(['contact_name', 'business_name', 'phone', 'email', 'website', 'notes', 'source', 'tags']);
    expect(rows[1]).toEqual(['A', 'B', '+91 00000 00076', '', '', '', 'other', 'phone-contact']);
  });
});

describe('ICS output', () => {
  test('escaping and folding at 75 octets without splitting characters', () => {
    expect(icsEscape('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
    const long = `DESCRIPTION:${'₹'.repeat(40)}`;
    const folded = icsFold(long);
    for (const part of folded.split('\r\n')) expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    expect(folded.split('\r\n').map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(long);
  });

  test('one VEVENT per follow-up with a reminder; only name and phone', () => {
    const ics = buildFollowUpsIcs(
      [
        { uid: 'lead-1', date: '2026-12-05', name: 'Sample Jewellers, Zaveri', phone: '+91 00000 00081' },
        { uid: 'client-2', date: '2026-12-04', originalDate: '2026-12-01', name: 'Demo Clinic', phone: '' }
      ],
      Date.UTC(2026, 11, 4, 6, 30)
    );
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.split('\r\n').every((l) => Buffer.byteLength(l, 'utf8') <= 75)).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics).toContain('UID:lead-1-20261205@studio.aa-creations.local');
    expect(ics).toContain('DTSTART:20261205T100000');
    expect(ics).toContain('DTSTAMP:20261204T063000Z');
    expect(ics).toContain('SUMMARY:Follow up: Sample Jewellers\\, Zaveri');
    expect(ics).toContain('DESCRIPTION:Sample Jewellers\\, Zaveri\\nPhone: +91 00000 00081');
    expect(ics).toContain('Was due 2026-12-01');
    expect(ics).toContain('TRIGGER:-PT15M');
    expect(ics).not.toMatch(/\n(?! )[^\r]*\n/); // every line ends with CRLF
  });
});

describe('playbook notes and tags', () => {
  test('header tags, WA-CONSENT and OPT-OUT', () => {
    const n = notesTags('SEG=wholesale-mfg | SIZE=12 karigars | TOOL=job | WA-CONSENT=2026-12-12 | SRC=walk-in\n2026-12-12 walk-in: met the owner');
    expect(n).toEqual({ tags: ['wholesale-mfg', 'job'], waConsent: '2026-12-12', optOut: false });
    expect(notesTags('OPT-OUT: do not contact 2026-12-20').optOut).toBe(true);
    expect(normTags('Retail, wholesale-mfg;TOOL web,retail')).toBe('retail, wholesale-mfg, tool-web');
  });
});

async function today(c: Client): Promise<string> {
  return (await c.get('/api/today')).json.today as string;
}

describe('log contact, Today and calendar', () => {
  test('logging a contact updates counts, timeline and the suggested follow-up', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    const d = await today(c);
    const lead = (await c.post('/api/leads', { business_name: 'Cadence Jewellers', phone: '+91 00000 00091', priority: 'hot', tags: 'Retail, web' })).json.lead;
    expect(lead).toMatchObject({ priority: 'hot', tags: 'retail, web', contact_count: 0 });

    const r1 = await c.post(`/api/leads/${lead.id}/contacts`, { channel: 'visit', outcome: 'interested', note: 'Met the owner', whatsapp_opt_in: true });
    expect(r1.status).toBe(200);
    expect(r1.json.lead).toMatchObject({ contact_count: 1, first_contacted_on: d, status: 'contacted', whatsapp_opt_in_at: d, follow_up_date: addDaysIso(d, 2) });
    expect(r1.json.lead.last_contacted_at).toBeTruthy();
    expect(r1.json.suggestion).toMatchObject({ nextDay: 2 });

    // Explicit follow-up date wins; null clears it
    const r2 = await c.post(`/api/leads/${lead.id}/contacts`, { channel: 'whatsapp', outcome: 'no_reply', follow_up_date: addDaysIso(d, 4) });
    expect(r2.json.lead).toMatchObject({ contact_count: 2, follow_up_date: addDaysIso(d, 4) });
    const detail = (await c.get(`/api/leads/${lead.id}`)).json;
    const contacts = detail.activities.filter((a: { kind: string }) => a.kind === 'contact');
    expect(contacts).toHaveLength(2);
    expect(contacts[0]).toMatchObject({ channel: 'whatsapp', outcome: 'no_reply' });
    expect(contacts[1].summary).toContain('Visit · Interested: Met the owner');
    expect(detail.activities.some((a: { kind: string; summary: string }) => a.kind === 'consent' && a.summary.includes('WhatsApp opt-in'))).toBe(true);

    // Future dates are refused
    expect((await c.post(`/api/leads/${lead.id}/contacts`, { channel: 'call', outcome: 'replied', contacted_on: addDaysIso(d, 1) })).status).toBe(400);
    // The audit log records the contact without the note
    const auditRes = (await c.get('/api/settings/audit?action=contact_log')).json;
    expect(auditRes.entries[0].details).not.toContain('Met the owner');
  });

  test('Day 30 with no reply: Lost (no response); opt-out blocks follow-ups for good', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    const d = await today(c);
    const lead = (await c.post('/api/leads', { business_name: 'Silent Shop' })).json.lead;
    await c.post(`/api/leads/${lead.id}/contacts`, { channel: 'visit', outcome: 'replied', contacted_on: addDaysIso(d, -30) });
    const r = await c.post(`/api/leads/${lead.id}/contacts`, { channel: 'whatsapp', outcome: 'no_reply', status: 'lost' });
    expect(r.json.suggestion).toMatchObject({ status: 'lost', lostReason: 'no response', day: 30 });
    expect(r.json.lead).toMatchObject({ status: 'lost', lost_reason: 'no response', follow_up_date: null, first_contacted_on: addDaysIso(d, -30) });

    const other = (await c.post('/api/leads', { business_name: 'Stop Please', phone: '+91 00000 00092', follow_up_date: addDaysIso(d, 1) })).json.lead;
    const stop = await c.post(`/api/leads/${other.id}/contacts`, { channel: 'whatsapp', outcome: 'opted_out', follow_up_date: addDaysIso(d, 3) });
    expect(stop.json.lead).toMatchObject({ do_not_contact: 1, follow_up_date: null });
    // Editing the lead cannot set a follow-up while do-not-contact is on
    const edit = await c.put(`/api/leads/${other.id}`, { ...stop.json.lead, follow_up_date: addDaysIso(d, 2), website_score: 55 });
    expect(edit.json.lead).toMatchObject({ follow_up_date: null, website_score: 55 });
    expect((await c.put(`/api/leads/${other.id}`, { ...stop.json.lead, website_score: 101 })).json.error.fields.website_score).toBeTruthy();
  });

  test('Today lists due follow-ups and leads not contacted yet; calendar export', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    const d = await today(c);
    const due = (await c.post('/api/leads', { business_name: 'Due Today', phone: '+91 00000 00093', email: 'due@example.com', notes: 'secret note', follow_up_date: d, status: 'contacted' })).json.lead;
    await c.post('/api/leads', { business_name: 'Late One', phone: '+91 00000 00094', follow_up_date: addDaysIso(d, -3), status: 'follow_up', priority: 'hot' });
    await c.post('/api/leads', { business_name: 'Fresh Lead', priority: 'hot' });
    await c.post('/api/leads', { business_name: 'Next Week', follow_up_date: addDaysIso(d, 5), status: 'contacted' });
    await c.post('/api/leads', { business_name: 'Blocked', follow_up_date: d, do_not_contact: true });
    const clientId = await makeClient(c, { business_name: 'Client Due', follow_up_date: d });

    const res = (await c.get('/api/today')).json;
    expect(res.due.map((x: { business_name: string }) => x.business_name)).toEqual(['Late One', 'Due Today', 'Client Due']); // oldest first, then priority
    expect(res.due.find((x: { type: string }) => x.type === 'client').id).toBe(clientId);
    expect(res.notContacted.map((x: { business_name: string }) => x.business_name)).toEqual(['Fresh Lead']);
    expect(res.upcoming).toBe(1);

    const cal = await c.post('/api/followups/calendar', {});
    expect(cal.status).toBe(200);
    expect(cal.headers['content-type']).toMatch(/text\/calendar/);
    expect(cal.headers['content-disposition']).toMatch(/follow-ups-.*\.ics/);
    expect(cal.text.match(/BEGIN:VEVENT/g)).toHaveLength(4); // Due Today, Late One (moved to today), Next Week, Client Due
    expect(cal.text).toContain(`UID:lead-${due.id}-${d.replace(/-/g, '')}`);
    expect(cal.text).toContain('Phone: +91 00000 00093');
    expect(cal.text).not.toContain('due@example.com');
    expect(cal.text).not.toContain('secret note');
    expect(cal.text).not.toContain('Blocked');
    const audit = (await c.get('/api/settings/audit?action=followups_export')).json;
    expect(audit.total).toBe(1);
  });

  test('client contact log; converting a lead keeps its history on the client', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    const d = await today(c);
    const lead = (await c.post('/api/leads', { business_name: 'History Jewellers', phone: '+91 00000 00095' })).json.lead;
    await c.post(`/api/leads/${lead.id}/contacts`, { channel: 'visit', outcome: 'interested', note: 'First visit' });
    await c.post(`/api/leads/${lead.id}/notes`, { text: 'Wants a catalogue' });
    const { clientId } = (await c.post(`/api/leads/${lead.id}/convert`)).json;
    const client = (await c.get(`/api/clients/${clientId}`)).json;
    expect(client.client).toMatchObject({ contact_count: 1, first_contacted_on: d });
    const summaries = client.activities.map((a: { summary: string }) => a.summary).join('\n');
    expect(summaries).toContain('First visit');
    expect(summaries).toContain('Wants a catalogue');
    expect(summaries).toContain('Converted to a client');

    const r = await c.post(`/api/clients/${clientId}/contacts`, { channel: 'call', outcome: 'no_reply' });
    expect(r.json.client).toMatchObject({ contact_count: 2 });
    expect(r.json.client.follow_up_date).toBe(addDaysIso(d, 2));
    // Deleting the converted lead keeps the client's timeline
    await c.del(`/api/leads/${lead.id}`);
    const after = (await c.get(`/api/clients/${clientId}`)).json;
    expect(after.activities.map((a: { summary: string }) => a.summary).join('\n')).toContain('First visit');
  });
});

const PLAYBOOK_HEADER = 'business_name,contact_name,phone,email,city,industry,source,status,notes,website,instagram,follow_up_date';

describe('imports: playbook CSV and vCard', () => {
  test('the playbook LEADS-TEMPLATE format imports with tags, WhatsApp consent and status mapping', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    const csv = [
      PLAYBOOK_HEADER,
      'Fixture Jewellers,Fixture Owner (son),0000000000,,Mumbai,jewellers,walk-in,contacted,SEG=wholesale-mfg | TOOL=job | WA-CONSENT=2026-12-12 | 2026-12-12 walk-in: paper job register,,,2026-12-14',
      'Fixture Retail,,+91 00000 00096,shop@example.com,Thane,jewellers,referral,audit sent,SEG=retail | TOOL=web,https://example.com,,2026-12-18',
      'Fixture Exporter,,,,Mumbai,jewellers,other,new,SEG=exporter | OPT-OUT: do not contact,,,2027-01-08'
    ].join('\n');
    const preview = (await c.post('/api/leads/import/preview', { csv })).json;
    expect(preview).toMatchObject({ format: 'generic', total: 3, errors: 0, duplicates: 0 });
    expect(preview.rows[0].warnings).toContain('Phone dropped (placeholder number).');
    expect(preview.rows[0].lead).toMatchObject({ source: 'walk_in', status: 'contacted', industry: 'jewellers', tags: 'wholesale-mfg, job', whatsapp_opt_in_at: '2026-12-12' });
    expect(preview.rows[1].lead).toMatchObject({ source: 'referral', status: 'audit_sent', tags: 'retail, web' });
    expect(preview.rows[2].lead).toMatchObject({ do_not_contact: true, follow_up_date: null });
    const result = (await c.post('/api/leads/import', { csv, mapping: preview.mapping })).json;
    expect(result).toMatchObject({ created: 3, skipped: 0 });
  });

  test('the real playbook template file, when present, previews cleanly', async () => {
    const file = path.join(REPO_ROOT, 'private', 'playbook', 'LEADS-TEMPLATE.csv');
    if (!existsSync(file)) return; // private/ is not in git
    const s = await signedIn();
    t = s.t;
    const csv = readFileSync(file, 'utf8');
    expect(csv.split(/\r?\n/)[0]?.trim()).toBe(PLAYBOOK_HEADER);
    const preview = (await s.c.post('/api/leads/import/preview', { csv })).json;
    expect(preview.format).toBe('generic');
    expect(preview.errors).toBe(0);
    expect(preview.total).toBeGreaterThan(0);
    for (const f of PLAYBOOK_HEADER.split(',')) expect(preview.mapping[f]).toBe(f);
  });

  test('vCard import: contacts become leads, duplicates detected', async () => {
    const s = await signedIn();
    t = s.t;
    const { c } = s;
    await c.post('/api/leads', { business_name: 'Known Shop', phone: '+91 00000 00097' });
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Card Person',
      'ORG:Card Jewellers',
      'TEL;TYPE=CELL:+91 00000 00098',
      'EMAIL:card@example.com',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:4.0',
      'FN:Known Person',
      'TEL;VALUE=uri:tel:+91-00000-00097',
      'END:VCARD'
    ].join('\r\n');
    const preview = (await c.post('/api/leads/import/preview', { csv: vcf })).json;
    expect(preview).toMatchObject({ format: 'vcard', total: 2, duplicates: 1 });
    expect(preview.rows[0].lead).toMatchObject({ business_name: 'Card Jewellers', contact_name: 'Card Person', phone: '+91 00000 00098', tags: 'phone-contact' });
    const result = (await c.post('/api/leads/import', { csv: vcf, format: 'vcard', duplicates: 'skip' })).json;
    expect(result).toMatchObject({ format: 'vcard', created: 1, skipped: 1 });
    expect((await c.post('/api/leads/import/preview', { csv: 'BEGIN:VCARD\nEND:VCARD\n' })).status).toBe(400);
  });
});
