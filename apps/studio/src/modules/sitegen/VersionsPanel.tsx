// The last 20 saved versions. Restoring saves the old spec as a new version, so nothing is ever lost.
import { errorMessage, post } from '../../api.ts';
import { TableWrap, toast, useConfirm } from '../../components/ui.tsx';
import { kb } from './model.ts';
import type { VersionInfo } from './model.ts';

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function VersionsPanel({ siteId, current, versions, dirty, onRestored }: { siteId: number; current: number; versions: VersionInfo[]; dirty: boolean; onRestored: () => void }) {
  const [dialog, confirm] = useConfirm();

  const restore = async (v: VersionInfo) => {
    const ok = await confirm({
      title: `Restore version ${v.version}?`,
      body: dirty ? 'Your unsaved changes will be lost. The current saved version stays in the history.' : 'It is saved as a new version; the current one stays in the history.',
      confirmLabel: 'Restore'
    });
    if (!ok) return;
    try {
      const res = await post<{ restored: boolean }>(`/api/sitegen/sites/${siteId}/versions/${v.id}/restore`);
      toast(res.restored ? `Version ${v.version} restored.` : 'That version is the same as the current one.');
      onRestored();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <section className="card" aria-labelledby="sg-h-versions">
      {dialog}
      <h2 id="sg-h-versions" className="sg-card-title">History</h2>
      <p className="small muted">The last 20 saves are kept.</p>
      <TableWrap label="Saved versions">
        <table>
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">Saved</th>
              <th scope="col">Note</th>
              <th scope="col" className="num">Size</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr key={v.id}>
                <td>
                  v{v.version}
                  {v.version === current ? <span className="muted small"> (current)</span> : null}
                </td>
                <td className="nowrap">{when(v.created_at)}</td>
                <td>{v.note}</td>
                <td className="num">{kb(v.bytes)}</td>
                <td>
                  {v.version !== current ? (
                    <button type="button" className="btn small" onClick={() => void restore(v)}>
                      Restore<span className="sr-only"> version {v.version}</span>
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </section>
  );
}
