// Site generator: every client website, newest first, with links to the client and project.
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, PageHeader, TableWrap } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDateTime } from '../../format.ts';
import type { PageProps } from '../types.ts';
import type { SiteSummary } from './model.ts';
import './sitegen.css';

export const TEMPLATE_LABEL: Record<string, string> = { jeweller: 'Jeweller', clinic: 'Clinic', shop: 'Shop', blank: 'Blank' };

export function SitesPage(_props: PageProps) {
  const { data, error, loading } = useApi<{ sites: SiteSummary[] }>('/api/sitegen/sites');
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Tools"
        title="Site generator"
        subtitle="One website per client project: fill in the details, preview it, then hand over a zip the client puts on their own Netlify account."
        actions={
          <Link to="/tools/sitegen/new" className="btn primary">
            <Icon name="plus" /> New website
          </Link>
        }
      />
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.sites.length ? (
        <Empty
          title="No websites yet"
          actions={
            <Link to="/tools/sitegen/new" className="btn primary">
              Start a website
            </Link>
          }
        >
          Pick a client and start from the jeweller, clinic or shop template. The client's name, phone and city are filled in for you.
        </Empty>
      ) : null}
      {data && data.sites.length ? (
        <TableWrap label="Client websites">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Website</th>
                <th scope="col">Client</th>
                <th scope="col">Project</th>
                <th scope="col">Template</th>
                <th scope="col">Version</th>
                <th scope="col">Last saved</th>
              </tr>
            </thead>
            <tbody>
              {data.sites.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link to={`/tools/sitegen/${s.id}`}>{s.name}</Link>
                  </td>
                  <td>
                    <Link to={`/clients/${s.client_id}`}>{s.client_name}</Link>
                  </td>
                  <td>{s.project_id ? <Link to={`/projects/${s.project_id}`}>{s.project_name ?? 'Project'}</Link> : <span className="muted">Not linked</span>}</td>
                  <td>
                    <Badge>{TEMPLATE_LABEL[s.template] ?? s.template}</Badge>
                  </td>
                  <td className="num">v{s.version}</td>
                  <td className="nowrap">{formatDateTime(s.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </div>
  );
}
