// Leads list: search, filters (status, priority, contacted, source, industry, follow-up), follow-up due dates,
// Open WhatsApp + Log contact per row, CSV / vCard import, CSV export and the follow-up calendar (.ics).
import { useEffect, useMemo, useState } from 'react';
import { useApi, useCatalog } from '../../hooks.ts';
import { download, errorMessage } from '../../api.ts';
import { Badge, Checkbox, Dialog, Empty, ErrorNotice, Link, Loading, PageHeader, SelectField, TableWrap, TextField, WhatsAppButton, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { dueLabel, formatDate } from '../../format.ts';
import { LogContactButton } from '../../components/LogContact.tsx';
import { LEAD_PRIORITIES, LEAD_PRIORITY_LABEL } from '../../../shared/cadence.ts';
import { PRIORITY_TONE } from '../home/TodayList.tsx';
import { introMessage, leadMessage } from '../../messages.ts';
import { LEAD_SOURCES, LEAD_SOURCE_LABEL, LEAD_STATUSES, LEAD_STATUS_LABEL } from '../../../shared/constants.ts';
import type { LeadStatus } from '../../../shared/constants.ts';
import type { PageProps } from '../types.ts';
import type { Lead } from '../../types.ts';

export const STATUS_TONE: Record<LeadStatus, 'blue' | 'green' | 'red' | 'amber' | 'plain'> = {
  new: 'blue',
  contacted: 'plain',
  audit_sent: 'amber',
  follow_up: 'amber',
  won: 'green',
  lost: 'red'
};

export function LeadsPage({ query }: PageProps) {
  const catalog = useCatalog();
  const [q, setQ] = useState(query.get('q') ?? '');
  const [debouncedQ, setDebouncedQ] = useState(q);
  const [status, setStatus] = useState(query.get('status') ?? 'open');
  const [source, setSource] = useState(query.get('source') ?? '');
  const [industry, setIndustry] = useState(query.get('industry') ?? '');
  const [due, setDue] = useState(query.get('due') ?? '');
  const [priority, setPriority] = useState(query.get('priority') ?? '');
  const [contacted, setContacted] = useState(query.get('contacted') ?? '');
  const [exportOpen, setExportOpen] = useState(false);
  const [includeContact, setIncludeContact] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const filters = useMemo(() => ({ q: debouncedQ, status, priority, contacted, source, industry, due }), [debouncedQ, status, priority, contacted, source, industry, due]);
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const { data, error, loading } = useApi<{ leads: Lead[]; today: string }>(`/api/leads?${qs}`);
  const industryName = (id: string) => catalog?.industries.find((i) => i.id === id)?.name ?? (id === 'other' ? 'Other' : id);

  const exportCalendar = async () => {
    try {
      await download('POST', '/api/followups/calendar', {}, 'follow-ups.ics');
      toast('Calendar file saved. Open it on your phone to add the reminders.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const doExport = async () => {
    try {
      await download('POST', '/api/leads/export', { ...filters, includeContact }, 'leads.csv');
      setExportOpen(false);
      toast('Leads exported.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Work"
        title="Leads"
        subtitle="Everyone who might become a client. Follow-ups due today come first."
        actions={
          <>
            <Link to="/leads/new" className="btn primary">
              <Icon name="plus" /> New lead
            </Link>
            <Link to="/leads/import" className="btn">
              <Icon name="upload" /> Import CSV / vCard
            </Link>
            <button type="button" className="btn" onClick={() => setExportOpen(true)}>
              <Icon name="download" /> Export CSV
            </button>
            <button type="button" className="btn" onClick={() => void exportCalendar()}>
              <Icon name="calendar" /> Follow-ups (.ics)
            </button>
          </>
        }
      />
      <div className="toolbar" role="search" aria-label="Filter leads">
        <div className="grow">
          <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Name, city, phone or tag" />
        </div>
        <SelectField
          label="Status"
          value={status}
          onChange={setStatus}
          options={[{ value: 'open', label: 'Open (not won or lost)' }, { value: '', label: 'All statuses' }, ...LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }))]}
        />
        <SelectField label="Priority" value={priority} onChange={setPriority} placeholder="Any priority" options={LEAD_PRIORITIES.map((p) => ({ value: p, label: LEAD_PRIORITY_LABEL[p] }))} />
        <SelectField
          label="Contacted"
          value={contacted}
          onChange={setContacted}
          placeholder="Anyone"
          options={[
            { value: 'never', label: 'Not contacted yet' },
            { value: 'yes', label: 'Contacted' },
            { value: 'dnc', label: 'Do not contact' }
          ]}
        />
        <SelectField label="Source" value={source} onChange={setSource} placeholder="All sources" options={LEAD_SOURCES.map((s) => ({ value: s, label: LEAD_SOURCE_LABEL[s] }))} />
        <SelectField
          label="Industry"
          value={industry}
          onChange={setIndustry}
          placeholder="All industries"
          options={[...(catalog?.industries ?? []).map((i) => ({ value: i.id, label: i.name })), { value: 'other', label: 'Other' }]}
        />
        <SelectField
          label="Follow-up"
          value={due}
          onChange={setDue}
          placeholder="Any date"
          options={[
            { value: 'due', label: 'Due now (today or late)' },
            { value: 'overdue', label: 'Late' },
            { value: 'today', label: 'Today' },
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'none', label: 'No date set' }
          ]}
        />
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.leads.length ? (
        <Empty
          title={qs === 'status=open' ? 'No leads yet' : 'No leads match'}
          actions={
            <>
              <Link to="/leads/new" className="btn primary">
                Add a lead
              </Link>
              <Link to="/leads/import" className="btn">
                Import a CSV
              </Link>
            </>
          }
        >
          {qs === 'status=open' ? 'Add the businesses you meet, or import the website form export.' : 'Try a different search or filter.'}
        </Empty>
      ) : null}
      {data && data.leads.length ? (
        <TableWrap label="Leads">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col">Contact</th>
                <th scope="col">City</th>
                <th scope="col">Industry</th>
                <th scope="col">Status</th>
                <th scope="col">Priority</th>
                <th scope="col">Last contact</th>
                <th scope="col">Follow-up</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.leads.map((l) => {
                const d = l.status === 'won' || l.status === 'lost' ? { text: '', tone: 'none' as const } : dueLabel(l.follow_up_date, data.today);
                return (
                  <tr key={l.id}>
                    <td>
                      <Link to={`/leads/${l.id}`}>{l.business_name}</Link>
                      {l.do_not_contact ? (
                        <>
                          {' '}
                          <Badge tone="red">Do not contact</Badge>
                        </>
                      ) : null}
                      <div className="small muted">{LEAD_SOURCE_LABEL[l.source]}{l.tags ? ` · ${l.tags}` : ''}</div>
                    </td>
                    <td>{l.contact_name}</td>
                    <td>{l.city}</td>
                    <td>{l.industry ? industryName(l.industry) : ''}</td>
                    <td>
                      <Badge tone={STATUS_TONE[l.status]}>{LEAD_STATUS_LABEL[l.status]}</Badge>
                    </td>
                    <td>
                      <Badge tone={PRIORITY_TONE[l.priority]}>{LEAD_PRIORITY_LABEL[l.priority]}</Badge>
                    </td>
                    <td className="nowrap">{l.last_contacted_at ? <>{formatDate(l.last_contacted_at.slice(0, 10))} <span className="muted">({l.contact_count})</span></> : <span className="muted">Never</span>}</td>
                    <td className="nowrap">{d.tone === 'red' || d.tone === 'amber' ? <Badge tone={d.tone}>{d.text}</Badge> : <span className="muted">{d.text}</span>}</td>
                    <td className="nowrap">
                      <div className="actions">
                        {l.phone || l.do_not_contact ? (
                          <WhatsAppButton
                            small
                            blocked={!!l.do_not_contact}
                            phone={l.phone}
                            label="WhatsApp"
                            message={l.contact_count ? leadMessage(catalog, l.contact_name || l.business_name) : introMessage(catalog, l.contact_name || l.business_name)}
                          />
                        ) : null}
                        <LogContactButton
                          small
                          subject={{
                            type: 'lead',
                            id: l.id,
                            name: l.business_name,
                            status: l.status,
                            first_contacted_on: l.first_contacted_on,
                            whatsapp_opt_in_at: l.whatsapp_opt_in_at,
                            do_not_contact: l.do_not_contact,
                            contact_count: l.contact_count,
                            marketing_withdrawn_at: l.marketing_withdrawn_at
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
      {data && data.leads.length ? <p className="small muted table-foot">{data.leads.length} shown</p> : null}

      <Dialog
        open={exportOpen}
        title="Export leads as CSV"
        onClose={() => setExportOpen(false)}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setExportOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn primary" onClick={() => void doExport()}>
              Download CSV
            </button>
          </>
        }
      >
        <p>Exports the leads that match the current filters. Cells are made safe for Excel and Google Sheets.</p>
        <Checkbox
          label="Include phone numbers and email addresses"
          checked={includeContact}
          onChange={setIncludeContact}
          hint="Only when you need them. Every export is written to the audit log."
        />
      </Dialog>
    </div>
  );
}
