// Proposals and agreements for one client, shown on the client page.
import { useApi } from '../../hooks.ts';
import { Badge, Link } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, formatPaise } from '../../format.ts';
import { AGREEMENT_STATUS_LABEL, PROPOSAL_STATUS_LABEL } from '../../../shared/proposals.ts';
import type { ProposalListRow } from './proposalTypes.ts';
import { agreementTone, proposalTone } from './ProposalsPage.tsx';
import './proposals.css';

export function ClientProposalsCard({ clientId }: { clientId: number }) {
  const { data } = useApi<{ proposals: ProposalListRow[] }>(`/api/proposals?client_id=${clientId}`);
  return (
    <section className="card" aria-labelledby="h-client-proposals" data-testid="client-proposals">
      <div className="card-head">
        <h2 id="h-client-proposals">Proposals</h2>
        <Link to={`/tools/proposals/new?client=${clientId}`} className="btn small">
          <Icon name="plus" /> New proposal
        </Link>
      </div>
      {data && data.proposals.length ? (
        <ul className="list-plain pp-links" aria-label="Proposals for this client">
          {data.proposals.map((p) => (
            <li key={p.id}>
              <span>
                <Link to={`/tools/proposals/${p.id}`} className="mono">
                  {p.number}
                </Link>{' '}
                <Badge tone={proposalTone(p.status)}>{PROPOSAL_STATUS_LABEL[p.status]}</Badge>
                {p.agreement_id && p.agreement_status ? (
                  <>
                    {' '}
                    <Link to={`/tools/proposals/agreements/${p.agreement_id}`} className="mono small">
                      {p.agreement_number}
                    </Link>{' '}
                    <Badge tone={agreementTone(p.agreement_status)}>{AGREEMENT_STATUS_LABEL[p.agreement_status]}</Badge>
                  </>
                ) : null}
              </span>
              <span className="small muted nowrap">
                {formatPaise(p.total)} · {formatDate(p.accepted_on ?? p.updated_at)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted">No proposals yet. Make one from an accepted or sent quote.</p>
      )}
    </section>
  );
}
