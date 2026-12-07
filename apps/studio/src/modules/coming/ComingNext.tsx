// Placeholder page for tools that arrive in wave 2. Each placeholder is one registry entry; wave 2 swaps
// comingNext({...}) for a real module with the same id and route.
import type { StudioModule } from '../types.ts';
import type { IconName } from '../../components/Icon.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader, Link } from '../../components/ui.tsx';

interface ComingInfo {
  id: string;
  title: string;
  icon: IconName;
  route: string;
  description: string;
}

export function comingNext(info: ComingInfo): StudioModule {
  function ComingNextPage() {
    return (
      <div className="page">
        <PageHeader eyebrow="Tools" title={info.title} subtitle={info.description} />
        <div className="empty coming">
          <Icon name={info.icon} size={30} strokeWidth={1.5} />
          <h2>Coming next</h2>
          <p>This tool is planned for the next build. Everything it needs (clients, the business profile and the price list) is already here.</p>
          <div className="actions">
            <Link to="/" className="btn">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }
  return { ...info, group: 'Tools', component: ComingNextPage, status: 'coming' };
}
