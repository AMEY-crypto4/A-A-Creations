// One audit report: score, the five groups, problems first with "what this costs you" and "how we'd fix it",
// a ready WhatsApp message with the top three problems, the print/PDF view and "mark audit sent".
import { useCatalog, useApi, useTabTitle } from '../../hooks.ts';
import { errorMessage, post } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { ErrorNotice, Link, Loading, Notice, PageHeader, WhatsAppButton, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { LogContactButton } from '../../components/LogContact.tsx';
import { formatDateTime } from '../../format.ts';
import type { PageProps } from '../types.ts';
import type { AuditReport } from './auditTypes.ts';
import { auditMessage, siteName } from './auditTypes.ts';
import { ScoreBadge, usePoll } from './auditUi.tsx';
import { GroupSummary, FindingList } from './Findings.tsx';
import './audit.css';

export function AuditReportPage({ params }: PageProps) {
  const id = params.id ?? '';
  const catalog = useCatalog();
  const { data, error, loading, reload } = useApi<AuditReport>(`/api/audits/${encodeURIComponent(id)}`);
  const pending = !!data && (data.audit.status === 'queued' || data.audit.status === 'running');
  usePoll(pending, reload);
  useTabTitle(data ? `Audit: ${siteName(data.audit.final_url || data.audit.url)}` : null);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Audit not found.'} /></div>;
  const a = data.audit;
  const lead = data.lead;
  const site = siteName(a.final_url || a.url);
  const message = auditMessage(catalog, data);
  const blocked = !!lead?.do_not_contact;

  const again = async () => {
    try {
      const res = await post<{ id: number }>('/api/audits', { url: a.url, lead_id: a.lead_id });
      navigate(`/tools/audit/${res.id}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const markSent = async () => {
    try {
      await post(`/api/audits/${a.id}/sent`);
      toast('Logged on the lead: audit report sent.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast('Message copied.');
    } catch {
      toast('Could not copy. Select the text and copy it by hand.', 'error');
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Website audit"
        title={site}
        badge={a.status === 'done' ? <ScoreBadge score={a.score} /> : null}
        subtitle={
          <>
            {lead ? (
              <>
                For <Link to={`/leads/${lead.id}`}>{lead.business_name}</Link> ·{' '}
              </>
            ) : null}
            {a.fetched_at ? `Checked ${formatDateTime(a.fetched_at)}` : `Queued ${formatDateTime(a.created_at)}`}
          </>
        }
        actions={
          <>
            {a.status === 'done' && a.score !== null ? (
              <Link to={`/tools/audit/${a.id}/print`} className="btn">
                <Icon name="print" /> Print / PDF
              </Link>
            ) : null}
            <button type="button" className="btn" onClick={() => void again()} disabled={pending}>
              <Icon name="refresh" /> Check again
            </button>
          </>
        }
      />
      {pending ? (
        <Notice title={a.status === 'running' ? 'Checking the website…' : 'Waiting in the queue…'}>This usually takes under 20 seconds. You can leave this page; the result is saved.</Notice>
      ) : null}
      {a.error ? <Notice tone={a.score === null ? 'warn' : 'error'} title={a.score === null ? 'This website was not checked' : 'The website has a serious problem'}>{a.error}</Notice> : null}
      {a.status === 'done' && a.findings.length ? (
        <div className="grid-2">
          <div className="stack">
            <GroupSummary findings={a.findings} score={a.score} />
            <FindingList findings={a.findings} />
          </div>
          <div className="stack">
            <section className="card" aria-labelledby="h-msg">
              <h2 className="section-title" id="h-msg">
                WhatsApp message
              </h2>
              <p className="audit-message" data-testid="audit-message">
                {message}
              </p>
              <p className="small muted">Edit it in WhatsApp before you send it. Then mark the audit sent and log the contact on the lead.</p>
              <div className="actions">
                {lead ? <WhatsAppButton phone={lead.phone} message={message} blocked={blocked} /> : null}
                <button type="button" className="btn" onClick={() => void copy()}>
                  Copy text
                </button>
                {lead && !blocked ? (
                  <button type="button" className="btn" onClick={() => void markSent()}>
                    <Icon name="check" /> Mark audit sent
                  </button>
                ) : null}
                {lead && !blocked ? (
                  <LogContactButton
                    subject={{
                      type: 'lead',
                      id: lead.id,
                      name: lead.business_name,
                      status: lead.status,
                      first_contacted_on: lead.first_contacted_on,
                      whatsapp_opt_in_at: lead.whatsapp_opt_in_at,
                      do_not_contact: lead.do_not_contact,
                      contact_count: lead.contact_count,
                      marketing_withdrawn_at: lead.marketing_withdrawn_at
                    }}
                  />
                ) : null}
              </div>
              {lead && !lead.phone ? <p className="small muted">Add a phone number on the lead to open WhatsApp from here.</p> : null}
            </section>
            <section className="card small muted">
              Measured once from this PC: speed figures are a rough guide. Only the public home page, robots.txt, sitemap and favicon were read. Address checked: {a.url}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
