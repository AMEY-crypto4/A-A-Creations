// One proposal: status (draft → sent → accepted with the date / declined), versions (a sent version is never
// changed; saving makes the next one), the price snapshot, the accept link for WhatsApp, the service
// agreement, and the editor for the current version.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useSeed, useTab, useTabTitle } from '../../hooks.ts';
import { Badge, ErrorNotice, Link, Loading, Notice, PageHeader, SelectField, TextField, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { del, errorMessage, fieldErrors, post, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { formatDate, formatDateTime, formatPaise, todayIso } from '../../format.ts';
import { AGREEMENT_STATUS_LABEL, PROPOSAL_STATUS_LABEL } from '../../../shared/proposals.ts';
import type { ProposalStatus } from '../../../shared/proposals.ts';
import type { PageProps } from '../types.ts';
import type { AgreementView, ProposalDetail } from './proposalTypes.ts';
import { ProposalEditor, fromEditor, toEditor } from './ProposalEditor.tsx';
import type { EditorValues } from './ProposalEditor.tsx';
import { PriceSummary } from './PriceSummary.tsx';
import { agreementTone, proposalTone } from './ProposalsPage.tsx';
import './proposals.css';

const ACTION: Record<ProposalStatus, string> = { draft: 'Back to draft', sent: 'Mark sent', accepted: 'Mark accepted', declined: 'Mark declined' };

export function ProposalDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const tab = useTab();
  const [viewVersion, setViewVersion] = useState('');
  const { data, error, loading } = useApi<ProposalDetail>(`/api/proposals/${encodeURIComponent(id)}${viewVersion ? `?version=${viewVersion}` : ''}`);
  const [values, setValues] = useState<EditorValues | null>(null);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [actionError, setActionError] = useState('');
  const [acceptOn, setAcceptOn] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();
  useTabTitle(data ? `${data.proposal.number}` : null);
  useSeed(data, data ? `${data.version.version}:${data.version.updated_at}:${data.proposal.status}` : null, (d) => {
    setValues(toEditor(d.input));
    setDirty(false);
  });
  useEffect(() => {
    tab.setDirty(dirty);
  }, [dirty, tab.setDirty]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Not found.'} /></div>;
  if (!values) return <div className="page"><Loading /></div>;
  const p = data.proposal;
  const editable = data.version.current && p.status !== 'accepted';
  const pdf = `/tools/proposals/${p.id}/print${data.version.current ? '' : `?version=${data.version.version}`}`;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await put<{ version: number }>(`/api/proposals/${p.id}`, fromEditor(values));
      setDirty(false);
      setErrors({});
      setActionError('');
      toast(res.version === data.version.version ? 'Proposal saved.' : `Saved as version ${res.version}.`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const setStatus = async (status: ProposalStatus) => {
    if (status === 'sent' && !(await confirm({ title: `Mark version ${p.current_version} as sent?`, body: 'A sent version is never changed. Later edits are saved as a new version.', confirmLabel: 'Mark sent' }))) return;
    try {
      await post(`/api/proposals/${p.id}/status`, { status, accepted_on: status === 'accepted' ? acceptOn : null });
      toast(`Proposal marked ${PROPOSAL_STATUS_LABEL[status].toLowerCase()}.`);
      setActionError('');
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };
  const agreement = async () => {
    if (p.agreement) return navigate(`/tools/proposals/agreements/${p.agreement.id}`);
    try {
      const res = await post<AgreementView>(`/api/proposals/${p.id}/agreement`);
      navigate(`/tools/proposals/agreements/${res.agreement.id}`);
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };
  const remove = async () => {
    if (!(await confirm({ title: `Delete ${p.number}?`, body: 'Only a draft that was never sent can be deleted. The number is not reused.', confirmLabel: 'Delete draft', danger: true }))) return;
    try {
      await del(`/api/proposals/${p.id}`);
      tab.setDirty(false);
      toast(`Draft ${p.number} deleted.`);
      navigate('/tools/proposals', { replace: true });
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };
  const copyLink = async () => {
    if (!data.acceptLink) return;
    try {
      await navigator.clipboard.writeText(data.acceptLink.url);
      toast('Accept link copied.');
    } catch {
      toast('Copy failed: select the link and copy it by hand.', 'error');
    }
  };

  return (
    <form className="page wide" onSubmit={save} noValidate data-testid="proposal-detail">
      <PageHeader
        eyebrow={`Proposal · ${data.client.business_name}`}
        title={p.number}
        badge={<Badge tone={proposalTone(p.status)}>{PROPOSAL_STATUS_LABEL[p.status]}</Badge>}
        subtitle={
          <>
            For <Link to={`/clients/${data.client.id}`}>{data.client.business_name}</Link>
            {data.quote ? (
              <>
                {' '}
                · priced from <Link to={`/quotes/${data.quote.id}`}>{data.quote.number}</Link>
              </>
            ) : null}{' '}
            · version {data.version.version} of {data.versions.length}
            {p.accepted_on ? ` · accepted ${formatDate(p.accepted_on)} (version ${p.accepted_version})` : ''}
          </>
        }
        actions={
          <>
            <Link to={pdf} className="btn">
              <Icon name="print" /> Print / PDF
            </Link>
            <button type="button" className="btn" onClick={() => void agreement()} disabled={p.status === 'declined'} data-testid="proposal-agreement">
              <Icon name="proposals" /> {p.agreement ? `Agreement ${p.agreement.number}` : 'Make agreement'}
            </button>
            {editable ? (
              <button type="submit" className="btn primary" disabled={busy || !dirty} data-testid="proposal-save">
                {data.saveMakesNewVersion ? `Save as version ${p.current_version + 1}` : 'Save'}
              </button>
            ) : null}
          </>
        }
      />

      <section className="card status-card" aria-label="Proposal status">
        <div className="actions">
          <span className="small muted">{data.transitions.length ? 'Next step:' : 'No further steps: the agreement is accepted.'}</span>
          {data.transitions.map((s) => (
            <button key={s} type="button" className={`btn small ${s === 'accepted' || (s === 'sent' && p.status === 'draft') ? 'primary' : ''}`} disabled={dirty || !data.version.current} onClick={() => void setStatus(s)} data-testid={`proposal-status-${s}`}>
              {ACTION[s]}
            </button>
          ))}
          {data.transitions.includes('accepted') ? <TextField label="Accepted on" type="date" value={acceptOn} onChange={setAcceptOn} max={todayIso()} className="pp-accept-date" /> : null}
          {dirty ? <span className="small muted">Save your changes first.</span> : null}
          {p.status === 'draft' && !data.versions.some((v) => v.sent_at) ? (
            <button type="button" className="btn small danger" onClick={() => void remove()}>
              <Icon name="trash" /> Delete draft
            </button>
          ) : null}
        </div>
        {p.agreement ? (
          <p className="small">
            Agreement <Link to={`/tools/proposals/agreements/${p.agreement.id}`}>{p.agreement.number}</Link> <Badge tone={agreementTone(p.agreement.status)}>{AGREEMENT_STATUS_LABEL[p.agreement.status]}</Badge>
          </p>
        ) : null}
      </section>
      <ErrorNotice error={actionError} />

      <div className="grid-2">
        <div className="stack">
          {!data.version.current ? (
            <Notice title={`Viewing version ${data.version.version} (read-only)`}>
              Sent {formatDateTime(data.version.sent_at)}. Switch to the current version to edit.
            </Notice>
          ) : null}
          {p.status === 'accepted' ? <Notice tone="ok" title="Accepted">This proposal can no longer change. Move it back to draft only if its agreement is not accepted.</Notice> : null}
          <ProposalEditor
            values={values}
            set={(next) => {
              setValues(next);
              setDirty(true);
            }}
            carePlans={data.carePlans}
            hasQuote={data.content.price.source === 'quote'}
            errors={errors}
            readOnly={!editable}
          />
        </div>
        <div className="stack">
          <PriceSummary price={data.content.price} note={data.quote?.changed && editable ? `Quote ${data.quote.number} now totals ${formatPaise(data.quote.total)}. Save to update this version's price.` : undefined} />
          <section className="card" aria-labelledby="h-pp-versions">
            <h2 className="section-title" id="h-pp-versions">
              Versions
            </h2>
            <SelectField
              label="Show version"
              value={viewVersion || String(p.current_version)}
              onChange={(v) => setViewVersion(v === String(p.current_version) ? '' : v)}
              options={data.versions.map((v) => ({ value: String(v.version), label: `Version ${v.version} · ${formatPaise(v.total)} · ${v.sent_at ? `sent ${formatDate(v.sent_at)}` : 'not sent'}` }))}
            />
          </section>
          <section className="card" aria-labelledby="h-pp-accept">
            <h2 className="section-title" id="h-pp-accept">
              Accept on WhatsApp
            </h2>
            {data.acceptLink ? (
              <>
                <p className="small muted">The printed proposal has this link as a QR code. It opens a WhatsApp message to you with the acceptance text; the client adds their name and date.</p>
                <p className="small pp-link">{data.acceptLink.text}</p>
                <button type="button" className="btn small" onClick={() => void copyLink()}>
                  Copy accept link
                </button>
              </>
            ) : (
              <p className="small muted">Add your WhatsApp number in the business profile to get an accept link.</p>
            )}
          </section>
        </div>
      </div>
      {dialog}
    </form>
  );
}
