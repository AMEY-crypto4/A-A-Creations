// Documents generator: the client DPA (A&A as processor), the client handover pack, the pre-launch DPDP
// checklist per client site and the ISMS quarterly review sheet. Each opens as a printable A4 page filled
// from the business profile and the chosen client.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Link, Notice, SelectField } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { DOC_KINDS, DOC_KIND_LABEL, DOC_NEEDS_CLIENT, LEGAL_NOTICE } from '../../../shared/compliance.ts';
import type { DocKind } from '../../../shared/compliance.ts';

const ABOUT: Record<DocKind, string> = {
  dpa: 'For clients whose site or data A&A keeps running after launch: roles under the DPDP Act, sub-processors, security, 24-hour breach notice, return or deletion at the end.',
  handover: "Accounts in the client's name, access removed, backups, password policy, the data their site collects and their duties.",
  prelaunch: 'Notice and consent, minimum data, rights and grievance contact, security, processors, retention and a final test, ticked before go-live.',
  'isms-review': 'The ISMS §8 checklist with the last-done dates from Studio, objectives and risks, to sign each quarter.'
};

export function DocumentsSection() {
  const [kind, setKind] = useState<DocKind>('dpa');
  const [clientId, setClientId] = useState('');
  const clients = useApi<{ clients: Array<{ id: number; business_name: string; city: string }> }>('/api/clients', { live: false });
  const needsClient = DOC_NEEDS_CLIENT[kind];
  const ready = !needsClient || !!clientId;
  const href = `/tools/compliance/documents/${kind}/print${needsClient && clientId ? `?client=${clientId}` : ''}`;
  return (
    <div className="stack" data-testid="compliance-documents">
      <Notice tone="warn" title="Templates, not legal advice">
        {LEGAL_NOTICE} The texts are designed to help meet the DPDP Act 2023 and Rules 2025; they do not certify anything.
      </Notice>
      <section className="card" aria-labelledby="h-docs">
        <h2 className="section-title" id="h-docs">
          Make a document
        </h2>
        <div className="form-grid">
          <SelectField label="Document" value={kind} onChange={(v) => setKind(v as DocKind)} options={DOC_KINDS.map((k) => ({ value: k, label: DOC_KIND_LABEL[k] }))} hint={ABOUT[kind]} />
          {needsClient ? (
            <SelectField
              label="Client"
              value={clientId}
              onChange={setClientId}
              placeholder="Choose a client…"
              options={(clients.data?.clients ?? []).map((c) => ({ value: String(c.id), label: c.city ? `${c.business_name} (${c.city})` : c.business_name }))}
              required
            />
          ) : null}
        </div>
        <div className="form-actions">
          {ready ? (
            <Link to={href} className="btn primary">
              <Icon name="print" /> Open printable {DOC_KIND_LABEL[kind].replace(/ \(client\)$/, '')}
            </Link>
          ) : (
            <button type="button" className="btn primary" disabled>
              <Icon name="print" /> Choose a client first
            </button>
          )}
        </div>
      </section>
      <section className="card" aria-labelledby="h-docs-all">
        <h2 className="section-title" id="h-docs-all">
          What each one is for
        </h2>
        <dl className="kv">
          {DOC_KINDS.map((k) => (
            <div key={k} className="cc-kv-row">
              <dt>{DOC_KIND_LABEL[k]}</dt>
              <dd className="small">{ABOUT[k]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
