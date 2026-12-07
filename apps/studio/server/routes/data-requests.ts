// Data requests logged from the website's data-request form (see server/dsr.ts). Read-only list for now:
// Home shows the open ones so none is missed; wave 2's compliance centre adds working through them
// (status, resolution, response deadlines).
import { all, one } from '../db.ts';
import type { Router } from '../router.ts';
import { DSR_TYPE_LABEL } from '../dsr.ts';
import type { DsrType } from '../dsr.ts';

export default function dataRequestRoutes(r: Router): void {
  r.get('/api/data-requests', (ctx) => {
    const status = ctx.query.get('status') ?? 'open';
    const where = ['open', 'in_progress', 'done', 'rejected'].includes(status) ? 'WHERE status = ?' : '';
    const rows = all<{ id: number; request_type: DsrType; received_at: string; name: string; phone: string; email: string; message: string; status: string;
      matched_leads: number; matched_clients: number }>(
      ctx.app.db,
      `SELECT id, request_type, received_at, name, phone, email, message, status, matched_leads, matched_clients
       FROM dsr_requests ${where} ORDER BY received_at DESC, id DESC LIMIT 500`,
      ...(where ? [status] : [])
    );
    const open = one<{ n: number }>(ctx.app.db, "SELECT COUNT(*) AS n FROM dsr_requests WHERE status IN ('open', 'in_progress')")?.n ?? 0;
    return { requests: rows.map((x) => ({ ...x, label: DSR_TYPE_LABEL[x.request_type] })), open };
  });
}
