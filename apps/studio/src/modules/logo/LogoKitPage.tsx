// A saved brand kit: the same workspace, loaded from the kit's settings, with delete.
import { del } from '../../api.ts';
import { useApi, useTabTitle } from '../../hooks.ts';
import { navigate } from '../../nav.ts';
import { ErrorNotice, Link, Loading, PageHeader, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import type { LogoSettings } from '../../../shared/logo/types.ts';
import type { PageProps } from '../types.ts';
import { LogoStudio } from './LogoStudio.tsx';
import { useFontSet } from './useFontSet.ts';
import './logo.css';

interface Kit {
  id: number;
  client_id: number | null;
  client_name: string | null;
  name: string;
  settings: LogoSettings;
  updated_at: string;
}

export function LogoKitPage({ params }: PageProps) {
  const { set, error: fontError } = useFontSet();
  const { data, error, loading } = useApi<{ kit: Kit }>(`/api/brand-kits/${params.id}`, { live: false });
  const [confirmUi, confirm] = useConfirm();
  const kit = data?.kit;
  useTabTitle(kit ? `${kit.name} logo` : 'Brand kit');

  async function remove() {
    if (!kit) return;
    const ok = await confirm({ title: 'Delete this brand kit?', body: 'The saved logo and settings are removed from Studio. Files you already downloaded are not affected.', confirmLabel: 'Delete kit', danger: true });
    if (!ok) return;
    await del(`/api/brand-kits/${kit.id}`);
    toast('Brand kit deleted.');
    navigate('/tools/logo');
  }

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Logo & brand kit"
        title={kit?.name ?? 'Brand kit'}
        subtitle={kit ? (kit.client_id ? <Link to={`/clients/${kit.client_id}`}>{kit.client_name}</Link> : 'Not linked to a client') : undefined}
        actions={
          <>
            <Link to="/tools/logo" className="btn ghost">
              <Icon name="left" /> All kits
            </Link>
            {kit ? (
              <button type="button" className="btn danger" onClick={remove}>
                <Icon name="trash" /> Delete
              </button>
            ) : null}
          </>
        }
      />
      {error ? <ErrorNotice error={error} /> : fontError ? <ErrorNotice error={fontError} /> : loading || !set || !kit ? <Loading /> : <LogoStudio key={kit.id} set={set} initial={kit.settings} kit={kit} />}
      {confirmUi}
    </div>
  );
}
