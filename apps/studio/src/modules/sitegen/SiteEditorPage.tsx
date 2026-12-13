// Site editor: one spec per client project, edited in sections, previewed in a sandboxed frame, downloaded as a zip.
import { useState } from 'react';
import { useTabTitle } from '../../hooks.ts';
import { Icon } from '../../components/Icon.tsx';
import { Badge, ErrorNotice, Loading, Notice, PageHeader } from '../../components/ui.tsx';
import type { PageProps } from '../types.ts';
import { Checklist } from './Checklist.tsx';
import { PreviewPanel } from './PreviewPanel.tsx';
import { BusinessSection } from './sections/BusinessSection.tsx';
import { CatalogueSection } from './sections/CatalogueSection.tsx';
import { ContentSection } from './sections/ContentSection.tsx';
import { LookSection } from './sections/LookSection.tsx';
import { PhotosSection } from './sections/PhotosSection.tsx';
import { SeoSection } from './sections/SeoSection.tsx';
import { SiteDetailsCard } from './SiteDetailsCard.tsx';
import { useSiteEditor } from './useSiteEditor.ts';
import { VersionsPanel } from './VersionsPanel.tsx';
import './sitegen.css';

const SECTIONS = [
  ['business', 'Business'],
  ['content', 'About and services'],
  ['catalogue', 'Catalogue'],
  ['photos', 'Logo and photos'],
  ['look', 'Colours'],
  ['seo', 'Search and privacy'],
  ['preview', 'Preview and launch'],
  ['history', 'Details and history']
] as const;
type Section = (typeof SECTIONS)[number][0];

/** Where to fix each checklist item. */
const CHECK_SECTION: Record<string, Section> = {
  valid: 'business',
  privacy: 'seo',
  contact: 'business',
  whatsapp: 'business',
  alt: 'photos',
  titles: 'seo',
  placeholder: 'content',
  seo: 'seo',
  address: 'seo',
  weight: 'photos'
};

export function SiteEditorPage({ params }: PageProps) {
  const ed = useSiteEditor(params.id ?? '');
  const [section, setSection] = useState<Section>('business');
  useTabTitle(ed.site ? `Website: ${ed.site.name}` : null);

  if (ed.state.error && !ed.site) return <ErrorNotice error={ed.state.error} />;
  if (!ed.spec || !ed.site || !ed.state.data) return <Loading label="Loading website" />;
  const { spec, site, validation } = ed;
  const errors = validation?.errors.length ?? 0;
  const common = { spec, onChange: ed.setSpec, validation };

  return (
    <div className="page">
      <PageHeader
        eyebrow={`Site generator · ${site.client_name}`}
        title={site.name}
        subtitle={`Version ${site.version}${ed.dirty ? ' · unsaved changes' : ''}`}
        badge={errors ? <Badge tone="red">{errors} to fix</Badge> : <Badge tone="green">Ready to build</Badge>}
        actions={
          <div className="actions">
            <button type="button" className="btn primary" onClick={() => void ed.save()} disabled={ed.saving || !ed.dirty} data-testid="sg-save">
              {ed.saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="btn" onClick={() => setSection('preview')}>
              <Icon name="external" /> Preview
            </button>
            <button type="button" className="btn" onClick={() => void ed.downloadZip()} disabled={!!errors && !ed.dirty} data-testid="sg-zip">
              <Icon name="download" /> Download zip
            </button>
          </div>
        }
      />
      {ed.conflict ? (
        <Notice tone="error" title="Saved somewhere else" action={<button type="button" className="btn small" onClick={ed.state.reload}>Load the latest</button>}>
          This website was saved in another tab since you opened it. Load the latest version (your unsaved changes here will be lost) or copy them first.
        </Notice>
      ) : null}
      {errors ? (
        <Notice tone="warn" title={`${errors} thing(s) to fix before a preview or zip`}>
          <ul className="sg-errors" data-testid="sg-errors">
            {validation?.errors.slice(0, 12).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      <nav className="inline-tabs" aria-label="Website sections">
        {SECTIONS.map(([id, label]) => (
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)} data-testid={`sg-tab-${id}`}>
            {label}
          </button>
        ))}
      </nav>
      {section === 'business' ? <BusinessSection {...common} /> : null}
      {section === 'content' ? <ContentSection {...common} /> : null}
      {section === 'catalogue' ? <CatalogueSection {...common} siteId={site.id} images={ed.images} onImages={ed.onImages} /> : null}
      {section === 'photos' ? <PhotosSection {...common} siteId={site.id} clientId={site.client_id} images={ed.images} onImages={ed.onImages} /> : null}
      {section === 'look' ? <LookSection {...common} /> : null}
      {section === 'seo' ? <SeoSection {...common} /> : null}
      {section === 'preview' ? (
        <div className="sg-preview-grid">
          <PreviewPanel result={ed.preview} busy={ed.building} onBuild={() => void ed.buildPreview()} />
          <div className="stack">
            <Checklist items={ed.checklist} onGo={(id) => setSection(CHECK_SECTION[id] ?? 'business')} />
            {validation?.warnings.length ? (
              <Notice tone="info" title="Suggestions">
                <ul className="sg-errors">
                  {validation.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </Notice>
            ) : null}
          </div>
        </div>
      ) : null}
      {section === 'history' ? (
        <div className="stack">
          <SiteDetailsCard site={site} projects={ed.state.data.projects} onSaved={ed.setSite} onDeleted={() => undefined} />
          <VersionsPanel siteId={site.id} current={site.version} versions={ed.versions} dirty={ed.dirty} onRestored={ed.state.reload} />
        </div>
      ) : null}
    </div>
  );
}
