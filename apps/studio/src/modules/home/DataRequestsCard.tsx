// Open data requests from the website (access, correction, erasure, withdraw consent, nominate, grievance).
// Shown on Home only while some are open, so none is missed before wave 2's compliance centre lands.
import { useApi } from '../../hooks.ts';
import { Badge } from '../../components/ui.tsx';
import { formatDate, plural } from '../../format.ts';

interface DataRequestRow {
  id: number;
  request_type: string;
  label: string;
  received_at: string;
  name: string;
  status: string;
}

export function DataRequestsCard() {
  const { data } = useApi<{ requests: DataRequestRow[]; open: number }>('/api/data-requests?status=open');
  if (!data || !data.requests.length) return null;
  return (
    <section className="card today" aria-labelledby="h-dsr">
      <div className="card-head">
        <h2 id="h-dsr">Data requests to answer</h2>
        <Badge tone="red">{plural(data.open, 'open request')}</Badge>
      </div>
      <p className="small muted">
        Sent through the website's data-request form. Reply to each person within the times on your Grievance page. Withdrawals of marketing consent are already applied
        to matching leads and clients.
      </p>
      <ul className="list-plain" aria-label="Open data requests">
        {data.requests.slice(0, 10).map((r) => (
          <li key={r.id}>
            <span>
              <Badge tone="ink">{r.label}</Badge> {r.name || 'No name given'}
            </span>
            <span className="small muted nowrap">received {formatDate(r.received_at.slice(0, 10))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
