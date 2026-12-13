// Breach log: record an incident the moment you become aware (the clocks start then), see open incidents with
// their live notice clocks, open one to tick notices, copy templates A to D and close with lessons.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, Notice, TableWrap, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { post } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { formatDateTime } from '../../format.ts';
import { DPDP_IN_FORCE_LABEL } from '../../../shared/compliance.ts';
import type { Breach } from './complianceTypes.ts';
import { BreachForm, breachBody, emptyBreach } from './BreachForm.tsx';
import { Countdown } from './Countdown.tsx';

export function BreachesSection() {
  const [adding, setAdding] = useState(false);
  const { data, error, loading } = useApi<{ now: string; breaches: Breach[] }>('/api/compliance/breaches');
  return (
    <div className="stack" data-testid="compliance-breaches">
      <Notice title="Clocks start when you become aware">
        CERT-In: 6 hours (in force today). Data Protection Board: first report without delay and a detailed report within 72 hours, and affected people told without delay (
        {DPDP_IN_FORCE_LABEL}). When A&A runs a client's site or data: tell the client within 24 hours (A&A's DPA). Full steps: docs/INCIDENT-RESPONSE.md.
      </Notice>
      <div className="toolbar">
        <span className="grow" />
        <button type="button" className="btn primary" onClick={() => setAdding((v) => !v)} aria-expanded={adding} data-testid="breach-new">
          <Icon name="plus" /> Record an incident
        </button>
      </div>
      {adding ? (
        <section className="card" aria-labelledby="h-new-breach">
          <h2 className="section-title" id="h-new-breach">
            Record an incident
          </h2>
          <BreachForm
            initial={emptyBreach()}
            submitLabel="Record incident and start the clocks"
            onCancel={() => setAdding(false)}
            onSubmit={async (v) => {
              const res = await post<{ breach: Breach }>('/api/compliance/breaches', breachBody(v));
              toast(`Incident #${res.breach.id} recorded.`);
              navigate(`/tools/compliance/breaches/${res.breach.id}`);
            }}
          />
        </section>
      ) : null}
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.breaches.length ? <Empty title="No incidents recorded">Near-misses are worth recording too: they feed the quarterly review.</Empty> : null}
      {data && data.breaches.length ? (
        <TableWrap label="Incidents">
          <table className="data" data-testid="breach-table">
            <thead>
              <tr>
                <th scope="col">Incident</th>
                <th scope="col">Became aware</th>
                <th scope="col">Status</th>
                <th scope="col">Notices</th>
              </tr>
            </thead>
            <tbody>
              {data.breaches.map((b) => (
                <tr key={b.id}>
                  <td>
                    <Link to={`/tools/compliance/breaches/${b.id}`}>
                      #{b.id} {b.title}
                    </Link>
                    {b.client_name ? <div className="small muted">Client: {b.client_name}</div> : null}
                  </td>
                  <td className="nowrap">{formatDateTime(b.aware_at)}</td>
                  <td>{b.status === 'open' ? <Badge tone="red">Open</Badge> : <Badge tone="green">Closed</Badge>}</td>
                  <td>
                    {b.status === 'open' ? (
                      <ul className="cc-clock-list">
                        {b.clocks
                          .filter((c) => c.applies)
                          .map((c) => (
                            <li key={c.kind}>
                              <span className="small">{c.label}</span> <Countdown clock={c} />
                            </li>
                          ))}
                      </ul>
                    ) : (
                      <span className="small muted">Closed {formatDateTime(b.closed_at)}</span>
                    )}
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
