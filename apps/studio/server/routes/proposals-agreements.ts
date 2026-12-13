// Service agreements: one per proposal, built from the proposal version it refers to and the editable
// terms; accepted by typed name + date + "I agree" (IT Act 2000 electronic record, not Aadhaar e-sign).
// Acceptance freezes the full text with its SHA-256 and the time; the database then refuses changes.
import { createHash } from 'node:crypto';
import { one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { badRequest, conflict, notFound } from '../errors.ts';
import { isoNow, logActivity, today } from '../util.ts';
import { getClient } from './clients.ts';
import { getProposal, getVersion, nextSeriesNumber, quotePackage, versionContent } from '../proposals.ts';
import { buildAgreementDoc, defaultTerms } from '../agreement-text.ts';
import { ACCEPT_METHODS } from '../../shared/proposals.ts';
import type { AcceptMethod, AgreementDoc, AgreementStatus, AgreementTerms } from '../../shared/proposals.ts';

interface AgreementRow {
  id: number;
  number: string;
  proposal_id: number;
  client_id: number;
  status: AgreementStatus;
  terms: string;
  sent_at: string | null;
  accepted_at: string | null;
  accepted_on: string | null;
  accepted_name: string | null;
  accepted_method: AcceptMethod | null;
  accepted_snapshot: string | null;
  snapshot_sha256: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcceptedSnapshot {
  doc: AgreementDoc;
  acceptance: { name: string; on: string; at: string; method: AcceptMethod; agreed: true };
}

function getAgreement(app: AppContext, id: number): AgreementRow {
  const a = one<AgreementRow>(app.db, 'SELECT * FROM agreements WHERE id = ?', id);
  if (!a) throw notFound('Agreement not found.');
  return a;
}

/** The live text (draft or sent) from the proposal's accepted version, else its current version. */
function liveDoc(app: AppContext, a: AgreementRow): AgreementDoc {
  const p = getProposal(app, a.proposal_id);
  const version = p.accepted_version ?? p.current_version;
  const content = versionContent(getVersion(app, p.id, version));
  return buildAgreementDoc(app, { number: a.number, dated: a.created_at.slice(0, 10), proposalNumber: p.number, proposalVersion: version, content, client: getClient(app, a.client_id), terms: JSON.parse(a.terms) as AgreementTerms });
}

function view(app: AppContext, a: AgreementRow) {
  const snap = a.accepted_snapshot ? (JSON.parse(a.accepted_snapshot) as AcceptedSnapshot) : null;
  const p = getProposal(app, a.proposal_id);
  const { accepted_snapshot: _s, ...row } = a;
  return {
    agreement: row,
    terms: JSON.parse(a.terms) as AgreementTerms,
    doc: snap ? snap.doc : liveDoc(app, a),
    acceptance: snap?.acceptance ?? null,
    proposal: { id: p.id, number: p.number, status: p.status, current_version: p.current_version, accepted_version: p.accepted_version },
    client: { id: a.client_id, business_name: getClient(app, a.client_id).business_name },
    locked: !!snap
  };
}

const termsShape = {
  late_fee_percent: v.num({ min: 0, max: 3, decimals: 2, default: 0 }),
  revision_rounds: v.num({ min: 0, max: 10, integer: true, required: true }),
  warranty_days: v.num({ min: 0, max: 365, integer: true, required: true }),
  feedback_days: v.num({ min: 1, max: 60, integer: true, required: true }),
  cancellation_days: v.num({ min: 0, max: 90, integer: true, required: true }),
  delivery: v.str({ max: 80 }),
  signatory_name: v.str({ max: 100 }),
  signatory_role: v.str({ max: 60 }),
  portfolio: v.bool({ default: true })
};

export default function registerAgreementRoutes(r: Router): void {
  r.post('/api/proposals/:id/agreement', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const pid = paramId(ctx.params.id);
    const id = tx(app.db, () => {
      const p = getProposal(app, pid);
      if (p.status === 'declined') throw conflict('This proposal was declined. Reopen it first.');
      const existing = one<{ id: number }>(app.db, 'SELECT id FROM agreements WHERE proposal_id = ?', pid);
      if (existing) return existing.id;
      const client = getClient(app, p.client_id);
      const content = versionContent(getVersion(app, p.id, p.accepted_version ?? p.current_version));
      const terms = defaultTerms(client, content, quotePackage(app, p.quote_id)?.revisionRounds ?? null);
      const number = nextSeriesNumber(app, 'agreement');
      const now = isoNow(app);
      const aid = run(app.db, "INSERT INTO agreements (number, proposal_id, client_id, status, terms, created_at, updated_at) VALUES (?, ?, ?, 'draft', ?, ?, ?)", number, p.id, p.client_id, JSON.stringify(terms), now, now).lastInsertRowid;
      logActivity(app, { clientId: p.client_id, kind: 'agreement', summary: `Agreement ${number} drafted for proposal ${p.number}`, refType: 'agreement', refId: aid });
      audit(app.db, now, { actor: me, action: 'agreement_create', targetType: 'agreement', targetId: aid, details: { number } });
      return aid;
    });
    return view(app, getAgreement(app, id));
  });

  r.get('/api/agreements/:id', (ctx) => view(ctx.app, getAgreement(ctx.app, paramId(ctx.params.id))));

  r.get('/api/agreements/:id/print', (ctx) => view(ctx.app, getAgreement(ctx.app, paramId(ctx.params.id))));

  r.put('/api/agreements/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const terms = parse(termsShape, ctx.body) as AgreementTerms;
    tx(app.db, () => {
      const a = getAgreement(app, id);
      if (a.accepted_snapshot) throw conflict('An accepted agreement cannot be changed.');
      const now = isoNow(app);
      run(app.db, "UPDATE agreements SET terms = ?, status = 'draft', updated_at = ? WHERE id = ?", JSON.stringify(terms), now, id);
      audit(app.db, now, { actor: me, action: 'agreement_update', targetType: 'agreement', targetId: id, details: { number: a.number } });
    });
    return view(app, getAgreement(app, id));
  });

  r.post('/api/agreements/:id/status', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ status: v.enumOf(['draft', 'sent'] as const) }, ctx.body);
    tx(app.db, () => {
      const a = getAgreement(app, id);
      if (a.accepted_snapshot) throw conflict('An accepted agreement cannot be changed.');
      const now = isoNow(app);
      run(app.db, `UPDATE agreements SET status = ?${b.status === 'sent' ? ', sent_at = ?' : ''}, updated_at = ? WHERE id = ?`, b.status, ...(b.status === 'sent' ? [now] : []), now, id);
      logActivity(app, { clientId: a.client_id, kind: 'agreement', summary: `Agreement ${a.number} marked ${b.status}`, refType: 'agreement', refId: id });
      audit(app.db, now, { actor: me, action: 'agreement_status', targetType: 'agreement', targetId: id, details: { from: a.status, to: b.status } });
    });
    return view(app, getAgreement(app, id));
  });

  r.post('/api/agreements/:id/accept', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(
      { accepted_name: v.str({ max: 100, min: 2, required: true }), accepted_on: v.date({ required: true }), agree: v.bool(), method: v.enumOf(ACCEPT_METHODS) },
      ctx.body
    );
    if (b.agree !== true) throw badRequest('The client must tick "I agree".', { agree: 'Tick "I agree".' });
    if ((b.accepted_on as string) > today(app)) throw badRequest('The acceptance date cannot be in the future.', { accepted_on: 'Cannot be in the future.' });
    tx(app.db, () => {
      const a = getAgreement(app, id);
      if (a.accepted_snapshot) throw conflict('This agreement is already accepted.');
      const p = getProposal(app, a.proposal_id);
      if (p.status === 'declined') throw conflict('The proposal was declined. Reopen it first.');
      const now = isoNow(app);
      // Accepting the agreement accepts the proposal version it refers to (if not already accepted).
      if (p.status !== 'accepted') {
        run(app.db, 'UPDATE proposal_versions SET sent_at = COALESCE(sent_at, ?) WHERE proposal_id = ? AND version = ?', now, p.id, p.current_version);
        run(app.db, "UPDATE proposals SET status = 'accepted', accepted_on = ?, accepted_version = current_version, accepted_at = ?, updated_at = ? WHERE id = ?", b.accepted_on, now, now, p.id);
        logActivity(app, { clientId: p.client_id, kind: 'proposal', summary: `Proposal ${p.number} accepted (version ${p.current_version}, with agreement ${a.number})`, refType: 'proposal', refId: p.id });
      }
      const snapshot: AcceptedSnapshot = { doc: liveDoc(app, a), acceptance: { name: b.accepted_name, on: b.accepted_on as string, at: now, method: b.method, agreed: true } };
      const text = JSON.stringify(snapshot);
      const sha = createHash('sha256').update(text).digest('hex');
      run(
        app.db,
        "UPDATE agreements SET status = 'accepted', accepted_at = ?, accepted_on = ?, accepted_name = ?, accepted_method = ?, accepted_snapshot = ?, snapshot_sha256 = ?, updated_at = ? WHERE id = ?",
        now, b.accepted_on, b.accepted_name, b.method, text, sha, now, id
      );
      logActivity(app, { clientId: a.client_id, kind: 'agreement', summary: `Agreement ${a.number} accepted (${b.method.replace('_', ' ')}, ${b.accepted_on})`, refType: 'agreement', refId: id });
      audit(app.db, now, { actor: me, action: 'agreement_accept', targetType: 'agreement', targetId: id, details: { number: a.number, method: b.method, version: p.accepted_version ?? p.current_version } });
    });
    return view(app, getAgreement(app, id));
  });

  r.delete('/api/agreements/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const a = getAgreement(app, id);
      if (a.accepted_snapshot) throw conflict('An accepted agreement cannot be deleted.');
      run(app.db, 'DELETE FROM agreements WHERE id = ?', id);
      logActivity(app, { clientId: a.client_id, kind: 'agreement', summary: `Draft agreement ${a.number} deleted (number not reused)` });
      audit(app.db, isoNow(app), { actor: me, action: 'agreement_delete', targetType: 'agreement', targetId: id, details: { number: a.number } });
    });
    return { ok: true };
  });
}
