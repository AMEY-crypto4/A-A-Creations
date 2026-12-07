// Quotes: create from the price list or blank lines, edit while open, status flow (draft → sent → accepted /
// declined / expired), deposit and balance invoices from an accepted quote, and the print view data.
import { depositPaise, pricing } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, AuthUser, Router } from '../router.ts';
import { conflict, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { addDays, isoNow, logActivity, today } from '../util.ts';
import { advanceStage } from '../pipeline.ts';
import { getClient } from './clients.ts';
import {
  DEFAULT_SAC,
  amountInWords,
  billToSnapshot,
  docShape,
  formatPaise,
  loadLines,
  nextNumber,
  quoteTerms,
  saveLines,
  sellerSnapshot,
  taxModeFor,
  totalsFor
} from '../billing.ts';
import type { DocTotalsRow, TaxMode } from '../billing.ts';
import { QUOTE_STATUSES, QUOTE_STATUS_LABEL } from '../../shared/constants.ts';
import type { QuoteStatus } from '../../shared/constants.ts';

export interface QuoteRow extends DocTotalsRow {
  id: number;
  number: string;
  client_id: number;
  status: QuoteStatus;
  title: string;
  issue_date: string;
  valid_until: string;
  discount_percent: number;
  tax_mode: TaxMode;
  tax_rate: number;
  notes: string;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

const EDITABLE: QuoteStatus[] = ['draft', 'sent', 'expired'];

const TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  draft: ['sent', 'accepted', 'declined'],
  sent: ['accepted', 'declined', 'draft'],
  expired: ['sent', 'declined', 'draft'],
  declined: ['draft'],
  accepted: ['draft']
};

export function getQuote(app: AppContext, id: number): QuoteRow {
  const q = one<QuoteRow>(app.db, 'SELECT * FROM quotes WHERE id = ?', id);
  if (!q) throw notFound('Quote not found.');
  return q;
}

/** Sent quotes past their valid-until date become Expired. */
export function expireQuotes(app: AppContext): void {
  const t = today(app);
  const due = all<{ id: number; number: string; client_id: number }>(app.db, "SELECT id, number, client_id FROM quotes WHERE status = 'sent' AND valid_until < ?", t);
  if (!due.length) return;
  tx(app.db, () => {
    for (const q of due) {
      run(app.db, "UPDATE quotes SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'sent'", isoNow(app), q.id);
      logActivity(app, { clientId: q.client_id, kind: 'quote', summary: `Quote ${q.number} expired`, refType: 'quote', refId: q.id });
    }
  });
}

const quoteShape = { client_id: v.id({ required: true }), title: v.str({ max: 120 }), ...docShape };

export default function quoteRoutes(r: Router): void {
  r.get('/api/quotes', (ctx) => {
    const app = ctx.app;
    expireQuotes(app);
    const status = ctx.query.get('status') ?? '';
    const clientId = Number(ctx.query.get('client_id') ?? 0);
    const where: string[] = [];
    const params: Array<string | number> = [];
    if ((QUOTE_STATUSES as readonly string[]).includes(status)) {
      where.push('q.status = ?');
      params.push(status);
    }
    if (Number.isSafeInteger(clientId) && clientId > 0) {
      where.push('q.client_id = ?');
      params.push(clientId);
    }
    const quotes = all(
      app.db,
      `SELECT q.id, q.number, q.status, q.title, q.issue_date, q.valid_until, q.total, q.client_id, c.business_name AS client_name
       FROM quotes q JOIN clients c ON c.id = q.client_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY q.id DESC LIMIT 1000`,
      ...params
    );
    return { quotes };
  });

  r.post('/api/quotes', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(quoteShape, ctx.body);
    const id = tx(app.db, () => {
      const client = getClient(app, b.client_id as number);
      const taxMode = taxModeFor(app, client.state);
      const t = totalsFor(b.lines, b.discount_percent, taxMode, b.tax_rate);
      const number = nextNumber(app, 'quote');
      const issue = today(app);
      const now = isoNow(app);
      const qid = run(
        app.db,
        `INSERT INTO quotes (number, client_id, status, title, issue_date, valid_until, discount_percent, tax_mode, tax_rate,
          subtotal, discount, taxable, cgst, sgst, igst, tax, total, notes, created_at, updated_at)
         VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        number, client.id, b.title, issue, addDays(issue, pricing.terms.quoteValidDays), b.discount_percent, taxMode, b.tax_rate,
        t.subtotal, t.discount, t.taxable, t.cgst, t.sgst, t.igst, t.tax, t.total, b.notes, now, now
      ).lastInsertRowid;
      saveLines(app, 'quote_lines', qid, b.lines);
      logActivity(app, { clientId: client.id, kind: 'quote', summary: `Quote ${number} drafted (${formatPaise(t.total)})`, refType: 'quote', refId: qid });
      audit(app.db, now, { actor: me, action: 'quote_create', targetType: 'quote', targetId: qid, details: { number } });
      return qid;
    });
    return { quote: getQuote(app, id) };
  });

  r.get('/api/quotes/:id', (ctx) => {
    const app = ctx.app;
    expireQuotes(app);
    const quote = getQuote(app, paramId(ctx.params.id));
    const client = getClient(app, quote.client_id);
    const invoices = all(app.db, 'SELECT id, number, kind, status, total, amount_paid, taxable FROM invoices WHERE quote_id = ? ORDER BY id', quote.id);
    return {
      quote,
      lines: loadLines(app, 'quote_lines', quote.id),
      client: { id: client.id, business_name: client.business_name, contact_name: client.contact_name, phone: client.phone, state: client.state, stage: client.stage },
      invoices,
      editable: EDITABLE.includes(quote.status),
      transitions: TRANSITIONS[quote.status],
      depositPercent: pricing.terms.depositPercent
    };
  });

  r.put('/api/quotes/:id', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ title: v.str({ max: 120 }), ...docShape }, ctx.body);
    tx(app.db, () => {
      const q = getQuote(app, id);
      if (!EDITABLE.includes(q.status)) throw conflict(`A ${QUOTE_STATUS_LABEL[q.status].toLowerCase()} quote cannot be edited. Move it back to Draft first.`);
      const client = getClient(app, q.client_id);
      const taxMode = taxModeFor(app, client.state);
      const t = totalsFor(b.lines, b.discount_percent, taxMode, b.tax_rate);
      run(
        app.db,
        `UPDATE quotes SET title = ?, discount_percent = ?, tax_mode = ?, tax_rate = ?, subtotal = ?, discount = ?, taxable = ?, cgst = ?, sgst = ?, igst = ?,
         tax = ?, total = ?, notes = ?, updated_at = ? WHERE id = ?`,
        b.title, b.discount_percent, taxMode, b.tax_rate, t.subtotal, t.discount, t.taxable, t.cgst, t.sgst, t.igst, t.tax, t.total, b.notes, isoNow(app), id
      );
      saveLines(app, 'quote_lines', id, b.lines);
    });
    return { quote: getQuote(app, id) };
  });

  r.delete('/api/quotes/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const q = getQuote(app, id);
      if (q.status !== 'draft') throw conflict('Only draft quotes can be deleted. Decline it instead.');
      const inv = one<{ n: number }>(app.db, 'SELECT COUNT(*) AS n FROM invoices WHERE quote_id = ?', id);
      if (inv && inv.n > 0) throw conflict('This quote has invoices and cannot be deleted.');
      run(app.db, 'UPDATE projects SET quote_id = NULL WHERE quote_id = ?', id);
      run(app.db, 'DELETE FROM quotes WHERE id = ?', id);
      logActivity(app, { clientId: q.client_id, kind: 'quote', summary: `Draft quote ${q.number} deleted (number not reused)` });
      audit(app.db, isoNow(app), { actor: me, action: 'quote_delete', targetType: 'quote', targetId: id, details: { number: q.number } });
    });
    return { ok: true };
  });

  r.post('/api/quotes/:id/status', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ status: v.enumOf(['draft', 'sent', 'accepted', 'declined'] as const) }, ctx.body);
    tx(app.db, () => {
      const q = getQuote(app, id);
      if (!TRANSITIONS[q.status].includes(b.status)) throw conflict(`A ${QUOTE_STATUS_LABEL[q.status].toLowerCase()} quote cannot be marked ${QUOTE_STATUS_LABEL[b.status].toLowerCase()}.`);
      const now = isoNow(app);
      const t = today(app);
      if (b.status === 'accepted' && q.valid_until < t) throw conflict(`This quote expired on ${q.valid_until}. Send it again to renew it first.`);
      if (q.status === 'accepted') {
        const inv = one<{ n: number }>(app.db, "SELECT COUNT(*) AS n FROM invoices WHERE quote_id = ? AND status <> 'void'", id);
        if (inv && inv.n > 0) throw conflict('This quote has invoices. Void them before reopening the quote.');
      }
      if (b.status === 'sent') {
        run(app.db, "UPDATE quotes SET status = 'sent', issue_date = ?, valid_until = ?, updated_at = ? WHERE id = ?", t, addDays(t, pricing.terms.quoteValidDays), now, id);
      } else if (b.status === 'accepted') {
        run(app.db, "UPDATE quotes SET status = 'accepted', accepted_at = ?, updated_at = ? WHERE id = ?", now, now, id);
      } else {
        run(app.db, 'UPDATE quotes SET status = ?, accepted_at = NULL, updated_at = ? WHERE id = ?', b.status, now, id);
      }
      logActivity(app, { clientId: q.client_id, kind: 'quote', summary: `Quote ${q.number} marked ${QUOTE_STATUS_LABEL[b.status].toLowerCase()}`, refType: 'quote', refId: id });
      if (b.status === 'sent' || b.status === 'accepted') advanceStage(app, q.client_id, 'quoted', `quote ${q.number}`);
      audit(app.db, now, { actor: me, action: 'quote_status', targetType: 'quote', targetId: id, details: { number: q.number, from: q.status, to: b.status } });
    });
    return { quote: getQuote(app, id) };
  });

  r.post('/api/quotes/:id/deposit-invoice', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const invoiceId = tx(app.db, () => {
      const q = getQuote(app, id);
      if (q.status !== 'accepted') throw conflict('Mark the quote as accepted before creating the deposit invoice.');
      const existing = one<{ n: number }>(app.db, "SELECT COUNT(*) AS n FROM invoices WHERE quote_id = ? AND kind IN ('deposit', 'balance') AND status <> 'void'", id);
      if (existing && existing.n > 0) throw conflict('This quote already has a deposit or balance invoice.');
      const pct = pricing.terms.depositPercent;
      const amount = depositPaise(q.taxable, pct);
      const firstSac = one<{ sac: string }>(app.db, 'SELECT sac FROM quote_lines WHERE quote_id = ? ORDER BY position LIMIT 1', id)?.sac;
      const lines = [{ description: `Deposit (${pct}%) for quote ${q.number}${q.title ? `: ${q.title}` : ''}`, sac: firstSac || DEFAULT_SAC, qty: 1, unit_paise: amount, source_id: '', est_hours: 0 }];
      return createDerivedInvoice(app, me, q, 'deposit', lines);
    });
    return { invoiceId };
  });

  r.post('/api/quotes/:id/balance-invoice', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const invoiceId = tx(app.db, () => {
      const q = getQuote(app, id);
      if (q.status !== 'accepted') throw conflict('Mark the quote as accepted before creating the balance invoice.');
      const existing = one<{ n: number }>(app.db, "SELECT COUNT(*) AS n FROM invoices WHERE quote_id = ? AND kind = 'balance' AND status <> 'void'", id);
      if (existing && existing.n > 0) throw conflict('This quote already has a balance invoice.');
      const deposits = all<{ number: string | null; taxable: number }>(app.db, "SELECT number, taxable FROM invoices WHERE quote_id = ? AND kind = 'deposit' AND status <> 'void'", id);
      const depositTotal = deposits.reduce((s, d) => s + d.taxable, 0);
      const balance = q.taxable - depositTotal;
      if (balance <= 0) throw conflict('Nothing left to invoice on this quote.');
      const depRef = deposits.map((d) => d.number ?? 'draft deposit').join(', ');
      const firstSac = one<{ sac: string }>(app.db, 'SELECT sac FROM quote_lines WHERE quote_id = ? ORDER BY position LIMIT 1', id)?.sac;
      const description = depositTotal
        ? `Balance for quote ${q.number}: ${formatPaise(q.taxable)} less deposit ${formatPaise(depositTotal)} (${depRef})`
        : `Full amount for quote ${q.number}${q.title ? `: ${q.title}` : ''}`;
      const lines = [{ description, sac: firstSac || DEFAULT_SAC, qty: 1, unit_paise: balance, source_id: '', est_hours: 0 }];
      return createDerivedInvoice(app, me, q, 'balance', lines);
    });
    return { invoiceId };
  });

  r.get('/api/quotes/:id/print', (ctx) => {
    const app = ctx.app;
    const q = getQuote(app, paramId(ctx.params.id));
    const client = getClient(app, q.client_id);
    const seller = sellerSnapshot(app);
    return {
      doc: {
        type: 'quote',
        title: 'Quotation',
        number: q.number,
        status: q.status,
        issueDate: q.issue_date,
        validUntil: q.valid_until,
        dueDate: null,
        taxMode: q.tax_mode,
        taxRate: q.tax_rate,
        discountPercent: q.discount_percent,
        totals: { subtotal: q.subtotal, discount: q.discount, taxable: q.taxable, cgst: q.cgst, sgst: q.sgst, igst: q.igst, tax: q.tax, total: q.total },
        amountPaid: 0,
        balanceDue: q.total,
        notes: q.notes,
        subject: q.title,
        quoteNumber: null
      },
      lines: loadLines(app, 'quote_lines', q.id).map((l) => ({ description: l.description, sac: l.sac, qty: l.qty, unit_paise: l.unit_paise })),
      seller,
      billTo: billToSnapshot(client),
      payment: null,
      terms: quoteTerms(seller, q.valid_until),
      amountInWords: amountInWords(q.total)
    };
  });
}

function createDerivedInvoice(
  app: AppContext,
  me: AuthUser,
  q: QuoteRow,
  kind: 'deposit' | 'balance',
  lines: Array<{ description: string; sac: string; qty: number; unit_paise: number; source_id: string; est_hours: number }>
): number {
  const t = totalsFor(lines, 0, q.tax_mode, q.tax_rate);
  const now = isoNow(app);
  const invId = run(
    app.db,
    `INSERT INTO invoices (kind, client_id, quote_id, status, discount_percent, tax_mode, tax_rate, subtotal, discount, taxable, cgst, sgst, igst, tax, total, notes, created_at, updated_at)
     VALUES (?, ?, ?, 'draft', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`,
    kind, q.client_id, q.id, q.tax_mode, q.tax_rate, t.subtotal, t.discount, t.taxable, t.cgst, t.sgst, t.igst, t.tax, t.total, now, now
  ).lastInsertRowid;
  saveLines(app, 'invoice_lines', invId, lines);
  logActivity(app, { clientId: q.client_id, kind: 'invoice', summary: `${kind === 'deposit' ? 'Deposit' : 'Balance'} invoice drafted from quote ${q.number} (${formatPaise(t.total)})`, refType: 'invoice', refId: invId });
  audit(app.db, now, { actor: me, action: 'invoice_create', targetType: 'invoice', targetId: invId, details: { kind, number: q.number } });
  return invId;
}
