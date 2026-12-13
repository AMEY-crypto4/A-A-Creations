// Compliance centre: one page with sections (same inline tabs as Settings). Rights requests, incidents and
// printable documents open their own pages. Engineering aid aligned with the DPDP Act 2023 and Rules 2025
// and ISO/IEC 27001 practice, not legal advice and not a certification.
import { useState } from 'react';
import { PageHeader } from '../../components/ui.tsx';
import type { PageProps } from '../types.ts';
import { OverviewSection } from './OverviewSection.tsx';
import { ConsentSection } from './ConsentSection.tsx';
import { RequestsSection } from './RequestsSection.tsx';
import { RetentionSection } from './RetentionSection.tsx';
import { BreachesSection } from './BreachesSection.tsx';
import { DocumentsSection } from './DocumentsSection.tsx';
import './compliance.css';

const SECTIONS = [
  ['overview', 'Overview'],
  ['consent', 'Consent records'],
  ['requests', 'Rights requests'],
  ['retention', 'Retention'],
  ['breaches', 'Breach log'],
  ['documents', 'Documents']
] as const;
export type ComplianceSection = (typeof SECTIONS)[number][0];

export function CompliancePage({ query }: PageProps) {
  const initial = query.get('tab');
  const [section, setSection] = useState<ComplianceSection>(SECTIONS.some(([id]) => id === initial) ? (initial as ComplianceSection) : 'overview');
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Tools"
        title="Compliance"
        subtitle="Consent, rights requests, retention, incidents and documents, designed to help meet the DPDP Act 2023 and Rules 2025. Not legal advice."
      />
      <nav className="inline-tabs" aria-label="Compliance sections">
        {SECTIONS.map(([id, label]) => (
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)} data-testid={`cc-tab-${id}`}>
            {label}
          </button>
        ))}
      </nav>
      {section === 'overview' ? <OverviewSection go={setSection} /> : null}
      {section === 'consent' ? <ConsentSection /> : null}
      {section === 'requests' ? <RequestsSection /> : null}
      {section === 'retention' ? <RetentionSection /> : null}
      {section === 'breaches' ? <BreachesSection /> : null}
      {section === 'documents' ? <DocumentsSection /> : null}
    </div>
  );
}
