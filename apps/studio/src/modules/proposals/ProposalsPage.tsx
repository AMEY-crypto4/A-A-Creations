// Proposals list with a status filter, and the status/tone helpers shared by the proposal pages.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, PageHeader, SelectField, TableWrap, options } from '../../components/ui.tsx';
import type { Tone } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, formatPaise } from '../../format.ts';
import { AGREEMENT_STATUS_LABEL, PROPOSAL_STATUSES, PROPOSAL_STATUS_LABEL } from '../../../shared/proposals.ts';
import type { AgreementStatus, ProposalStatus } from '../../../shared/proposals.ts';
import type { PageProps } from '../types.ts';
import type { ProposalListRow } from './proposalTypes.ts';
import './proposals.css';

export const proposalTone = (s: ProposalStatus): Tone => (s === 'accepted' ? 'green' : s === 'sent' ? 'blue' : s === 'declined' ? 'red' : 'plain');
export const agreementTone = (s: AgreementStatus): Tone => (s === 'accepted' ? 'green' : s === 'sent' ? 'blue' : 'plain');

export function ProposalsPage({ query }: PageProps) {
  const [status, setStatus] = useState(query.get('status') ?? '');
  const { data, error, loading } = useApi<{ proposals: ProposalListRow[] }>(`/api/proposals${status ? `?status=${status}` : ''}`);
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Tools"
        title="Proposals & agreements"
        subtitle="Proposals AA-P-0001 onwards, priced from a quote, with a service agreement accepted by typed name, date and I agree. Templates, not legal advice."
        actions={
          <Link to="/tools/proposals/new" className="btn primary">
            <Icon name="plus" /> New proposal
          </Link>
        }
      />
      <div className="toolbar">
        <SelectField label="Status" value={status} onChange={setStatus} placeholder="All statuses" options={options(PROPOSAL_STATUSES, PROPOSAL_STATUS_LABEL)} />
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.proposals.length ? (
        <Empty
          title={status ? 'No proposals with this status' : 'No proposals yet'}
          actions={
            <Link to="/tools/proposals/new" className="btn primary">
              Write a proposal
            </Link>
          }
        >
          Start from a quote: open it and choose Proposal, or pick the client and quote here.
        </Empty>
      ) : null}
      {data && data.proposals.length ? (
        <TableWrap label="Proposals">
          <table className="data pp-links" data-testid="proposals-table">
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Client</th>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">Agreement</th>
                <th scope="col">Updated</th>
                <th scope="col" className="num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {data.proposals.map((p) => (
                <tr key={p.id}>
                  <td className="mono nowrap">
                    <Link to={`/tools/proposals/${p.id}`}>{p.number}</Link> <span className="small muted">v{p.current_version}</span>
                  </td>
                  <td>
                    <Link to={`/clients/${p.client_id}`}>{p.client_name}</Link>
                  </td>
                  <td>{p.title}</td>
                  <td>
                    <Badge tone={proposalTone(p.status)}>{PROPOSAL_STATUS_LABEL[p.status]}</Badge>
                    {p.accepted_on ? <div className="small muted">{formatDate(p.accepted_on)}</div> : null}
                  </td>
                  <td>
                    {p.agreement_id && p.agreement_status ? (
                      <Link to={`/tools/proposals/agreements/${p.agreement_id}`}>
                        <span className="mono">{p.agreement_number}</span> <Badge tone={agreementTone(p.agreement_status)}>{AGREEMENT_STATUS_LABEL[p.agreement_status]}</Badge>
                      </Link>
                    ) : (
                      <span className="small muted">None yet</span>
                    )}
                  </td>
                  <td className="nowrap">{formatDate(p.updated_at)}</td>
                  <td className="num">{formatPaise(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </div>
  );
}
