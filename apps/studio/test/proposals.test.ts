// Proposals & agreements: proposal from a quote (price snapshot, 50% deposit, balance, GST), versions (a sent
// version never changes), status flow, the agreement accepted by typed name + date + "I agree" with an
// immutable snapshot, and the print data with the WhatsApp accept link. Test data only.
import { afterEach, describe, expect, test } from 'vitest';
import { computeTotals, depositPaise } from '@aa/core';
import { all, one, run } from '../server/db.ts';
import { line, makeClient, signedIn } from './helpers.ts';
import type { Client, TestServer } from './helpers.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

async function setup(gst = false) {
  const s = await signedIn(gst ? { editBusiness: (b) => (b.legal.gstRegistered = true) } : {});
  t = s.t;
  return { ...s, db: s.t.app.ctx.db };
}

async function quoteFor(c: Client, clientId: number) {
  const lines = [line('Growth website', 19999, 1, { source_id: 'growth' }), line('Extra page', 1999, 2)];
  return (await c.post('/api/quotes', { client_id: clientId, title: 'Website and pages', lines, discount_percent: 10, tax_rate: 18, notes: '' })).json.quote as { id: number; number: string; total: number; taxable: number };
}

async function proposalFrom(c: Client, clientId: number, quoteId: number | null, extra: Record<string, unknown> = {}) {
  const d = (await c.get(`/api/proposals/defaults?client_id=${clientId}${quoteId ? `&quote_id=${quoteId}` : ''}`)).json;
  const res = await c.post('/api/proposals', { client_id: clientId, quote_id: quoteId, ...d.input, problem: 'Customers cannot find our timings on the phone.', ...extra });
  return { d, res };
}

describe('proposal from a quote', () => {
  test('price snapshot: totals from the quote, 50% deposit rounded to the rupee, balance; no GST when not registered', async () => {
    const { c } = await setup();
    const clientId = await makeClient(c);
    const q = await quoteFor(c, clientId);
    const { d, res } = await proposalFrom(c, clientId, q.id);
    expect(d.input.scope).toEqual(['Growth website', 'Extra page']);
    expect(d.input.delivery).toBe('10–14 days');
    expect(d.input.care_plan_ids).toEqual(['care-plan', 'growth-plan']);
    expect(res.status).toBe(200);
    expect(res.json.proposal).toMatchObject({ number: 'AA-P-0001', status: 'draft', current_version: 1, quote_id: q.id });

    const p = (await c.get(`/api/proposals/${res.json.proposal.id}`)).json;
    const price = p.content.price;
    // 19,999 + 2 × 1,999 = 23,997; less 10% = 21,597.30
    expect(price).toMatchObject({ source: 'quote', quote_number: q.number, subtotal: 2_399_700, discount: 239_970, taxable: 2_159_730, tax: 0, total: 2_159_730, deposit_percent: 50 });
    expect(price.total).toBe(q.total);
    expect(price.deposit_paise).toBe(1_079_900); // 10,798.65 rounded to 10,799
    expect(price.balance_paise).toBe(1_079_830);
    expect(price.deposit_paise + price.balance_paise).toBe(price.total);
    expect(price.amount_in_words).toBe('Rupees Twenty-One Thousand Five Hundred Ninety-Seven and Thirty Paise Only');
    expect(price.lines[1]).toEqual({ description: 'Extra page', qty: 2, unit_paise: 199_900, amount_paise: 399_800 });
    expect(p.content.care_plans.map((x: { price: number }) => x.price)).toEqual([799, 2499]);
    expect(p.content.valid_until > p.content.issue_date).toBe(true);
    expect(p.saveMakesNewVersion).toBe(false);
  });

  test('with GST the deposit carries GST on it, like the deposit invoice', async () => {
    const { c } = await setup(true);
    const clientId = await makeClient(c);
    const q = await quoteFor(c, clientId);
    const { res } = await proposalFrom(c, clientId, q.id);
    const price = (await c.get(`/api/proposals/${res.json.proposal.id}`)).json.content.price;
    const totals = computeTotals({ lines: [{ description: 'x', qty: 1, unitPaise: 1_999_900 }, { description: 'y', qty: 2, unitPaise: 199_900 }], discountPercent: 10, taxMode: 'cgst_sgst', taxRatePercent: 18 });
    expect(price).toMatchObject({ tax_mode: 'cgst_sgst', total: totals.total, cgst: totals.cgst, sgst: totals.sgst });
    const dep = depositPaise(totals.taxable, 50);
    const depTotal = computeTotals({ lines: [{ description: 'd', qty: 1, unitPaise: dep }], taxMode: 'cgst_sgst', taxRatePercent: 18 }).total;
    expect(price.deposit_paise).toBe(depTotal);
    expect(price.balance_paise).toBe(totals.total - depTotal);
  });

  test('without a quote the fee is required; a quote of another client is refused', async () => {
    const { c } = await setup();
    const a = await makeClient(c);
    const b = await makeClient(c, { business_name: 'Other Bakers', phone: '+91 00000 00502', email: 'other@example.com' });
    const qa = await quoteFor(c, a);
    expect((await proposalFrom(c, a, null)).res.status).toBe(400);
    const manual = await proposalFrom(c, a, null, { manual_fee_paise: 1_500_000 });
    expect(manual.res.status).toBe(200);
    const price = (await c.get(`/api/proposals/${manual.res.json.proposal.id}`)).json.content.price;
    expect(price).toMatchObject({ source: 'manual', total: 1_500_000, deposit_paise: 750_000, balance_paise: 750_000 });
    expect((await c.post('/api/proposals', { client_id: b, quote_id: qa.id, title: 'x', problem: '', scope: [], timeline: [], delivery: '', not_included: [], care_plan_ids: [], why: [], next_steps: [] })).status).toBe(400);
    expect((await c.get(`/api/proposals/defaults?client_id=${b}&quote_id=${qa.id}`)).status).toBe(400);
  });
});

describe('versions and status', () => {
  test('editing a draft keeps version 1; once sent, saving makes version 2 and version 1 never changes', async () => {
    const { c, db } = await setup();
    const clientId = await makeClient(c);
    const q = await quoteFor(c, clientId);
    const { res } = await proposalFrom(c, clientId, q.id);
    const id = res.json.proposal.id as number;
    const v1 = (await c.get(`/api/proposals/${id}`)).json;

    expect((await c.put(`/api/proposals/${id}`, { ...v1.input, title: 'Draft edit' })).json.version).toBe(1);
    expect((await c.post(`/api/proposals/${id}/status`, { status: 'sent' })).json.proposal.status).toBe('sent');
    const sent = (await c.get(`/api/proposals/${id}`)).json;
    expect(sent.version.sent_at).toBeTruthy();
    expect(sent.saveMakesNewVersion).toBe(true);

    // The quote changes after sending: the sent version keeps its price until a new version is saved
    await c.put(`/api/quotes/${q.id}`, { title: 'Website and pages', lines: [line('Growth website', 19999)], discount_percent: 0, tax_rate: 18, notes: '' });
    const flagged = (await c.get(`/api/proposals/${id}`)).json;
    expect(flagged.content.price.total).toBe(2_159_730);
    expect(flagged.quote.changed).toBe(true);

    const saved = await c.put(`/api/proposals/${id}`, { ...sent.input, title: 'Version two' });
    expect(saved.json.version).toBe(2);
    expect(saved.json.proposal).toMatchObject({ status: 'draft', current_version: 2 });
    const now = (await c.get(`/api/proposals/${id}`)).json;
    expect(now.content).toMatchObject({ title: 'Version two', price: { total: 1_999_900 } });
    expect(now.versions.map((x: { version: number; total: number }) => [x.version, x.total])).toEqual([[1, 2_159_730], [2, 1_999_900]]);
    const old = (await c.get(`/api/proposals/${id}?version=1`)).json;
    expect(old.content).toMatchObject({ title: 'Draft edit', price: { total: 2_159_730 } });
    expect(() => run(db, "UPDATE proposal_versions SET content = '{}' WHERE proposal_id = ? AND version = 1", id)).toThrow(/cannot be changed/);

    // Status flow and the date accepted
    expect((await c.post(`/api/proposals/${id}/status`, { status: 'accepted', accepted_on: '2099-01-01' })).status).toBe(400);
    const acc = (await c.post(`/api/proposals/${id}/status`, { status: 'accepted', accepted_on: now.content.issue_date })).json.proposal;
    expect(acc).toMatchObject({ status: 'accepted', accepted_on: now.content.issue_date, accepted_version: 2 });
    expect((await c.put(`/api/proposals/${id}`, now.input)).status).toBe(409);
    expect((await c.post(`/api/proposals/${id}/status`, { status: 'declined' })).status).toBe(409);
    expect((await c.post(`/api/proposals/${id}`, {})).status).toBe(405);
    expect((await c.del(`/api/proposals/${id}`)).status).toBe(409);
    const list = (await c.get(`/api/proposals?client_id=${clientId}`)).json.proposals;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ number: 'AA-P-0001', title: 'Version two', total: 1_999_900, status: 'accepted' });

    // A draft that was never sent can be deleted; the number is not reused
    const second = await proposalFrom(c, clientId, q.id);
    expect(second.res.json.proposal.number).toBe('AA-P-0002');
    expect((await c.del(`/api/proposals/${second.res.json.proposal.id}`)).status).toBe(200);
    expect((await proposalFrom(c, clientId, q.id)).res.json.proposal.number).toBe('AA-P-0003');
  });

  test('print data has the WhatsApp accept link and its QR', async () => {
    const { c } = await setup();
    const clientId = await makeClient(c);
    const q = await quoteFor(c, clientId);
    const { res } = await proposalFrom(c, clientId, q.id);
    const print = (await c.get(`/api/proposals/${res.json.proposal.id}/print`)).json;
    expect(print.acceptLink.url).toMatch(/^https:\/\/wa\.me\/\d{10,15}\?text=I%20accept%20proposal%20AA-P-0001%20\(version%201\)/);
    expect(print.acceptQr).toMatch(/^data:image\/png;base64,/);
    expect(print.client.business_name).toBe('Test Jewellers');
    expect(print.content.problem).toBe('Customers cannot find our timings on the phone.');
  });
});

describe('agreement', () => {
  test('clauses adapted to India; accepted by typed name + date + "I agree"; the snapshot never changes', async () => {
    const { c, db } = await setup();
    const clientId = await makeClient(c);
    const q = await quoteFor(c, clientId);
    const { res } = await proposalFrom(c, clientId, q.id);
    const pid = res.json.proposal.id as number;
    const created = (await c.post(`/api/proposals/${pid}/agreement`)).json;
    expect(created.agreement).toMatchObject({ number: 'AA-SA-0001', status: 'draft' });
    expect((await c.post(`/api/proposals/${pid}/agreement`)).json.agreement.id).toBe(created.agreement.id); // one per proposal
    const doc = created.doc;
    expect(doc.clauses.length).toBeGreaterThanOrEqual(13);
    const text = JSON.stringify(doc);
    expect(text).toContain('courts at Mumbai');
    expect(text).toContain('section 10A of the Information Technology Act, 2000');
    expect(text).toContain('Aadhaar-based e-sign is not needed');
    expect(text).toContain('limited to the fees the client has paid');
    expect(text).toContain('Data Processing Agreement');
    expect(text).toContain('30 days after launch');
    expect(text).toContain('₹10,799.00'); // the deposit
    expect(text).toContain('3 rounds of revisions'); // from the Growth package
    expect(doc.notice).toBe('Template, not legal advice; have a lawyer review before relying on it.');
    expect(text).not.toMatch(/certified|compliant/i);

    const id = created.agreement.id as number;
    const terms = { ...created.terms, late_fee_percent: 1.5, warranty_days: 45 };
    const upd = (await c.put(`/api/agreements/${id}`, terms)).json;
    expect(JSON.stringify(upd.doc)).toContain('late fee of 1.5% per month');
    expect(JSON.stringify(upd.doc)).toContain('45 days after launch');
    expect((await c.put(`/api/agreements/${id}`, { ...terms, late_fee_percent: 9 })).status).toBe(400);

    const today = (await c.get(`/api/proposals/${pid}`)).json.content.issue_date as string;
    expect((await c.post(`/api/agreements/${id}/accept`, { accepted_name: 'Test Owner', accepted_on: today, agree: false, method: 'in_person' })).status).toBe(400);
    expect((await c.post(`/api/agreements/${id}/accept`, { accepted_name: 'Test Owner', accepted_on: '2099-01-01', agree: true, method: 'in_person' })).status).toBe(400);
    const accepted = await c.post(`/api/agreements/${id}/accept`, { accepted_name: 'Test Owner', accepted_on: today, agree: true, method: 'in_person' });
    expect(accepted.status).toBe(200);
    expect(accepted.json.agreement).toMatchObject({ status: 'accepted', accepted_name: 'Test Owner', accepted_on: today, accepted_method: 'in_person' });
    expect(accepted.json.acceptance).toMatchObject({ name: 'Test Owner', on: today, agreed: true });
    expect(accepted.json.agreement.accepted_at).toBeTruthy();
    expect(accepted.json.agreement.snapshot_sha256).toMatch(/^[0-9a-f]{64}$/);
    // Accepting the agreement accepted the proposal version it refers to
    expect((await c.get(`/api/proposals/${pid}`)).json.proposal).toMatchObject({ status: 'accepted', accepted_version: 1, accepted_on: today });

    // Immutable: API refuses, the database refuses, and later changes do not touch the accepted text
    expect((await c.put(`/api/agreements/${id}`, terms)).status).toBe(409);
    expect((await c.post(`/api/agreements/${id}/accept`, { accepted_name: 'Someone Else', accepted_on: today, agree: true, method: 'email' })).status).toBe(409);
    expect((await c.del(`/api/agreements/${id}`)).status).toBe(409);
    expect((await c.post(`/api/proposals/${pid}/status`, { status: 'draft' })).status).toBe(409);
    expect((await c.get(`/api/proposals/${pid}`)).json.transitions).toEqual([]);
    expect(() => run(db, "UPDATE agreements SET accepted_name = 'x' WHERE id = ?", id)).toThrow(/cannot be changed/);
    expect(() => run(db, 'DELETE FROM agreements WHERE id = ?', id)).toThrow(/cannot be deleted/);
    run(db, "UPDATE clients SET business_name = 'Renamed Later' WHERE id = ?", clientId);
    const later = (await c.get(`/api/agreements/${id}/print`)).json;
    expect(later.doc.client.name).toBe('Test Jewellers');
    expect(later.locked).toBe(true);
    const row = one<{ accepted_snapshot: string; snapshot_sha256: string }>(db, 'SELECT accepted_snapshot, snapshot_sha256 FROM agreements WHERE id = ?', id)!;
    const { createHash } = await import('node:crypto');
    expect(createHash('sha256').update(row.accepted_snapshot).digest('hex')).toBe(row.snapshot_sha256);

    // Audit: numbers and methods, never the typed name
    const audit = all<{ details: string }>(db, "SELECT details FROM audit_log WHERE action LIKE 'agreement_%'");
    expect(audit.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(audit)).not.toContain('Test Owner');
  });
});
