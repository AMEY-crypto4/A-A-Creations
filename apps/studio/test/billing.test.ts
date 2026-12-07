import { afterEach, describe, expect, test } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { computeTotals, depositPaise } from '@aa/core';
import { line, makeClient, signedIn } from './helpers.ts';
import type { Client, TestServer } from './helpers.ts';
import { tx } from '../server/db.ts';
import { nextNumber } from '../server/billing.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

async function issuedInvoice(c: Client, clientId: number, rupees = 10000): Promise<any> {
  const inv = await c.post('/api/invoices', { client_id: clientId, lines: [line('Website build', rupees)], discount_percent: 0, tax_rate: 18, notes: '' });
  expect(inv.status).toBe(200);
  const issued = await c.post(`/api/invoices/${inv.json.invoice.id}/issue`, {});
  expect(issued.status).toBe(200);
  return issued.json.invoice;
}

describe('quote and invoice totals (server computes with computeTotals)', () => {
  test('not GST-registered: tax mode none, discount before tax, paise integers', async () => {
    const s = await signedIn();
    t = s.t;
    const clientId = await makeClient(s.c);
    const lines = [line('Growth website', 19999), line('Extra page', 1999, 2), line('Copywriting', 1499.5, 1.5)];
    const res = await s.c.post('/api/quotes', { client_id: clientId, title: 'Website', lines, discount_percent: 10, tax_rate: 18, notes: '' });
    expect(res.status).toBe(200);
    const q = res.json.quote;
    const expected = computeTotals({ lines: lines.map((l) => ({ description: l.description, qty: l.qty, unitPaise: l.unit_paise })), discountPercent: 10, taxMode: 'none', taxRatePercent: 18 });
    expect(q.tax_mode).toBe('none');
    expect(q).toMatchObject({ subtotal: expected.subtotal, discount: expected.discount, taxable: expected.taxable, tax: 0, total: expected.total });
    expect(q.subtotal).toBe(1999900 + 399800 + Math.round(1.5 * 149950));
    expect(Number.isInteger(q.total)).toBe(true);
    expect(q.number).toBe('AA-Q-0001');
    // Client-sent totals are ignored
    const forged = await s.c.post('/api/quotes', { client_id: clientId, lines, discount_percent: 0, tax_rate: 18, notes: '', total: 1, subtotal: 1 });
    expect(forged.json.quote.total).toBe(expected.subtotal);
  });

  test('GST-registered: CGST+SGST in Maharashtra, IGST elsewhere', async () => {
    const s = await signedIn({
      editBusiness: (b) => {
        b.legal.gstRegistered = true;
        b.legal.gstin = '27ABCDE1234F1Z5';
      }
    });
    t = s.t;
    const mh = await makeClient(s.c, { state: 'Maharashtra' });
    const ka = await makeClient(s.c, { business_name: 'Bengaluru Clinic', state: 'Karnataka' });
    const lines = [line('Starter website', 7999)];
    const q1 = (await s.c.post('/api/quotes', { client_id: mh, lines, discount_percent: 0, tax_rate: 18, notes: '' })).json.quote;
    expect(q1.tax_mode).toBe('cgst_sgst');
    expect(q1.cgst).toBe(71991);
    expect(q1.sgst).toBe(71991);
    expect(q1.total).toBe(799900 + 143982);
    const q2 = (await s.c.post('/api/quotes', { client_id: ka, lines, discount_percent: 0, tax_rate: 18, notes: '' })).json.quote;
    expect(q2.tax_mode).toBe('igst');
    expect(q2.igst).toBe(143982);
    const print = await s.c.get(`/api/quotes/${q1.id}/print`);
    expect(print.json.seller.gstin).toBe('27ABCDE1234F1Z5');
    const inv = await issuedInvoice(s.c, mh, 7999);
    const invPrint = await s.c.get(`/api/invoices/${inv.id}/print`);
    expect(invPrint.json.doc.title).toBe('Tax Invoice');
  });

  test('not registered: the invoice is never titled "Tax Invoice"', async () => {
    const s = await signedIn();
    t = s.t;
    const cid = await makeClient(s.c);
    const inv = await issuedInvoice(s.c, cid, 5000);
    const print = await s.c.get(`/api/invoices/${inv.id}/print`);
    expect(print.json.doc.title).toBe('Invoice');
    expect(print.json.doc.totals.tax).toBe(0);
    expect(print.json.amountInWords).toBe('Rupees Five Thousand Only');
    expect(print.json.terms.join(' ')).toMatch(/once paid in full/);
  });
});

describe('numbering', () => {
  test('quote numbers are atomic and gap-free under rapid concurrent creation', async () => {
    const s = await signedIn();
    t = s.t;
    const cid = await makeClient(s.c);
    const N = 40;
    const results = await Promise.all(
      Array.from({ length: N }, (_, i) => s.c.post('/api/quotes', { client_id: cid, lines: [line(`Item ${i}`, 100 + i)], discount_percent: 0, tax_rate: 18, notes: '' }))
    );
    const numbers = results.map((r) => r.json.quote.number as string).sort();
    expect(new Set(numbers).size).toBe(N);
    expect(numbers).toEqual(Array.from({ length: N }, (_, i) => `AA-Q-${String(i + 1).padStart(4, '0')}`));
  });

  test('invoice numbers are given at issue: consecutive, drafts take none, deleted drafts leave no gap', async () => {
    const s = await signedIn();
    t = s.t;
    const cid = await makeClient(s.c);
    const drafts = await Promise.all(
      Array.from({ length: 12 }, () => s.c.post('/api/invoices', { client_id: cid, lines: [line('Work', 1000)], discount_percent: 0, tax_rate: 18, notes: '' }))
    );
    const ids = drafts.map((d) => d.json.invoice.id as number);
    expect(drafts.every((d) => d.json.invoice.number === null)).toBe(true);
    expect((await s.c.del(`/api/invoices/${ids[0]}`)).status).toBe(200);
    const issued = await Promise.all(ids.slice(1).map((id) => s.c.post(`/api/invoices/${id}/issue`, {})));
    const numbers = issued.map((r) => r.json.invoice.number as string).sort();
    expect(numbers).toEqual(Array.from({ length: 11 }, (_, i) => `AA-INV-${String(i + 1).padStart(4, '0')}`));
  });

  test('two database connections never get the same number (BEGIN IMMEDIATE + UPDATE ... RETURNING)', async () => {
    const s = await signedIn();
    t = s.t;
    const second = new DatabaseSync(t.app.ctx.config.dbPath);
    second.exec('PRAGMA busy_timeout = 5000');
    const appB = { ...t.app.ctx, db: second };
    const got: string[] = [];
    for (let i = 0; i < 20; i++) {
      got.push(tx(t.app.ctx.db, () => nextNumber(t!.app.ctx, 'quote')));
      got.push(tx(second, () => nextNumber(appB, 'quote')));
    }
    second.close();
    expect(new Set(got).size).toBe(40);
    expect(got[39]).toBe('AA-Q-0040');
    expect(() => nextNumber(t!.app.ctx, 'quote')).toThrow(/transaction/);
  });
});

describe('invoice lifecycle', () => {
  test('issued invoices cannot be edited or deleted, only voided with a reason (logged)', async () => {
    const s = await signedIn();
    t = s.t;
    const cid = await makeClient(s.c);
    const inv = await issuedInvoice(s.c, cid);
    expect(inv.status).toBe('issued');
    expect(inv.number).toBe('AA-INV-0001');
    expect(inv.due_date > inv.issue_date).toBe(true);
    const edit = await s.c.put(`/api/invoices/${inv.id}`, { lines: [line('Changed', 1)], discount_percent: 0, tax_rate: 18, notes: '' });
    expect(edit.status).toBe(409);
    expect((await s.c.del(`/api/invoices/${inv.id}`)).status).toBe(409);
    expect((await s.c.post(`/api/invoices/${inv.id}/issue`, {})).status).toBe(409);
    // The database refuses too, even if code had a bug.
    expect(() => t!.app.ctx.db.prepare('DELETE FROM invoices WHERE id = ?').run(inv.id)).toThrow(/cannot be deleted/);
    expect(() => t!.app.ctx.db.prepare('UPDATE invoices SET total = 1 WHERE id = ?').run(inv.id)).toThrow(/locked/);
    expect(() => t!.app.ctx.db.prepare('UPDATE invoice_lines SET unit_paise = 1 WHERE invoice_id = ?').run(inv.id)).toThrow(/locked/);
    expect((await s.c.post(`/api/invoices/${inv.id}/void`, { reason: '' })).status).toBe(400);
    const voided = await s.c.post(`/api/invoices/${inv.id}/void`, { reason: 'Client cancelled' });
    expect(voided.json.invoice.status).toBe('void');
    const logged = t.app.ctx.db.prepare("SELECT action, details FROM audit_log WHERE action IN ('invoice_issue', 'invoice_void')").all();
    expect(logged.map((l) => l.action)).toEqual(['invoice_issue', 'invoice_void']);
    expect(String(logged[1]?.details)).not.toContain('Client cancelled');
  });

  test('payments update the status automatically; overpayment is refused', async () => {
    const s = await signedIn();
    t = s.t;
    const cid = await makeClient(s.c);
    const inv = await issuedInvoice(s.c, cid, 10000);
    const day = inv.issue_date;
    const over = await s.c.post(`/api/invoices/${inv.id}/payments`, { paid_on: day, amount_paise: 1000001, method: 'upi', reference: '1234' });
    expect(over.status).toBe(400);
    expect(over.json.error.message).toMatch(/Overpayment refused/);
    const p1 = await s.c.post(`/api/invoices/${inv.id}/payments`, { paid_on: day, amount_paise: 400000, method: 'upi', reference: '1234' });
    expect(p1.json.invoice).toMatchObject({ status: 'part_paid', amount_paid: 400000 });
    const over2 = await s.c.post(`/api/invoices/${inv.id}/payments`, { paid_on: day, amount_paise: 600001, method: 'cash', reference: '' });
    expect(over2.status).toBe(400);
    const longRef = await s.c.post(`/api/invoices/${inv.id}/payments`, { paid_on: day, amount_paise: 100, method: 'upi', reference: 'UTR123456789' });
    expect(longRef.status).toBe(400);
    const p2 = await s.c.post(`/api/invoices/${inv.id}/payments`, { paid_on: day, amount_paise: 600000, method: 'bank_transfer', reference: 'AB12' });
    expect(p2.json.invoice).toMatchObject({ status: 'paid', amount_paid: 1000000 });
    expect((await s.c.post(`/api/invoices/${inv.id}/payments`, { paid_on: day, amount_paise: 1, method: 'cash', reference: '' })).status).toBe(409);
    expect((await s.c.post(`/api/invoices/${inv.id}/void`, { reason: 'test' })).status).toBe(409);
    // DB constraint backs it up
    expect(() => t!.app.ctx.db.prepare('UPDATE invoices SET amount_paid = total + 1 WHERE id = ?').run(inv.id)).toThrow();
  });

  test('accepted quote → deposit invoice (depositPaise) → balance invoice (total minus deposits); stages advance', async () => {
    const s = await signedIn();
    t = s.t;
    const cid = await makeClient(s.c);
    const q = (await s.c.post('/api/quotes', { client_id: cid, title: 'Growth site', lines: [line('Growth website', 19999), line('WhatsApp Catalogue', 4999)], discount_percent: 5, tax_rate: 18, notes: '' })).json.quote;
    expect((await s.c.post(`/api/quotes/${q.id}/deposit-invoice`)).status).toBe(409); // not accepted yet
    expect((await s.c.post(`/api/quotes/${q.id}/status`, { status: 'sent' })).json.quote.status).toBe('sent');
    expect((await s.c.post(`/api/quotes/${q.id}/status`, { status: 'accepted' })).json.quote.status).toBe('accepted');
    expect((await s.c.put(`/api/quotes/${q.id}`, { lines: [line('x', 1)], discount_percent: 0, tax_rate: 18, notes: '' })).status).toBe(409);
    const dep = await s.c.post(`/api/quotes/${q.id}/deposit-invoice`);
    expect(dep.status).toBe(200);
    const depInv = (await s.c.get(`/api/invoices/${dep.json.invoiceId}`)).json.invoice;
    expect(depInv.kind).toBe('deposit');
    expect(depInv.total).toBe(depositPaise(q.taxable, 50));
    expect((await s.c.post(`/api/quotes/${q.id}/deposit-invoice`)).status).toBe(409); // only one
    const issued = (await s.c.post(`/api/invoices/${depInv.id}/issue`, {})).json.invoice;
    await s.c.post(`/api/invoices/${depInv.id}/payments`, { paid_on: issued.issue_date, amount_paise: issued.total, method: 'upi', reference: '' });
    let client = (await s.c.get(`/api/clients/${cid}`)).json.client;
    expect(client.stage).toBe('deposit_paid');
    const bal = await s.c.post(`/api/quotes/${q.id}/balance-invoice`);
    const balInv = (await s.c.get(`/api/invoices/${bal.json.invoiceId}`)).json.invoice;
    expect(balInv.kind).toBe('balance');
    expect(balInv.total).toBe(q.total - depInv.total);
    const bIssued = (await s.c.post(`/api/invoices/${balInv.id}/issue`, {})).json.invoice;
    await s.c.post(`/api/invoices/${balInv.id}/payments`, { paid_on: bIssued.issue_date, amount_paise: bIssued.total, method: 'bank_transfer', reference: '' });
    client = (await s.c.get(`/api/clients/${cid}`)).json;
    expect(client.client.stage).toBe('fully_paid');
    const kinds = client.activities.map((a: { kind: string }) => a.kind);
    expect(kinds).toEqual(expect.arrayContaining(['stage', 'quote', 'invoice', 'payment']));
  });

  test('sent quotes expire after the validity window', async () => {
    const s = await signedIn();
    t = s.t;
    const cid = await makeClient(s.c);
    const q = (await s.c.post('/api/quotes', { client_id: cid, lines: [line('Site', 7999)], discount_percent: 0, tax_rate: 18, notes: '' })).json.quote;
    await s.c.post(`/api/quotes/${q.id}/status`, { status: 'sent' });
    t.clock.now += 31 * 24 * 3600 * 1000;
    expect((await s.c.login()).status).toBe(200); // the old session timed out long ago
    const after = (await s.c.get(`/api/quotes/${q.id}`)).json.quote;
    expect(after.status).toBe('expired');
    expect((await s.c.post(`/api/quotes/${q.id}/status`, { status: 'accepted' })).status).toBe(409);
  });
});
