// About text, services, team, testimonials (real ones only) and FAQ.
import { Notice, TextArea } from '../../../components/ui.tsx';
import { errorAt } from '../model.ts';
import type { Spec, Validation } from '../model.ts';
import { RowsEditor } from '../RowsEditor.tsx';

type Sections = NonNullable<Spec['sections']>;

export function ContentSection({ spec, onChange, validation }: { spec: Spec; onChange: (s: Spec) => void; validation: Validation | null }) {
  const s: Sections = spec.sections ?? {};
  const setS = <K extends keyof Sections>(key: K, value: Sections[K]) => onChange({ ...spec, sections: { ...s, [key]: value } });
  return (
    <div className="stack">
      <section className="card" aria-labelledby="sg-h-about">
        <h2 id="sg-h-about" className="sg-card-title">About</h2>
        <TextArea
          label="About the business"
          value={spec.business?.about ?? ''}
          onChange={(v) => onChange({ ...spec, business: { ...spec.business, about: v } })}
          maxLength={2000}
          rows={6}
          error={errorAt(validation, 'business.about')}
          hint="In the client's own words. A blank line starts a new paragraph."
        />
      </section>
      <section className="card" aria-labelledby="sg-h-services">
        <h2 id="sg-h-services" className="sg-card-title">Services</h2>
        <RowsEditor
          rows={s.services ?? []}
          fields={[
            { key: 'title', label: 'Service', max: 80, required: true },
            { key: 'description', label: 'Description', max: 400, multiline: true }
          ]}
          onChange={(rows) => setS('services', rows)}
          itemLabel="Service"
          addLabel="Add a service"
          max={24}
          path="sections.services"
          validation={validation}
          empty="No services yet."
        />
      </section>
      <section className="card" aria-labelledby="sg-h-team">
        <h2 id="sg-h-team" className="sg-card-title">Team</h2>
        <p className="small muted">Real people only, with their permission. Without a photo the site shows their initials.</p>
        <RowsEditor
          rows={s.team ?? []}
          fields={[
            { key: 'name', label: 'Name', max: 120, required: true },
            { key: 'role', label: 'Role', max: 160 },
            { key: 'bio', label: 'Short bio', max: 400, multiline: true }
          ]}
          onChange={(rows) => setS('team', rows)}
          itemLabel="Person"
          addLabel="Add a person"
          max={12}
          path="sections.team"
          validation={validation}
        />
      </section>
      <section className="card" aria-labelledby="sg-h-reviews">
        <h2 id="sg-h-reviews" className="sg-card-title">Testimonials</h2>
        <Notice tone="warn">
          Only real reviews the client gave you, with the author's permission (first name and initial is enough). Never write or reword reviews. Leave this empty
          and the section is not shown.
        </Notice>
        <RowsEditor
          rows={s.testimonials ?? []}
          fields={[
            { key: 'quote', label: 'Review', max: 600, required: true, multiline: true },
            { key: 'author', label: 'Author', max: 80, required: true, placeholder: 'Priya S.' },
            { key: 'source', label: 'Where it was posted', max: 80, placeholder: 'Google review' }
          ]}
          onChange={(rows) => setS('testimonials', rows)}
          itemLabel="Review"
          addLabel="Add a real review"
          max={12}
          path="sections.testimonials"
          validation={validation}
        />
      </section>
      <section className="card" aria-labelledby="sg-h-faq">
        <h2 id="sg-h-faq" className="sg-card-title">Questions and answers</h2>
        <RowsEditor
          rows={s.faq ?? []}
          fields={[
            { key: 'q', label: 'Question', max: 200, required: true },
            { key: 'a', label: 'Answer', max: 1200, required: true, multiline: true }
          ]}
          onChange={(rows) => setS('faq', rows)}
          itemLabel="Question"
          addLabel="Add a question"
          max={30}
          path="sections.faq"
          validation={validation}
        />
      </section>
    </div>
  );
}
