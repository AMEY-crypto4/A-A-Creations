// "Website audit" card on the lead page: latest score with a link to the report, and a button to check the
// lead's website now.
import { useApi } from '../../hooks.ts';
import { errorMessage, post } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { Link, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDateTime } from '../../format.ts';
import type { AuditList } from './auditTypes.ts';
import { ScoreBadge, usePoll } from './auditUi.tsx';

export function LeadAuditCard({ leadId, website }: { leadId: number; website: string }) {
  const { data, reload } = useApi<AuditList>(`/api/audits?lead=${leadId}&limit=1`);
  const last = data?.audits[0];
  usePoll(!!last && (last.status === 'queued' || last.status === 'running'), reload);

  const run = async () => {
    try {
      const res = await post<{ id: number }>('/api/audits', { url: website, lead_id: leadId });
      navigate(`/tools/audit/${res.id}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <section className="card" aria-labelledby="h-lead-audit">
      <h2 className="section-title" id="h-lead-audit">
        Website audit
      </h2>
      {last ? (
        <p className="small">
          {last.status === 'done' ? <ScoreBadge score={last.score} /> : <span className="muted">{last.status === 'failed' ? 'Could not check' : 'Checking…'}</span>}{' '}
          <Link to={`/tools/audit/${last.id}`}>Open report</Link> <span className="muted">· {formatDateTime(last.fetched_at ?? last.created_at)}</span>
        </p>
      ) : (
        <p className="small muted">{website ? 'Not checked yet.' : 'Add the website above to check it.'}</p>
      )}
      {website ? (
        <button type="button" className="btn small" onClick={() => void run()}>
          <Icon name="audit" /> {last ? 'Check again' : 'Audit website'}
        </button>
      ) : null}
    </section>
  );
}
