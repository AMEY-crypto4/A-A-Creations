// Invoices: drafts (edit/delete), issue (atomic AA-INV number, client and seller snapshot), void with reason,
// payments with automatic status and no overpayment, and the print view data with a UPI QR.
import { pricing } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { badRequest, conflict, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { addDays, isoNow, logActivity, today } from '../util.ts';
import { advanceStage } from '../pipeline.ts';
import { getClient } from './clients.ts';
import {
  amountInWords,
  billToSnapshot,
  docShape,
  formatPaise,
  invoiceTerms,
  loadLines,
  nextNumber,
  privateProfile,
  saveLines,
  sellerSnapshot,
  taxModeFor,
  totalsFor
} from '../billing.ts';
import type { BillTo, DocTotalsRow, Seller, TaxMode } from '../billing.ts';
import { qrDataUrl, upiUri } from '../qr.ts';
import { INVOICE_KIND_LABEL, INVOICE_STATUSES, PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from '../../shared/constants.ts';
import type { InvoiceKind, InvoiceStatus } from '../../shared/constants.ts';

export interface InvoiceRow extends DocTotalsRow {
  id: number;
  number: string | null;
  kind: InvoiceKind;
  client_id: number;
  quote_id: number | null;
  status: InvoiceStatus;
  issue_date: string | null;
  due_date: string | null;
  discount_percent: number;
  tax_mode: TaxMode;
  tax_rate: number;
  amount_paid: number;
  notes: string;
  bill_to: string | null;
  seller: string | null;
  void_reason: string | null;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
}

export function getInvoice(app: AppContext, id: number): InvoiceRow {
  const inv = one<InvoiceRow>(app.db, 'SELECT * FROM invoices WHERE id = ?', id);
  if (!inv) throw notFound('Invoice not found.');
  return inv;
}

function label(inv: InvoiceRow): string {
  return inv.number ?? `draft ${INVOICE_KIND_LABEL[inv.kind].toLowerCase()}`;
}

const LOCKED_MSG = 'Issued invoices cannot be edited or deleted. Void it with a reason and create a new one.';

export default function invoiceRoutes(r: Router): void {
  r.get('/api/invoices', (ctx) => {
    const app = ctx.app;
    const status = ctx.query.get('status') ?? '';
    const clientId = Number(ctx.query.get('client_id') ?? 0);
    const where: string[] = [];
    const params: Array<string | number> = [];
    if ((INVOICE_STATUSES as readonly string[]).includes(status)) {
      where.push('i.status = ?');
      params.push(status);
    } else if (status === 'unpaid') {
      where.push("i.status IN ('issued', 'part_paid')");
    } else if (status === 'overdue') {
      where.push("i.status IN ('issued', 'part_paid') AND i.due_date < ?");
      params.push(today(app));
    }
    if (Number.isSafeInteger(clientId) && clientId > 0) {
      where.push('i.client_id = ?');
      params.push(clientId);
    }
    const invoices = all(
      app.db,
      `SELECT i.id, i.number, i.kind, i.status, i.issue_date, i.due_date, i.total, i.amount_paid, i.client_id, i.quote_id, c.business_name AS client_name
       FROM invoices i JOIN clients c ON c.id = i.client_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY CASE WHEN i.number IS NULL THEN 0 ELSE 1 END, i.id DESC LIMIT 1000`,
      ...params
    );
    return { invoices, today: today(app) };
  });

  r.post('/api/invoices', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ client_id: v.id({ required: true }), ...docShape }, ctx.body);
    const id = tx(app.db, () => {
      const client = getClient(app, b.client_id as number);
      const taxMode = taxModeFor(app, client.state);
      const t = totalsFor(b.lines, b.discount_percent, taxMode, b.tax_rate);
      const now = isoNow(app);
      const invId = run(
        app.db,
        `INSERT INTO invoices (kind, client_id, status, discount_percent, tax_mode, tax_rate, subtotal, discount, taxable, cgst, sgst, igst, tax, total, notes, created_at, updated_at)
         VALUES ('standard', ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        client.id, b.discount_percent, taxMode, b.tax_rate, t.subtotal, t.discount, t.taxable, t.cgst, t.sgst, t.igst, t.tax, t.total, b.notes, now, now
      ).lastInsertRowid;
      saveLines(app, 'invoice_lines', invId, b.lines);
      logActivity(app, { clientId: client.id, kind: 'invoice', summary: `Invoice drafted (${formatPaise(t.total)})`, refType: 'invoice', refId: invId });
      audit(app.db, now, { actor: me, action: 'invoice_create', targetType: 'invoice', targetId: invId, details: { kind: 'standard' } });
      return invId;
    });
    return { invoice: getInvoice(app, id) };
  });

  r.get('/api/invoices/:id', (ctx) => {
    const app = ctx.app;
    const inv = getInvoice(app, paramId(ctx.params.id));
    const client = getClient(app, inv.client_id);
    const quote = inv.quote_id ? one(app.db, 'SELECT id, number, title, total, taxable FROM quotes WHERE id = ?', inv.quote_id) : null;
    return {
      invoice: { ...inv, bill_to: undefined, seller: undefined },
      lines: loadLines(app, 'invoice_lines', inv.id),
      payments: all(app.db, 'SELECT id, paid_on, amount_paise, method, reference, created_at FROM payments WHERE invoice_id = ? ORDER BY paid_on, id', inv.id),
      client: { id: client.id, business_name: client.business_name, contact_name: client.contact_name, phone: client.phone, state: client.state, stage: client.stage },
      quote,
      balanceDue: inv.total - inv.amount_paid,
      today: today(app),
      dueDays: pricing.terms.invoiceDueDays
    };
  });

  r.put('/api/invoices/:id', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(docShape, ctx.body);
    tx(app.db, () => {
      const inv = getInvoice(app, id);
      if (inv.status !== 'draft') throw conflict(LOCKED_MSG);
      const client = getClient(app, inv.client_id);
      const taxMode = inv.kind === 'standard' ? taxModeFor(app, client.state) : inv.tax_mode;
      const t = totalsFor(b.lines, b.discount_percent, taxMode, b.tax_rate);
      run(
        app.db,
        `UPDATE invoices SET discount_percent = ?, tax_mode = ?, tax_rate = ?, subtotal = ?, discount = ?, taxable = ?, cgst = ?, sgst = ?, igst = ?, tax = ?, total = ?,
         notes = ?, updated_at = ? WHERE id = ? AND status = 'draft'`,
        b.discount_percent, taxMode, b.tax_rate, t.subtotal, t.discount, t.taxable, t.cgst, t.sgst, t.igst, t.tax, t.total, b.notes, isoNow(app), id
      );
      saveLines(app, 'invoice_lines', id, b.lines);
    });
    return { invoice: getInvoice(app, id) };
  });

  r.delete('/api/invoices/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const inv = getInvoice(app, id);
      if (inv.status !== 'draft') throw conflict(LOCKED_MSG);
      run(app.db, "DELETE FROM invoices WHERE id = ? AND status = 'draft'", id);
      logActivity(app, { clientId: inv.client_id, kind: 'invoice', summary: `Draft ${INVOICE_KIND_LABEL[inv.kind].toLowerCase()} deleted` });
      audit(app.db, isoNow(app), { actor: me, action: 'invoice_delete', targetType: 'invoice', targetId: id, details: { kind: inv.kind } });
    });
    return { ok: true };
  });

  r.post('/api/invoices/:id/issue', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ issue_date: v.date() }, ctx.body ?? {});
    tx(app.db, () => {
      const inv = getInvoice(app, id);
      if (inv.status !== 'draft') throw conflict('This invoice is already issued.');
      const lines = loadLines(app, 'invoice_lines', id);
      if (!lines.length) throw badRequest('Add at least one line before issuing.');
      const issueDate = b.issue_date ?? today(app);
      if (issueDate > today(app)) throw badRequest('The issue date cannot be in the future.', { issue_date: 'Use today or an earlier date.' });
      const client = getClient(app, inv.client_id);
      const taxMode = taxModeFor(app, client.state);
      const t = totalsFor(lines, inv.discount_percent, taxMode, inv.tax_rate);
      if (t.total <= 0) throw badRequest('An invoice must be for more than ₹0.');
      const number = nextNumber(app, 'invoice');
      const seller = sellerSnapshot(app);
      run(
        app.db,
        `UPDATE invoices SET number = ?, status = 'issued', issue_date = ?, due_date = ?, tax_mode = ?, subtotal = ?, discount = ?, taxable = ?, cgst = ?, sgst = ?,
         igst = ?, tax = ?, total = ?, bill_to = ?, seller = ?, updated_at = ? WHERE id = ? AND status = 'draft'`,
        number, issueDate, addDays(issueDate, pricing.terms.invoiceDueDays), taxMode, t.subtotal, t.discount, t.taxable, t.cgst, t.sgst, t.igst, t.tax, t.total,
        JSON.stringify(billToSnapshot(client)), JSON.stringify(seller), isoNow(app), id
      );
      logActivity(app, { clientId: inv.client_id, kind: 'invoice', summary: `Invoice ${number} issued (${formatPaise(t.total)})`, refType: 'invoice', refId: id });
      audit(app.db, isoNow(app), { actor: me, action: 'invoice_issue', targetType: 'invoice', targetId: id, details: { number, amount_paise: t.total, kind: inv.kind } });
    });
    return { invoice: getInvoice(app, id) };
  });

  r.post('/api/invoices/:id/void', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ reason: v.str({ max: 300, min: 3, required: true }) }, ctx.body);
    tx(app.db, () => {
      const inv = getInvoice(app, id);
      if (inv.status === 'draft') throw conflict('Draft invoices are deleted, not voided.');
      if (inv.status === 'void') throw conflict('This invoice is already void.');
      if (inv.amount_paid > 0) throw conflict('Payments are recorded on this invoice, so it cannot be voided. Settle refunds with your CA first.');
      run(app.db, "UPDATE invoices SET status = 'void', void_reason = ?, voided_at = ?, updated_at = ? WHERE id = ?", b.reason, isoNow(app), isoNow(app), id);
      logActivity(app, { clientId: inv.client_id, kind: 'invoice', summary: `Invoice ${label(inv)} voided`, refType: 'invoice', refId: id });
      audit(app.db, isoNow(app), { actor: me, action: 'invoice_void', targetType: 'invoice', targetId: id, details: { number: inv.number } });
    });
    return { invoice: getInvoice(app, id) };
  });

  r.post('/api/invoices/:id/payments', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(
      {
        paid_on: v.date({ required: true }),
        amount_paise: v.num({ min: 1, max: 100_000_000_000, integer: true }),
        method: v.enumOf(PAYMENT_METHODS),
        // DATA-MAP PY-04: at most the last 4 characters of the transaction reference.
        reference: v.str({ max: 4, pattern: /^[A-Za-z0-9]*$/, message: 'Only the last 4 letters or digits of the reference.' })
      },
      ctx.body
    );
    tx(app.db, () => {
      const inv = getInvoice(app, id);
      if (inv.status !== 'issued' && inv.status !== 'part_paid') throw conflict('Payments can only be recorded on issued invoices.');
      if (b.paid_on && (b.paid_on > today(app) || (inv.issue_date && b.paid_on < addDays(inv.issue_date, -365)))) {
        throw badRequest('Check the payment date.', { paid_on: 'Use a date on or before today.' });
      }
      const due = inv.total - inv.amount_paid;
      if (b.amount_paise > due) {
        throw badRequest(`Overpayment refused: only ${formatPaise(due)} is due on this invoice.`, { amount_paise: `At most ${formatPaise(due)}.` });
      }
      const paid = inv.amount_paid + b.amount_paise;
      const status: InvoiceStatus = paid === inv.total ? 'paid' : 'part_paid';
      run(
        app.db,
        'INSERT INTO payments (invoice_id, paid_on, amount_paise, method, reference, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        id, b.paid_on, b.amount_paise, b.method, b.reference, isoNow(app)
      );
      run(app.db, 'UPDATE invoices SET amount_paid = ?, status = ?, updated_at = ? WHERE id = ?', paid, status, isoNow(app), id);
      logActivity(app, {
        clientId: inv.client_id,
        kind: 'payment',
        summary: `Payment ${formatPaise(b.amount_paise)} received for ${inv.number} by ${PAYMENT_METHOD_LABEL[b.method]}${status === 'paid' ? ' (paid in full)' : ''}`,
        refType: 'invoice',
        refId: id
      });
      if (status === 'paid' && inv.kind === 'deposit') advanceStage(app, inv.client_id, 'deposit_paid', `${inv.number} paid`);
      if (status === 'paid' && inv.kind === 'balance') advanceStage(app, inv.client_id, 'fully_paid', `${inv.number} paid`);
      audit(app.db, isoNow(app), { actor: me, action: 'payment_record', targetType: 'invoice', targetId: id, details: { number: inv.number, amount_paise: b.amount_paise, method: b.method } });
    });
    return { invoice: getInvoice(app, id) };
  });

  r.get('/api/invoices/:id/print', async (ctx) => {
    const app = ctx.app;
    const inv = getInvoice(app, paramId(ctx.params.id));
    const client = getClient(app, inv.client_id);
    const seller: Seller = inv.seller ? (JSON.parse(inv.seller) as Seller) : sellerSnapshot(app);
    const billTo: BillTo = inv.bill_to ? (JSON.parse(inv.bill_to) as BillTo) : billToSnapshot(client);
    const quote = inv.quote_id ? one<{ number: string }>(app.db, 'SELECT number FROM quotes WHERE id = ?', inv.quote_id) : null;
    const p = privateProfile(app);
    const balance = inv.total - inv.amount_paid;
    const payable = (inv.status === 'issued' || inv.status === 'part_paid') && balance > 0;
    let upiQr = '';
    if (payable && p.upi_id && inv.number) {
      upiQr = await qrDataUrl(upiUri({ pa: p.upi_id, pn: seller.legalName || seller.tradeName || seller.brandName, amountPaise: balance, note: inv.number }), 200);
    }
    const hasBank = !!(p.bank_account_number && p.bank_ifsc);
    return {
      doc: {
        type: 'invoice',
        kind: inv.kind,
        // Never "Tax Invoice" unless A&A is GST-registered (docs/DECISIONS.md P-14).
        title: seller.gstRegistered && inv.tax_mode !== 'none' ? 'Tax Invoice' : 'Invoice',
        number: inv.number,
        status: inv.status,
        issueDate: inv.issue_date,
        validUntil: null,
        dueDate: inv.due_date,
        taxMode: inv.tax_mode,
        taxRate: inv.tax_rate,
        discountPercent: inv.discount_percent,
        totals: { subtotal: inv.subtotal, discount: inv.discount, taxable: inv.taxable, cgst: inv.cgst, sgst: inv.sgst, igst: inv.igst, tax: inv.tax, total: inv.total },
        amountPaid: inv.amount_paid,
        balanceDue: balance,
        notes: inv.notes,
        subject: INVOICE_KIND_LABEL[inv.kind],
        quoteNumber: quote?.number ?? null,
        voidReason: inv.void_reason
      },
      lines: loadLines(app, 'invoice_lines', inv.id).map((l) => ({ description: l.description, sac: l.sac, qty: l.qty, unit_paise: l.unit_paise })),
      seller,
      billTo,
      payment: payable
        ? {
            upiId: p.upi_id,
            upiQr,
            bankAccountName: hasBank ? p.bank_account_name : '',
            bankName: hasBank ? p.bank_name : '',
            bankAccountNumber: hasBank ? p.bank_account_number : '',
            bankIfsc: hasBank ? p.bank_ifsc : ''
          }
        : null,
      terms: invoiceTerms(seller, inv.kind, inv.due_date, quote?.number ?? null),
      amountInWords: amountInWords(inv.total)
    };
  });
}

