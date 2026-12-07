// Client pipeline stage changes, manual and automatic. Automatic moves only go forward and never move a
// client out of Lost; every move is written to the client's timeline.
import { one, run } from './db.ts';
import type { AppContext } from './router.ts';
import { isoNow, logActivity } from './util.ts';
import { STAGE_FLOW, STAGE_LABEL } from '../shared/constants.ts';
import type { PipelineStage } from '../shared/constants.ts';

export function setStage(app: AppContext, clientId: number, to: PipelineStage, note = ''): { from: PipelineStage; to: PipelineStage } | null {
  const row = one<{ stage: PipelineStage }>(app.db, 'SELECT stage FROM clients WHERE id = ?', clientId);
  if (!row || row.stage === to) return null;
  const now = isoNow(app);
  run(app.db, 'UPDATE clients SET stage = ?, stage_changed_at = ?, updated_at = ? WHERE id = ?', to, now, now, clientId);
  logActivity(app, {
    clientId,
    kind: 'stage',
    summary: `Stage: ${STAGE_LABEL[row.stage]} → ${STAGE_LABEL[to]}${note ? ` (${note})` : ''}`
  });
  return { from: row.stage, to };
}

/** Moves the client forward to `to` if it is earlier in the flow. Lost clients are left alone. */
export function advanceStage(app: AppContext, clientId: number, to: PipelineStage, note: string): void {
  const row = one<{ stage: PipelineStage }>(app.db, 'SELECT stage FROM clients WHERE id = ?', clientId);
  if (!row || row.stage === 'lost') return;
  if (STAGE_FLOW.indexOf(row.stage) < STAGE_FLOW.indexOf(to)) setStage(app, clientId, to, note);
}
