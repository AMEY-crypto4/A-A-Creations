// Pipeline board: one column per stage. Every card has keyboard-friendly move buttons (back / forward) and a
// "move to" menu, so nothing depends on drag and drop. A list view shows the same data as a table.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { errorMessage, post } from '../../api.ts';
import { Badge, ErrorNotice, Link, Loading, PageHeader, TableWrap, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { daysFrom, formatPaise, todayIso } from '../../format.ts';
import { PIPELINE_STAGES, STAGE_FLOW, STAGE_LABEL } from '../../../shared/constants.ts';
import type { PipelineStage } from '../../../shared/constants.ts';
import type { Client } from '../../types.ts';
import { stageTone } from './ClientsPage.tsx';

function daysIn(c: Client): number {
  return Math.max(0, -daysFrom(todayIso(), c.stage_changed_at.slice(0, 10)));
}

function MoveControls({ c, onMove }: { c: Client; onMove: (c: Client, stage: PipelineStage) => void }) {
  const i = STAGE_FLOW.indexOf(c.stage);
  const prev = i > 0 ? STAGE_FLOW[i - 1] : undefined;
  const next = i >= 0 && i < STAGE_FLOW.length - 1 ? STAGE_FLOW[i + 1] : undefined;
  return (
    <div className="kc-move">
      <button type="button" className="btn small icon" disabled={!prev} onClick={() => prev && onMove(c, prev)} aria-label={prev ? `Move ${c.business_name} back to ${STAGE_LABEL[prev]}` : 'Already at the first stage'}>
        <Icon name="left" />
      </button>
      <select
        aria-label={`Move ${c.business_name} to stage`}
        value=""
        onChange={(e) => {
          if (e.target.value) onMove(c, e.target.value as PipelineStage);
        }}
      >
        <option value="">Move to…</option>
        {PIPELINE_STAGES.filter((s) => s !== c.stage).map((s) => (
          <option key={s} value={s}>
            {STAGE_LABEL[s]}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn small icon"
        disabled={!next}
        onClick={() => next && onMove(c, next)}
        aria-label={next ? `Move ${c.business_name} forward to ${STAGE_LABEL[next]}` : 'Already at the last stage'}
      >
        <Icon name="right" />
      </button>
    </div>
  );
}

export function PipelinePage() {
  const { data, error, loading } = useApi<{ clients: Client[] }>('/api/clients');
  const [view, setView] = useState<'board' | 'list'>('board');

  const move = async (c: Client, stage: PipelineStage) => {
    try {
      await post(`/api/clients/${c.id}/stage`, { stage });
      toast(`${c.business_name} moved to ${STAGE_LABEL[stage]}.`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Work"
        title="Pipeline"
        subtitle="Lead → Audit sent → Quoted → Deposit paid → In progress → Review → Delivered → Fully paid."
        actions={
          <div className="segmented" role="group" aria-label="View">
            <button type="button" className={`btn small ${view === 'board' ? 'primary' : ''}`} aria-pressed={view === 'board'} onClick={() => setView('board')}>
              <Icon name="board" /> Board
            </button>
            <button type="button" className={`btn small ${view === 'list' ? 'primary' : ''}`} aria-pressed={view === 'list'} onClick={() => setView('list')}>
              <Icon name="list" /> List
            </button>
          </div>
        }
      />
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && view === 'board' ? (
        <div className="kanban" role="region" aria-label="Pipeline board" tabIndex={0}>
          {PIPELINE_STAGES.map((stage) => {
            const cards = data.clients.filter((c) => c.stage === stage);
            return (
              <section key={stage} className={`kanban-col ${stage === 'lost' ? 'lost' : ''}`} aria-labelledby={`col-${stage}`} data-stage={stage}>
                <h2 id={`col-${stage}`}>
                  <span>{STAGE_LABEL[stage]}</span>
                  <span className="muted">{cards.length}</span>
                </h2>
                <ul className="kanban-cards">
                  {cards.map((c) => (
                    <li key={c.id} className="kanban-card" data-testid={`card-${c.id}`}>
                      <div className="kc-name">
                        <Link to={`/clients/${c.id}`}>{c.business_name}</Link>
                      </div>
                      <div className="kc-meta">
                        {[c.city, `${daysIn(c)}d in stage`].filter(Boolean).join(' · ')}
                        {c.unpaid ? ` · ${formatPaise(c.unpaid)} due` : ''}
                      </div>
                      <MoveControls c={c} onMove={(cl, s) => void move(cl, s)} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : null}
      {data && view === 'list' ? (
        <TableWrap label="Pipeline list">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Client</th>
                <th scope="col">Stage</th>
                <th scope="col" className="num">
                  Days in stage
                </th>
                <th scope="col" className="num">
                  Unpaid
                </th>
                <th scope="col">Move</th>
              </tr>
            </thead>
            <tbody>
              {data.clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/clients/${c.id}`}>{c.business_name}</Link>
                  </td>
                  <td>
                    <Badge tone={stageTone(c.stage)}>{STAGE_LABEL[c.stage]}</Badge>
                  </td>
                  <td className="num">{daysIn(c)}</td>
                  <td className="num">{c.unpaid ? formatPaise(c.unpaid) : '-'}</td>
                  <td>
                    <MoveControls c={c} onMove={(cl, s) => void move(cl, s)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </div>
  );
}
