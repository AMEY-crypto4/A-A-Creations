// Home dashboard: follow-ups due, pipeline counts, unpaid invoices, active projects, recent activity.
import { all, one } from '../db.ts';
import type { Router } from '../router.ts';
import { today } from '../util.ts';
import { expireQuotes } from './quotes.ts';
import { PIPELINE_STAGES } from '../../shared/constants.ts';

export default function homeRoutes(r: Router): void {
  r.get('/api/home', (ctx) => {
    const app = ctx.app;
    expireQuotes(app);
    const t = today(app);
    const followUps = all(
      app.db,
      `SELECT id, business_name, contact_name, phone, status, follow_up_date FROM leads
       WHERE follow_up_date IS NOT NULL AND follow_up_date <= ? AND status NOT IN ('won', 'lost') AND do_not_contact = 0
       ORDER BY follow_up_date, id LIMIT 50`,
      t
    );
    const counts = all<{ stage: string; n: number }>(app.db, 'SELECT stage, COUNT(*) AS n FROM clients GROUP BY stage');
    const pipeline = PIPELINE_STAGES.map((s) => ({ stage: s, count: counts.find((c) => c.stage === s)?.n ?? 0 }));
    const unpaid = one<{ total: number; n: number; overdue: number }>(
      app.db,
      `SELECT COALESCE(SUM(total - amount_paid), 0) AS total, COUNT(*) AS n,
        COALESCE(SUM(CASE WHEN due_date < ? THEN 1 ELSE 0 END), 0) AS overdue
       FROM invoices WHERE status IN ('issued', 'part_paid')`,
      t
    ) ?? { total: 0, n: 0, overdue: 0 };
    const activeProjects = all(
      app.db,
      `SELECT p.id, p.name, p.status, p.due_date, c.business_name AS client_name,
        (SELECT COUNT(*) FROM project_tasks x WHERE x.project_id = p.id) AS tasks_total,
        (SELECT COUNT(*) FROM project_tasks x WHERE x.project_id = p.id AND x.done = 1) AS tasks_done
       FROM projects p JOIN clients c ON c.id = p.client_id
       WHERE p.status IN ('planned', 'active', 'review', 'on_hold')
       ORDER BY p.due_date IS NULL, p.due_date LIMIT 12`
    );
    const recent = all(
      app.db,
      `SELECT a.id, a.at, a.kind, a.summary, a.lead_id, a.client_id, a.project_id,
        COALESCE(c.business_name, l.business_name) AS subject
       FROM activities a LEFT JOIN clients c ON c.id = a.client_id LEFT JOIN leads l ON l.id = a.lead_id
       ORDER BY a.at DESC, a.id DESC LIMIT 15`
    );
    const openQuotes = one<{ n: number; total: number }>(app.db, "SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS total FROM quotes WHERE status IN ('draft', 'sent')") ?? { n: 0, total: 0 };
    const leadCount = one<{ n: number }>(app.db, "SELECT COUNT(*) AS n FROM leads WHERE status NOT IN ('won', 'lost')")?.n ?? 0;
    return { today: t, followUps, pipeline, unpaid, activeProjects, recent, openQuotes, openLeads: leadCount };
  });
}
