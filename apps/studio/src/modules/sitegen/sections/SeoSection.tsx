// Search (title, description, local keywords, final address) and the privacy notice details. The client is the
// Data Fiduciary for their visitors; A&A only builds the site.
import { useState } from 'react';
import { TextArea, TextField } from '../../../components/ui.tsx';
import { errorAt } from '../model.ts';
import type { Spec, Validation } from '../model.ts';

export function SeoSection({ spec, onChange, validation }: { spec: Spec; onChange: (s: Spec) => void; validation: Validation | null }) {
  const seo = spec.seo ?? {};
  const privacy = spec.privacy ?? {};
  const setSeo = (next: Partial<NonNullable<Spec['seo']>>) => onChange({ ...spec, seo: { ...seo, ...next } });
  const setPrivacy = (next: Partial<NonNullable<Spec['privacy']>>) => onChange({ ...spec, privacy: { ...privacy, ...next } });
  const [kwText, setKwText] = useState((seo.keywords ?? []).join('\n'));
  const city = spec.business?.city ?? '';
  const titleLen = (seo.title ?? '').length;
  const descLen = (seo.description ?? '').length;

  return (
    <div className="stack">
      <section className="card" aria-labelledby="sg-h-seo">
        <h2 id="sg-h-seo" className="sg-card-title">Search (SEO)</h2>
        <div className="form-grid">
          <TextField
            label="Home page title"
            value={seo.title ?? ''}
            onChange={(v) => setSeo({ title: v || undefined })}
            maxLength={70}
            placeholder={`${spec.business?.name ?? 'Business'}${city ? ` · ${city}` : ''}`}
            error={errorAt(validation, 'seo.title')}
            hint={`${titleLen}/70. Empty uses the business name, industry and city.`}
          />
          <TextField
            label="Final web address"
            type="url"
            value={seo.siteUrl ?? ''}
            onChange={(v) => setSeo({ siteUrl: v.trim() || undefined })}
            maxLength={200}
            placeholder="https://www.example.in"
            error={errorAt(validation, 'seo.siteUrl')}
            hint="Needed for a launch build (sitemap, search listing). Without it the zip is a noindex preview."
          />
          <TextArea
            label="Search description"
            value={seo.description ?? ''}
            onChange={(v) => setSeo({ description: v || undefined })}
            maxLength={300}
            rows={3}
            error={errorAt(validation, 'seo.description')}
            hint={`${descLen} characters; about 120 to 160 shows in full on Google.`}
            className="span-2"
          />
          <TextArea
            label="Local search phrases"
            value={kwText}
            onChange={(v) => {
              setKwText(v);
              setSeo({ keywords: v.split('\n').map((k) => k.trim()).filter(Boolean) });
            }}
            maxLength={700}
            rows={4}
            error={errorAt(validation, 'seo.keywords')}
            hint={`One per line, up to 10, as customers would type them${city ? `, e.g. “${spec.industry === 'jeweller' ? 'gold jewellery' : 'shop'} ${city}”` : ''}.`}
            className="span-2"
          />
        </div>
      </section>
      <section className="card" aria-labelledby="sg-h-privacy">
        <h2 id="sg-h-privacy" className="sg-card-title">Privacy notice</h2>
        <p className="small muted">
          Every site gets a privacy page. The client decides how enquiries are used, so the notice names them. Fill these with the client’s real details before
          launch.
        </p>
        <div className="form-grid">
          <TextField
            label="Business named in the notice"
            value={privacy.fiduciaryName ?? ''}
            onChange={(v) => setPrivacy({ fiduciaryName: v || undefined })}
            maxLength={160}
            placeholder={spec.business?.name ?? ''}
            error={errorAt(validation, 'privacy.fiduciaryName')}
            hint="Empty uses the business name."
          />
          <TextField
            label="Privacy contact email"
            type="email"
            value={privacy.contactEmail ?? ''}
            onChange={(v) => setPrivacy({ contactEmail: v.trim() || undefined })}
            maxLength={254}
            error={errorAt(validation, 'privacy.contactEmail')}
            hint="Where visitors ask to see or delete their details."
          />
          <TextField
            label="Grievance officer"
            value={privacy.grievanceOfficer ?? ''}
            onChange={(v) => setPrivacy({ grievanceOfficer: v || undefined })}
            maxLength={160}
            error={errorAt(validation, 'privacy.grievanceOfficer')}
            hint="Name or role of the person who handles complaints."
          />
        </div>
      </section>
    </div>
  );
}
