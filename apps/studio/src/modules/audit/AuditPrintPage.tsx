// Printable A4 audit report (browser Print → Save as PDF), in the same sheet layout as quotes and invoices.
import { useCatalog, useApi, useTabTitle } from '../../hooks.ts';
import { ErrorNotice, Link, Loading } from '../../components/ui.tsx';
import { BrandMark, Icon } from '../../components/Icon.tsx';
import { formatDateTime } from '../../format.ts';
import { realOwnerName } from '../../messages.ts';
import { topProblems } from '../../../shared/finder.ts';
import type { PageProps } from '../types.ts';
import type { AuditReport } from './auditTypes.ts';
import { siteName } from './auditTypes.ts';
import { FindingList, GroupSummary } from './Findings.tsx';
import './audit.css';

export function AuditPrintPage({ params }: PageProps) {
  const id = params.id ?? '';
  const catalog = useCatalog();
  const { data, error, loading } = useApi<AuditReport>(`/api/audits/${encodeURIComponent(id)}`);
  useTabTitle(data ? `Audit ${siteName(data.audit.final_url || data.audit.url)} (print)` : null);
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Audit not found.'} /></div>;
  const a = data.audit;
  const site = siteName(a.final_url || a.url);
  const owner = realOwnerName(catalog);
  const brand = catalog?.business.brandName ?? 'A&A Creations';
  const top = topProblems(a.findings);

  return (
    <div className="print-page">
      <div className="print-toolbar no-print">
        <Link to={`/tools/audit/${a.id}`} className="btn">
          <Icon name="left" /> Back to the report
        </Link>
        <button type="button" className="btn primary" onClick={() => window.print()}>
          <Icon name="print" /> Print / Save as PDF
        </button>
        <span className="small muted">Tip: choose "Save as PDF", A4, margins "Default", and send the PDF on WhatsApp.</span>
      </div>
      <article className="sheet audit-sheet" aria-label={`Website audit for ${site}`}>
        <header className="sheet-head">
          <div className="seller">
            <div className="sheet-brand">
              <BrandMark size={30} />
              <div>
                <div className="sheet-brand-name">{brand}</div>
                <div className="sheet-tagline">Website check</div>
              </div>
            </div>
            <div className="sheet-small">
              {owner ? <div>Prepared by {owner}</div> : null}
              {catalog?.business.whatsapp ? <div>WhatsApp {catalog.business.whatsapp}</div> : null}
            </div>
          </div>
          <div className="doc-meta">
            <div className="doc-title">Website audit</div>
            <dl>
              <dt>Website</dt>
              <dd className="mono">{site}</dd>
              {data.lead ? (
                <>
                  <dt>For</dt>
                  <dd>{data.lead.business_name}</dd>
                </>
              ) : null}
              <dt>Checked</dt>
              <dd>{formatDateTime(a.fetched_at ?? a.created_at)}</dd>
            </dl>
          </div>
        </header>
        {a.score === null ? (
          <p>This website was not checked: {a.error}</p>
        ) : (
          <>
            <GroupSummary findings={a.findings} score={a.score} />
            {top.length ? (
              <section className="audit-print-group">
                <h2 className="audit-print-h">The three things to fix first</h2>
                <ol className="audit-top">
                  {top.map((f) => (
                    <li key={f.id}>
                      <strong>{f.title}.</strong> {f.cost}
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            <FindingList findings={a.findings} print />
          </>
        )}
        <footer className="audit-print-foot">
          Checked once from the public home page (plus robots.txt and sitemap), as a polite robot that respects robots.txt. Speed figures are a single measurement and a rough guide. Score: 0 to 100, higher is better.
        </footer>
      </article>
    </div>
  );
}
