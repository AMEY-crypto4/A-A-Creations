// The Today list: follow-ups due or overdue (leads and clients) and new leads not contacted yet. Each row has
// Open WhatsApp and Log contact, so a follow-up round is one click per person. Rows are a plain list with
// real buttons and links, so Tab / Shift+Tab walk through them.
import { useState } from 'react';
import { download, errorMessage } from '../../api.ts';
import { useApi, useCatalog } from '../../hooks.ts';
import { Badge, ErrorNotice, Link, Loading, WhatsAppButton, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { LogContactButton, contactSummary } from '../../components/LogContact.tsx';
import { dueLabel, plural } from '../../format.ts';
import { introMessage, leadMessage } from '../../messages.ts';
import { LEAD_PRIORITY_LABEL } from '../../../shared/cadence.ts';
import type { LeadPriority } from '../../../shared/cadence.ts';
import { LEAD_STATUS_LABEL, STAGE_LABEL } from '../../../shared/constants.ts';
import type { LeadStatus, PipelineStage } from '../../../shared/constants.ts';

export interface TodayRow {
  type: 'lead' | 'client';
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  status: LeadStatus | null;
  stage: PipelineStage | null;
  priority: LeadPriority;
  follow_up_date: string | null;
  contact_count: number;
  last_contacted_at: string | null;
  first_contacted_on: string | null;
  whatsapp_opt_in_at: string | null;
  marketing_withdrawn_at: string | null;
}

interface TodayData {
  today: string;
  due: TodayRow[];
  notContacted: TodayRow[];
  upcoming: number;
}

export const PRIORITY_TONE: Record<LeadPriority, 'red' | 'amber' | 'plain'> = { hot: 'red', warm: 'amber', cold: 'plain' };

function Row({ row, today, first }: { row: TodayRow; today: string; first: boolean }) {
  const catalog = useCatalog();
  const due = dueLabel(row.follow_up_date, today);
  const name = row.contact_name || row.business_name;
  const href = row.type === 'lead' ? `/leads/${row.id}` : `/clients/${row.id}`;
  return (
    <li className="today-row" data-testid={`today-${row.type}-${row.id}`}>
      <div className="today-main">
        <Link to={href}>{row.business_name}</Link>
        <div className="small muted">
          {row.type === 'client' ? `Client · ${row.stage ? STAGE_LABEL[row.stage] : ''}` : row.status ? LEAD_STATUS_LABEL[row.status] : ''}
          {row.contact_name ? ` · ${row.contact_name}` : ''} · {contactSummary(row, today)}
        </div>
      </div>
      <div className="actions">
        {row.type === 'lead' && row.priority !== 'warm' ? <Badge tone={PRIORITY_TONE[row.priority]}>{LEAD_PRIORITY_LABEL[row.priority]}</Badge> : null}
        {due.text ? <Badge tone={due.tone === 'red' ? 'red' : 'amber'}>{due.text}</Badge> : null}
        <WhatsAppButton small phone={row.phone} label="WhatsApp" message={first ? introMessage(catalog, name) : leadMessage(catalog, name)} />
        <LogContactButton
          small
          subject={{
            type: row.type,
            id: row.id,
            name: row.business_name,
            status: row.status,
            first_contacted_on: row.first_contacted_on,
            whatsapp_opt_in_at: row.whatsapp_opt_in_at,
            do_not_contact: 0,
            contact_count: row.contact_count,
            marketing_withdrawn_at: row.marketing_withdrawn_at
          }}
        />
      </div>
    </li>
  );
}

export function TodayList() {
  const { data, error, loading } = useApi<TodayData>('/api/today');
  const [busy, setBusy] = useState(false);

  async function exportCalendar() {
    setBusy(true);
    try {
      await download('POST', '/api/followups/calendar', {}, 'follow-ups.ics');
      toast('Calendar file saved. Open it on your phone to add the reminders.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card today" aria-labelledby="h-today">
      <div className="card-head">
        <h2 id="h-today">Today</h2>
        <div className="actions">
          <button type="button" className="btn small" onClick={exportCalendar} disabled={busy}>
            <Icon name="calendar" /> Export follow-ups (.ics)
          </button>
        </div>
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <>
          <h3 className="today-sub">
            Follow-ups due <span className="muted">({data.due.length})</span>
          </h3>
          {data.due.length ? (
            <ul className="list-plain today-list" aria-label="Follow-ups due">
              {data.due.map((r) => (
                <Row key={`${r.type}-${r.id}`} row={r} today={data.today} first={false} />
              ))}
            </ul>
          ) : (
            <p className="muted">No follow-ups due today.{data.upcoming ? ` ${plural(data.upcoming, 'follow-up')} in the next 7 days.` : ''}</p>
          )}
          <h3 className="today-sub">
            New leads to contact <span className="muted">({data.notContacted.length})</span>
          </h3>
          {data.notContacted.length ? (
            <ul className="list-plain today-list" aria-label="New leads to contact">
              {data.notContacted.map((r) => (
                <Row key={`${r.type}-${r.id}`} row={r} today={data.today} first />
              ))}
            </ul>
          ) : (
            <p className="muted">
              Everyone new has been contacted. <Link to="/leads/import">Import leads</Link> or <Link to="/leads/new">add one</Link>.
            </p>
          )}
          {data.due.length && data.upcoming ? <p className="small muted">{plural(data.upcoming, 'more follow-up')} in the next 7 days.</p> : null}
        </>
      ) : null}
    </section>
  );
}
