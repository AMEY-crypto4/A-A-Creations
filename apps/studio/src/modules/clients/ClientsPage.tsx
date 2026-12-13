// Client list with search and a stage filter.
import { useEffect, useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, PageHeader, SelectField, TableWrap, TextField } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { dueLabel, formatDate, formatPaise, todayIso } from '../../format.ts';
import { LogContactButton } from '../../components/LogContact.tsx';
import { PIPELINE_STAGES, STAGE_LABEL } from '../../../shared/constants.ts';
import type { PipelineStage } from '../../../shared/constants.ts';
import type { Client } from '../../types.ts';
import type { PageProps } from '../types.ts';

export function stageTone(stage: PipelineStage): 'blue' | 'green' | 'red' | 'amber' | 'plain' {
  if (stage === 'lost') return 'red';
  if (stage === 'fully_paid' || stage === 'delivered') return 'green';
  if (stage === 'quoted' || stage === 'audit_sent') return 'amber';
  if (stage === 'lead') return 'plain';
  return 'blue';
}

export function ClientsPage({ query }: PageProps) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [stage, setStage] = useState(query.get('stage') ?? '');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const qs = new URLSearchParams(Object.entries({ q: debounced, stage }).filter(([, v]) => v)).toString();
  const { data, error, loading } = useApi<{ clients: Client[] }>(`/api/clients?${qs}`);

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Work"
        title="Clients"
        subtitle="Businesses you are quoting, building for or looking after."
        actions={
          <>
            <Link to="/clients/new" className="btn primary">
              <Icon name="plus" /> New client
            </Link>
            <Link to="/pipeline" className="btn">
              <Icon name="pipeline" /> Pipeline board
            </Link>
          </>
        }
      />
      <div className="toolbar" role="search" aria-label="Filter clients">
        <div className="grow">
          <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Business, contact or city" />
        </div>
        <SelectField label="Stage" value={stage} onChange={setStage} placeholder="All stages" options={PIPELINE_STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))} />
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.clients.length ? (
        <Empty
          title={qs ? 'No clients match' : 'No clients yet'}
          actions={
            <Link to="/leads" className="btn">
              Convert a lead
            </Link>
          }
        >
          {qs ? 'Try a different search.' : 'Convert a lead, or add a client directly.'}
        </Empty>
      ) : null}
      {data && data.clients.length ? (
        <TableWrap label="Clients">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col">Contact</th>
                <th scope="col">City</th>
                <th scope="col">Stage</th>
                <th scope="col" className="num">
                  Unpaid
                </th>
                <th scope="col" className="num">
                  Open projects
                </th>
                <th scope="col">Follow-up</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/clients/${c.id}`}>{c.business_name}</Link>
                  </td>
                  <td>{c.contact_name}</td>
                  <td>{c.city}</td>
                  <td>
                    <Badge tone={stageTone(c.stage)}>{STAGE_LABEL[c.stage]}</Badge>
                  </td>
                  <td className="num">{c.unpaid ? formatPaise(c.unpaid) : <span className="muted">-</span>}</td>
                  <td className="num">{c.open_projects ?? 0}</td>
                  <td className="nowrap">
                    {c.do_not_contact ? (
                      <Badge tone="red">Do not contact</Badge>
                    ) : c.follow_up_date ? (
                      (() => {
                        const d = dueLabel(c.follow_up_date, todayIso());
                        return d.tone === 'red' || d.tone === 'amber' ? <Badge tone={d.tone}>{d.text}</Badge> : <span className="muted">{d.text}</span>;
                      })()
                    ) : (
                      <span className="muted">{c.last_contacted_at ? `last ${formatDate(c.last_contacted_at.slice(0, 10))}` : ''}</span>
                    )}
                  </td>
                  <td className="nowrap">
                    <LogContactButton
                      small
                      subject={{
                        type: 'client',
                        id: c.id,
                        name: c.business_name,
                        status: null,
                        first_contacted_on: c.first_contacted_on,
                        whatsapp_opt_in_at: c.whatsapp_opt_in_at,
                        do_not_contact: c.do_not_contact,
                        contact_count: c.contact_count
                      }}
                    />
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
