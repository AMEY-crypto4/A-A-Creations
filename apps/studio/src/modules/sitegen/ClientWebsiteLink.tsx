// Small "Website" link for the client detail page: opens the client's site, or starts a new one.
import { useApi } from '../../hooks.ts';
import { Icon } from '../../components/Icon.tsx';
import { Link } from '../../components/ui.tsx';
import type { SiteSummary } from './model.ts';

export function ClientWebsiteLink({ clientId }: { clientId: number }) {
  const { data } = useApi<{ sites: SiteSummary[] }>(`/api/sitegen/sites?client=${clientId}`);
  const site = data?.sites[0];
  return site ? (
    <Link to={`/tools/sitegen/${site.id}`} className="btn" ariaLabel={`Website: ${site.name}`}>
      <Icon name="sitegen" /> Website
    </Link>
  ) : (
    <Link to={`/tools/sitegen/new?client=${clientId}`} className="btn">
      <Icon name="sitegen" /> New website
    </Link>
  );
}
