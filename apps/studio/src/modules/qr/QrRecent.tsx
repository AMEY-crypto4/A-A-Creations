// Recently saved QR codes (all, or the picked client's) with Regenerate and Delete.
import { del, errorMessage } from '../../api.ts';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Loading, TableWrap, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDateTime } from '../../format.ts';
import { QR_KIND_LABEL } from '../../../shared/qr.ts';
import type { QrFields, QrKind } from '../../../shared/qr.ts';
import type { QrOptions } from './qrExport.ts';

export interface SavedQr {
  id: number;
  client_id: number | null;
  client_name: string | null;
  brand_kit_id: number | null;
  kind: QrKind;
  label: string;
  fields: QrFields;
  options: QrOptions;
  updated_at: string;
}

export function QrRecent({ clientId, onLoad }: { clientId: string; onLoad: (q: SavedQr) => void }) {
  const { data, error, loading } = useApi<{ codes: SavedQr[] }>(`/api/qr-codes${clientId ? `?client=${clientId}` : ''}`);
  const [confirmUi, confirm] = useConfirm();

  async function remove(q: SavedQr) {
    if (!(await confirm({ title: 'Delete this saved QR code?', body: 'Printed copies keep working: the code itself does not depend on Studio.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await del(`/api/qr-codes/${q.id}`);
      toast('Deleted.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  return (
    <section className="card" aria-labelledby="qr-recent-title">
      <h2 id="qr-recent-title" className="section-title">{clientId ? 'Saved for this client' : 'Recently saved'}</h2>
      {loading ? <Loading /> : error ? <ErrorNotice error={error} /> : !data?.codes.length ? (
        <Empty title="Nothing saved yet">Save a QR code to make it again later with the same settings.</Empty>
      ) : (
        <TableWrap label="Saved QR codes">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Label</th>
                <th scope="col">Type</th>
                <th scope="col">Client</th>
                <th scope="col">Saved</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.codes.map((q) => (
                <tr key={q.id}>
                  <td>{q.label || <span className="muted">No label</span>}</td>
                  <td>
                    <Badge>{QR_KIND_LABEL[q.kind]}</Badge>
                  </td>
                  <td>{q.client_name ?? <span className="muted">None</span>}</td>
                  <td className="small">{formatDateTime(q.updated_at)}</td>
                  <td className="qr-row-actions">
                    <button type="button" className="btn small" onClick={() => onLoad(q)}>
                      <Icon name="refresh" /> Regenerate<span className="sr-only"> {q.label || QR_KIND_LABEL[q.kind]}</span>
                    </button>
                    <button type="button" className="btn small ghost" onClick={() => remove(q)} aria-label={`Delete ${q.label || QR_KIND_LABEL[q.kind]}`}>
                      <Icon name="trash" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      {confirmUi}
    </section>
  );
}
