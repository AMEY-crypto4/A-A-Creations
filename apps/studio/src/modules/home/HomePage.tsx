// Home: what needs doing today. The Today list (follow-ups due, new leads to contact), money owed, pipeline counts, active projects, recent activity.
import { useApi, useCatalog } from '../../hooks.ts';
import { Empty, ErrorNotice, Link, Loading, PageHeader, Progress, Timeline } from '../../components/ui.tsx';
import { TodayList } from './TodayList.tsx';
import { DataRequestsCard } from './DataRequestsCard.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, formatPaise, plural } from '../../format.ts';
import { PROJECT_STATUS_LABEL, STAGE_LABEL } from '../../../shared/constants.ts';
import type { LeadStatus, PipelineStage, ProjectStatus } from '../../../shared/constants.ts';
import type { Activity } from '../../types.ts';
import { realOwnerName } from '../../messages.ts';

interface HomeData {
  today: string;
  followUps: Array<{ id: number; business_name: string; contact_name: string; phone: string; status: LeadStatus; follow_up_date: string }>;
  pipeline: Array<{ stage: PipelineStage; count: number }>;
  unpaid: { total: number; n: number; overdue: number };
  activeProjects: Array<{ id: number; name: string; status: ProjectStatus; due_date: string | null; client_name: string; tasks_total: number; tasks_done: number }>;
  recent: Activity[];
  openQuotes: { n: number; total: number };
  openLeads: number;
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function HomePage() {
  const { data, error, loading } = useApi<HomeData>('/api/home');
  const catalog = useCatalog();
  const owner = realOwnerName(catalog);

  return (
    <div className="page">
      <PageHeader
        eyebrow={data ? formatDate(data.today) : 'Today'}
        title={`${greeting()}${owner ? `, ${owner}` : ''}`}
        subtitle="Here is what needs you today."
        actions={
          <>
            <Link to="/leads/new" className="btn">
              <Icon name="plus" /> New lead
            </Link>
            <Link to="/quotes/new" className="btn">
              <Icon name="quotes" /> New quote
            </Link>
            <Link to="/leads/import" className="btn">
              <Icon name="upload" /> Import leads
            </Link>
          </>
        }
      />
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <>
          <section className="grid-cards stats" aria-label="Summary">
            <Link to="/leads" className="card stat-card">
              <div className="stat">
                <span className="stat-label">Open leads</span>
                <span className="stat-value">{data.openLeads}</span>
                <span className="small muted">{plural(data.followUps.length, 'follow-up')} due</span>
              </div>
            </Link>
            <Link to="/quotes" className="card stat-card">
              <div className="stat">
                <span className="stat-label">Open quotes</span>
                <span className="stat-value">{formatPaise(data.openQuotes.total)}</span>
                <span className="small muted">{plural(data.openQuotes.n, 'quote')} in draft or sent</span>
              </div>
            </Link>
            <Link to="/invoices" className="card stat-card">
              <div className="stat">
                <span className="stat-label">Waiting for payment</span>
                <span className="stat-value">{formatPaise(data.unpaid.total)}</span>
                <span className="small muted">
                  {plural(data.unpaid.n, 'invoice')}
                  {data.unpaid.overdue ? ` · ${data.unpaid.overdue} overdue` : ''}
                </span>
              </div>
            </Link>
            <Link to="/projects" className="card stat-card">
              <div className="stat">
                <span className="stat-label">Active projects</span>
                <span className="stat-value">{data.activeProjects.length}</span>
                <span className="small muted">planned, active or in review</span>
              </div>
            </Link>
          </section>

          <DataRequestsCard />
          <TodayList />

          <div className="grid-2 home-grid">
            <div className="stack">
              <section className="card" aria-labelledby="h-projects">
                <div className="card-head">
                  <h2 id="h-projects">Active projects</h2>
                  <Link to="/projects" className="small">
                    All projects
                  </Link>
                </div>
                {data.activeProjects.length ? (
                  <ul className="list-plain">
                    {data.activeProjects.map((p) => (
                      <li key={p.id}>
                        <div>
                          <Link to={`/projects/${p.id}`}>{p.name}</Link>
                          <div className="small muted">
                            {p.client_name} · {PROJECT_STATUS_LABEL[p.status]}
                            {p.due_date ? ` · due ${formatDate(p.due_date)}` : ''}
                          </div>
                        </div>
                        <div className="actions">
                          <span className="small muted num">
                            {p.tasks_done}/{p.tasks_total}
                          </span>
                          <Progress done={p.tasks_done} total={p.tasks_total} label={`${p.name} progress`} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty title="No active projects">Projects start from an accepted quote or a client page.</Empty>
                )}
              </section>
            </div>

            <div className="stack">
              <section className="card" aria-labelledby="h-pipe">
                <div className="card-head">
                  <h2 id="h-pipe">Pipeline</h2>
                  <Link to="/pipeline" className="small">
                    Open board
                  </Link>
                </div>
                <div className="pipeline-strip">
                  {data.pipeline.map((p) => (
                    <Link key={p.stage} to={`/clients?stage=${p.stage}`}>
                      <div className="n">{p.count}</div>
                      <div className="s">{STAGE_LABEL[p.stage]}</div>
                    </Link>
                  ))}
                </div>
              </section>
              <section className="card" aria-labelledby="h-recent">
                <div className="card-head">
                  <h2 id="h-recent">Recent activity</h2>
                </div>
                <Timeline items={data.recent} emptyText="Activity shows up here as you work." />
              </section>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
