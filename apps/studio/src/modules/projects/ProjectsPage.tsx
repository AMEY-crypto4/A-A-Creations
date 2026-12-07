// Project list with progress from checklist tasks.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, PageHeader, Progress, SelectField, TableWrap } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { dueLabel } from '../../format.ts';
import { PROJECT_STATUSES, PROJECT_STATUS_LABEL, PROJECT_TYPE_LABEL } from '../../../shared/constants.ts';
import type { ProjectStatus } from '../../../shared/constants.ts';
import type { Project } from '../../types.ts';
import type { PageProps } from '../types.ts';

export function projectTone(s: ProjectStatus): 'blue' | 'green' | 'red' | 'amber' | 'plain' {
  return s === 'active' ? 'blue' : s === 'done' ? 'green' : s === 'review' ? 'amber' : s === 'cancelled' ? 'red' : 'plain';
}

export function ProjectsPage({ query }: PageProps) {
  const [status, setStatus] = useState(query.get('status') ?? 'open');
  const { data, error, loading } = useApi<{ projects: Project[]; today: string }>(`/api/projects${status ? `?status=${status}` : ''}`);
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Work"
        title="Projects"
        subtitle="Delivery work per client, with checklists for the build, pre-launch (DPDP) and handover."
        actions={
          <Link to="/projects/new" className="btn primary">
            <Icon name="plus" /> New project
          </Link>
        }
      />
      <div className="toolbar">
        <SelectField
          label="Status"
          value={status}
          onChange={setStatus}
          options={[{ value: 'open', label: 'Open' }, { value: '', label: 'All' }, ...PROJECT_STATUSES.map((s) => ({ value: s, label: PROJECT_STATUS_LABEL[s] }))]}
        />
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.projects.length ? (
        <Empty
          title="No projects here"
          actions={
            <Link to="/projects/new" className="btn primary">
              Start a project
            </Link>
          }
        >
          Start one from an accepted quote, or add one for a client.
        </Empty>
      ) : null}
      {data && data.projects.length ? (
        <TableWrap label="Projects">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">Client</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col">Due</th>
                <th scope="col">Progress</th>
              </tr>
            </thead>
            <tbody>
              {data.projects.map((p) => {
                const due = p.status === 'done' || p.status === 'cancelled' ? null : dueLabel(p.due_date, data.today);
                return (
                  <tr key={p.id}>
                    <td>
                      <Link to={`/projects/${p.id}`}>{p.name}</Link>
                    </td>
                    <td>
                      <Link to={`/clients/${p.client_id}`}>{p.client_name}</Link>
                    </td>
                    <td>{PROJECT_TYPE_LABEL[p.type]}</td>
                    <td>
                      <Badge tone={projectTone(p.status)}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                    </td>
                    <td className="nowrap">{due && (due.tone === 'red' || due.tone === 'amber') ? <Badge tone={due.tone}>{due.text}</Badge> : due?.text}</td>
                    <td>
                      <div className="actions">
                        <Progress done={p.tasks_done ?? 0} total={p.tasks_total ?? 0} label={`${p.name} progress`} />
                        <span className="small muted num">
                          {p.tasks_done ?? 0}/{p.tasks_total ?? 0}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </div>
  );
}
