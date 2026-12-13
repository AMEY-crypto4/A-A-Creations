// Printable compliance document (A4, print.css sheet): DPA, handover pack, pre-launch checklist or ISMS
// review sheet. Every value is rendered as text. Legal text carries the "template, not legal advice" notice.
import { useApi, useTabTitle } from '../../hooks.ts';
import { ErrorNotice, Link, Loading } from '../../components/ui.tsx';
import { BrandMark, Icon } from '../../components/Icon.tsx';
import { formatDate } from '../../format.ts';
import type { PageProps } from '../types.ts';
import type { ComplianceDoc } from './complianceTypes.ts';
import './compliance.css';

export function DocumentPrintPage({ params, query }: PageProps) {
  const kind = params.kind ?? '';
  const client = query.get('client');
  const { data, error, loading } = useApi<{ doc: ComplianceDoc }>(`/api/compliance/documents/${encodeURIComponent(kind)}${client ? `?client_id=${encodeURIComponent(client)}` : ''}`, { live: false });
  useTabTitle(data ? `${data.doc.title} (print)` : null);
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  const d = data.doc;
  return (
    <div className="print-page">
      <div className="print-toolbar no-print">
        <Link to="/tools/compliance?tab=documents" className="btn">
          <Icon name="left" /> Back to documents
        </Link>
        <button type="button" className="btn primary" onClick={() => window.print()}>
          <Icon name="print" /> Print / Save as PDF
        </button>
        <span className="small muted">{d.notice}</span>
      </div>
      <article className="sheet cc-doc" aria-label={d.title} data-testid="compliance-doc">
        <header className="sheet-head">
          <div className="sheet-brand">
            <BrandMark size={30} />
            <div>
              <div className="sheet-brand-name">{d.title}</div>
              <div className="sheet-tagline">{d.subtitle}</div>
            </div>
          </div>
          <div className="doc-meta">
            <dl>
              <dt>Date</dt>
              <dd>{formatDate(d.dated)}</dd>
            </dl>
          </div>
        </header>
        <p className="cc-doc-notice">{d.notice}</p>
        {d.parties.length ? (
          <section className="cc-doc-parties">
            {d.parties.map((p) => (
              <div key={p.role}>
                <div className="label">{p.role}</div>
                <div className="strong">{p.name}</div>
                {p.detail.map((x) => (
                  <div key={x} className="sheet-small">
                    {x}
                  </div>
                ))}
              </div>
            ))}
          </section>
        ) : null}
        {d.sections.map((s) => (
          <section key={s.heading} className="cc-doc-section">
            <h2>{s.heading}</h2>
            {s.paras?.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {s.items?.length ? (
              <ul>
                {s.items.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            ) : null}
            {s.checks?.length ? (
              <ul className="cc-doc-checks">
                {s.checks.map((x) => (
                  <li key={x}>
                    <span className="cc-box" aria-hidden="true" />
                    {x}
                  </li>
                ))}
              </ul>
            ) : null}
            {s.table ? (
              <table className="sheet-lines cc-doc-table">
                <thead>
                  <tr>
                    {s.table.head.map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.table.rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </section>
        ))}
        <section className="cc-signatures" aria-label="Signatures">
          {d.signatures.map((s) => (
            <div key={s.label} className="cc-sign">
              <div className="label">{s.label}</div>
              <div className="cc-sign-line" />
              <div className="sheet-small">Name: {s.name || '____________________'}</div>
              <div className="sheet-small">Date: ____________________</div>
            </div>
          ))}
        </section>
      </article>
    </div>
  );
}
