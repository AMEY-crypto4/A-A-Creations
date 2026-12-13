// Catalogue CSV: download the template or the current catalogue, pick a CSV, see every row error, then
// replace or append the items. Parsing happens on the server with @aa/sitegen's parseCatalogueCsv.
import { useId, useState } from 'react';
import type { ChangeEvent } from 'react';
import { download, errorMessage, post } from '../../api.ts';
import { Icon } from '../../components/Icon.tsx';
import { Notice, toast } from '../../components/ui.tsx';
import type { Item } from './model.ts';

interface Parsed {
  items: Item[];
  errors: string[];
  missingImages: string[];
  fileName: string;
}

export function CsvImport({ siteId, industry, slug, onImport }: { siteId: number; industry: string; slug: string; onImport: (items: Item[], mode: 'replace' | 'append') => void }) {
  const id = useId();
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setParsed(null);
    if (file.size > 2 * 1024 * 1024) {
      setError('That CSV is over 2 MB. Split it or remove empty columns.');
      return;
    }
    setBusy(true);
    try {
      const csv = await file.text();
      const res = await post<Omit<Parsed, 'fileName'>>(`/api/sitegen/sites/${siteId}/catalogue/parse`, { csv });
      setParsed({ ...res, fileName: file.name });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const apply = (mode: 'replace' | 'append') => {
    if (!parsed) return;
    onImport(parsed.items, mode);
    toast(`${parsed.items.length} item(s) ${mode === 'replace' ? 'imported' : 'added'}. Save to keep them.`);
    setParsed(null);
  };

  return (
    <div className="sg-csv">
      <div className="actions">
        <input id={id} type="file" className="sr-only" accept=".csv,text/csv" onChange={(e) => void onPick(e)} disabled={busy} data-testid="csv-file" />
        <label htmlFor={id} className="btn small">
          <Icon name="upload" /> {busy ? 'Reading…' : 'Import CSV'}
        </label>
        <button type="button" className="btn small" onClick={() => void download('GET', `/api/sitegen/sites/${siteId}/catalogue.csv`, undefined, `${slug || 'catalogue'}-catalogue.csv`).catch((err: unknown) => toast(errorMessage(err), 'error'))}>
          <Icon name="download" /> Export CSV
        </button>
        <button
          type="button"
          className="btn small ghost"
          onClick={() => void download('GET', `/api/sitegen/csv-template?industry=${encodeURIComponent(industry)}`, undefined, 'catalogue-template.csv').catch((err: unknown) => toast(errorMessage(err), 'error'))}
        >
          <Icon name="download" /> Blank template
        </button>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {parsed ? (
        <div className="sg-csv-result" data-testid="csv-result">
          <Notice tone={parsed.errors.length ? 'warn' : 'ok'} title={`${parsed.fileName}: ${parsed.items.length} item(s) ready${parsed.errors.length ? `, ${parsed.errors.length} row(s) skipped` : ''}`}>
            {parsed.errors.length ? (
              <ul className="sg-errors">
                {parsed.errors.slice(0, 30).map((er) => (
                  <li key={er}>{er}</li>
                ))}
                {parsed.errors.length > 30 ? <li>…and {parsed.errors.length - 30} more.</li> : null}
              </ul>
            ) : (
              'No problems found.'
            )}
            {parsed.missingImages.length ? (
              <p className="small">
                Photos not uploaded yet (placeholders until you upload them): {parsed.missingImages.slice(0, 8).join(', ')}
                {parsed.missingImages.length > 8 ? '…' : ''}
              </p>
            ) : null}
          </Notice>
          <div className="actions">
            <button type="button" className="btn primary small" disabled={!parsed.items.length} onClick={() => apply('replace')}>
              Replace all items
            </button>
            <button type="button" className="btn small" disabled={!parsed.items.length} onClick={() => apply('append')}>
              Add to current items
            </button>
            <button type="button" className="btn ghost small" onClick={() => setParsed(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
