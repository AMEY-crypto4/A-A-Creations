// Business details, contact, location (map) and opening hours.
import { TextArea, TextField } from '../../../components/ui.tsx';
import { errorAt } from '../model.ts';
import type { Spec, Validation } from '../model.ts';
import { RowsEditor } from '../RowsEditor.tsx';

type Business = Spec['business'];

export function BusinessSection({ spec, onChange, validation }: { spec: Spec; onChange: (s: Spec) => void; validation: Validation | null }) {
  const b = spec.business ?? ({ name: '' } as Business);
  const set = <K extends keyof Business>(key: K, value: Business[K]) => onChange({ ...spec, business: { ...b, [key]: value } });
  const err = (k: string) => errorAt(validation, `business.${k}`);
  const waTest = b.whatsapp && /^\d{11,15}$/.test(b.whatsapp) ? `https://wa.me/${b.whatsapp}` : '';
  return (
    <div className="stack">
      <section className="card" aria-labelledby="sg-h-business">
        <h2 id="sg-h-business" className="sg-card-title">Business details</h2>
        <div className="form-grid">
          <TextField label="Business name" value={b.name ?? ''} onChange={(v) => set('name', v)} maxLength={120} required error={err('name')} />
          <TextField label="Tagline (main heading)" value={b.tagline ?? ''} onChange={(v) => set('tagline', v)} maxLength={160} error={err('tagline')} hint="Shown large at the top of the home page." />
          <TextField label="Web address slug" value={spec.slug ?? ''} onChange={(v) => onChange({ ...spec, slug: v.toLowerCase() })} maxLength={60} error={errorAt(validation, 'slug')} hint="Lowercase letters, digits and hyphens. Used for the zip name." />
        </div>
      </section>
      <section className="card" aria-labelledby="sg-h-contact">
        <h2 id="sg-h-contact" className="sg-card-title">Contact</h2>
        <div className="form-grid">
          <TextField label="Phone (with country code)" type="tel" value={b.phoneE164 ?? ''} onChange={(v) => set('phoneE164', v)} maxLength={20} placeholder="+919800000000" error={err('phoneE164')} hint="Used for the Call buttons." />
          <TextField label="Phone as shown" value={b.phoneDisplay ?? ''} onChange={(v) => set('phoneDisplay', v)} maxLength={30} placeholder="+91 98000 00000" error={err('phoneDisplay')} />
          <TextField
            label="WhatsApp number"
            type="tel"
            inputMode="numeric"
            value={b.whatsapp ?? ''}
            onChange={(v) => set('whatsapp', v)}
            maxLength={24}
            placeholder="919800000000"
            error={err('whatsapp')}
            hint={
              waTest ? (
                <>
                  Digits with 91 first.{' '}
                  <a href={waTest} target="_blank" rel="noopener noreferrer">
                    Test this number<span className="sr-only"> (opens WhatsApp in a new tab)</span>
                  </a>
                </>
              ) : (
                'Digits with the country code (91 for India).'
              )
            }
          />
          <TextField label="Email" type="email" value={b.email ?? ''} onChange={(v) => set('email', v)} maxLength={254} error={err('email')} />
        </div>
      </section>
      <section className="card" aria-labelledby="sg-h-location">
        <h2 id="sg-h-location" className="sg-card-title">Location and map</h2>
        <div className="form-grid">
          <TextArea label="Street address" value={b.address ?? ''} onChange={(v) => set('address', v)} maxLength={400} rows={2} error={err('address')} hint="Only if the client wants it published." />
          <TextField label="City or area" value={b.city ?? ''} onChange={(v) => set('city', v)} maxLength={60} error={err('city')} />
          <TextField
            label="Google Maps link"
            type="url"
            value={b.mapsUrl ?? ''}
            onChange={(v) => set('mapsUrl', v)}
            maxLength={500}
            placeholder="https://maps.app.goo.gl/…"
            error={err('mapsUrl')}
            hint="Optional. Without it, Directions searches Maps for the address and city. No map is embedded (no Google tracking)."
            className="span-2"
          />
        </div>
      </section>
      <section className="card" aria-labelledby="sg-h-hours">
        <h2 id="sg-h-hours" className="sg-card-title">Opening hours</h2>
        <RowsEditor
          rows={b.hours ?? []}
          fields={[
            { key: 'days', label: 'Days', max: 60, required: true, placeholder: 'Monday to Saturday' },
            { key: 'time', label: 'Time', max: 80, required: true, placeholder: '10:30 am to 8:30 pm' }
          ]}
          onChange={(rows) => set('hours', rows)}
          itemLabel="Hours"
          addLabel="Add hours"
          max={14}
          path="business.hours"
          validation={validation}
          empty="No hours yet."
        />
      </section>
      <section className="card" aria-labelledby="sg-h-trust">
        <h2 id="sg-h-trust" className="sg-card-title">Trust points</h2>
        <p className="small muted">Only facts the client has confirmed, for example “BIS hallmarked jewellery”. Leave empty if unsure.</p>
        <RowsEditor
          rows={(b.trustPoints ?? []).map((t) => ({ text: t }))}
          fields={[{ key: 'text', label: 'Fact', max: 80, required: true }]}
          onChange={(rows) => set('trustPoints', rows.map((r) => r.text ?? ''))}
          itemLabel="Trust point"
          addLabel="Add a confirmed fact"
          max={8}
          path="business.trustPoints"
          validation={validation}
        />
      </section>
    </div>
  );
}
