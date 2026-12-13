// Website audit queue: rows in site_audits with status queued -> running -> done/failed, worked through by
// this process at most 3 at a time. The owner can leave the page: the queue keeps going, and audits that
// were running when Studio stopped are queued again the next time Studio touches the queue.
import { all, one, run, tx } from '../db.ts';
import type { AppContext } from '../router.ts';
import { isoNow, logActivity } from '../util.ts';
import { AUDIT_MAX_CONCURRENT } from '../../shared/finder.ts';
import { runAudit } from './run.ts';
import type { AuditOutcome, RunOptions } from './run.ts';

interface QueueState {
  running: number;
  recovered: boolean;
  /** Resolvers waiting for the queue to go idle (tests, shutdown). */
  idle: Array<() => void>;
}

const states = new WeakMap<AppContext, QueueState>();
/** Test hook: replaces the network audit for one app (e.g. fixed DNS answers). */
const runners = new WeakMap<AppContext, (url: string) => Promise<AuditOutcome>>();

export function setAuditRunner(app: AppContext, fn: ((url: string) => Promise<AuditOutcome>) | null): void {
  if (fn) runners.set(app, fn);
  else runners.delete(app);
}

function state(app: AppContext): QueueState {
  let s = states.get(app);
  if (!s) {
    s = { running: 0, recovered: false, idle: [] };
    states.set(app, s);
  }
  return s;
}

interface Claimed {
  id: number;
  url: string;
  lead_id: number | null;
}

function claim(app: AppContext): Claimed | null {
  return tx(app.db, () => {
    const row = one<Claimed>(app.db, "SELECT id, url, lead_id FROM site_audits WHERE status = 'queued' ORDER BY id LIMIT 1");
    if (!row) return null;
    run(app.db, "UPDATE site_audits SET status = 'running', started_at = ? WHERE id = ? AND status = 'queued'", isoNow(app), row.id);
    return row;
  });
}

function finish(app: AppContext, job: Claimed, outcome: AuditOutcome): void {
  if (!app.db.isOpen) return;
  tx(app.db, () => {
    const now = isoNow(app);
    run(
      app.db,
      "UPDATE site_audits SET status = ?, score = ?, findings = ?, metrics = ?, error = ?, final_url = ?, fetched_at = ? WHERE id = ?",
      outcome.score === null && outcome.error ? 'failed' : 'done',
      outcome.score,
      JSON.stringify(outcome.findings),
      JSON.stringify(outcome.metrics),
      outcome.error.slice(0, 300),
      outcome.finalUrl.slice(0, 500),
      now,
      job.id
    );
    const lead = job.lead_id ? one<{ id: number; client_id: number | null }>(app.db, 'SELECT id, client_id FROM leads WHERE id = ?', job.lead_id) : undefined;
    if (!lead) return;
    if (outcome.score !== null) {
      run(app.db, 'UPDATE leads SET website_score = ?, updated_at = ? WHERE id = ?', outcome.score, now, lead.id);
      logActivity(app, { leadId: lead.id, kind: 'audit', summary: `Website audited: ${outcome.score}/100`, refType: 'site_audit', refId: job.id });
    } else {
      logActivity(app, { leadId: lead.id, kind: 'audit', summary: `Website audit could not run: ${outcome.error.slice(0, 160)}`, refType: 'site_audit', refId: job.id });
    }
  });
}

async function work(app: AppContext, opts: RunOptions): Promise<void> {
  const s = state(app);
  for (;;) {
    if (!app.db.isOpen) break;
    const job = claim(app);
    if (!job) break;
    let outcome: AuditOutcome;
    try {
      const custom = runners.get(app);
      outcome = custom ? await custom(job.url) : await runAudit(job.url, { ...opts, now: app.now() });
    } catch (err) {
      console.error('[studio] website audit failed:', err);
      outcome = { score: null, findings: [], finalUrl: '', metrics: {}, error: 'The check stopped with an unexpected error. Try again.' };
    }
    try {
      finish(app, job, outcome);
    } catch (err) {
      if (app.db.isOpen) console.error('[studio] could not save a website audit:', err);
    }
  }
  s.running--;
  if (s.running === 0) {
    const waiting = s.idle.splice(0);
    for (const resolve of waiting) resolve();
  }
}

/** Starts workers for queued audits (up to 3 at once). Safe to call often. */
export function kickQueue(app: AppContext, opts: RunOptions = {}): void {
  const s = state(app);
  if (!s.recovered) {
    s.recovered = true;
    // Audits marked running belong to an earlier Studio run that stopped: queue them again.
    run(app.db, "UPDATE site_audits SET status = 'queued', started_at = NULL WHERE status = 'running'");
  }
  const queued = one<{ n: number }>(app.db, "SELECT COUNT(*) AS n FROM site_audits WHERE status = 'queued'")?.n ?? 0;
  const start = Math.min(AUDIT_MAX_CONCURRENT - s.running, queued);
  for (let i = 0; i < start; i++) {
    s.running++;
    void work(app, opts);
  }
}

/** Resolves when no audit is running (tests). */
export function queueIdle(app: AppContext): Promise<void> {
  const s = state(app);
  if (s.running === 0) return Promise.resolve();
  return new Promise((resolve) => s.idle.push(resolve));
}

export function queueCounts(app: AppContext): { queued: number; running: number } {
  const rows = all<{ status: string; n: number }>(app.db, "SELECT status, COUNT(*) AS n FROM site_audits WHERE status IN ('queued', 'running') GROUP BY status");
  return { queued: rows.find((r) => r.status === 'queued')?.n ?? 0, running: rows.find((r) => r.status === 'running')?.n ?? 0 };
}
