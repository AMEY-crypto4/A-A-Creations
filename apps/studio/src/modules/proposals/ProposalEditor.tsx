// The proposal text the owner edits: cover title, the client's problem in their words, scope, timeline
// milestones, delivery, not included, care plans, why A&A (true statements only) and next steps. Lists are
// edited one item per line. The price comes from the quote (or one fee typed in) and is filled by the server.
import { TextArea, TextField, Checkbox } from '../../components/ui.tsx';
import type { FieldErrors } from '../../api.ts';
import { Icon } from '../../components/Icon.tsx';
import { paiseToInput, parseRupees } from '../../format.ts';
import type { CarePlan, Milestone, ProposalInput } from '../../../shared/proposals.ts';

export interface EditorValues {
  title: string;
  problem: string;
  scope: string;
  timeline: Milestone[];
  delivery: string;
  not_included: string;
  care_plan_ids: string[];
  why: string;
  next_steps: string;
  fee: string;
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

export function toEditor(i: ProposalInput): EditorValues {
  return {
    title: i.title,
    problem: i.problem,
    scope: i.scope.join('\n'),
    timeline: i.timeline.map((m) => ({ ...m })),
    delivery: i.delivery,
    not_included: i.not_included.join('\n'),
    care_plan_ids: [...i.care_plan_ids],
    why: i.why.join('\n'),
    next_steps: i.next_steps.join('\n'),
    fee: i.manual_fee_paise ? paiseToInput(i.manual_fee_paise) : ''
  };
}

export function fromEditor(v: EditorValues): ProposalInput {
  return {
    title: v.title,
    problem: v.problem,
    scope: lines(v.scope),
    timeline: v.timeline.filter((m) => m.title.trim() || m.when.trim()),
    delivery: v.delivery,
    not_included: lines(v.not_included),
    care_plan_ids: v.care_plan_ids,
    why: lines(v.why),
    next_steps: lines(v.next_steps),
    manual_fee_paise: parseRupees(v.fee)
  };
}

export function ProposalEditor({
  values,
  set,
  carePlans,
  hasQuote,
  errors,
  readOnly
}: {
  values: EditorValues;
  set: (next: EditorValues) => void;
  carePlans: CarePlan[];
  hasQuote: boolean;
  errors: FieldErrors;
  readOnly?: boolean;
}) {
  const field = <K extends keyof EditorValues>(k: K) => (value: EditorValues[K]) => set({ ...values, [k]: value });
  const setMilestone = (i: number, patch: Partial<Milestone>) => set({ ...values, timeline: values.timeline.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  return (
    <fieldset className="pp-editor" disabled={readOnly}>
      <legend className="sr-only">Proposal text</legend>
      <section className="card" aria-labelledby="h-pp-cover">
        <h2 className="section-title" id="h-pp-cover">
          Cover and the client's problem
        </h2>
        <div className="form-grid">
          <TextField label="Title" value={values.title} onChange={field('title')} maxLength={120} error={errors.title} required />
          <TextField label="Delivery time" value={values.delivery} onChange={field('delivery')} maxLength={80} placeholder="e.g. 10–14 days" error={errors.delivery} />
          {!hasQuote ? (
            <TextField label="Fee (₹)" value={values.fee} onChange={field('fee')} inputMode="decimal" placeholder="e.g. 19999" error={errors.manual_fee_paise} hint="No quote linked: one fee for the whole job." required />
          ) : null}
        </div>
        <TextArea
          label="The client's problem, in their words"
          value={values.problem}
          onChange={field('problem')}
          rows={3}
          maxLength={3000}
          error={errors.problem}
          hint='Quote what they told you, e.g. "Customers keep calling to ask our timings."'
        />
      </section>
      <section className="card" aria-labelledby="h-pp-scope">
        <h2 className="section-title" id="h-pp-scope">
          Scope and timeline
        </h2>
        <TextArea label="Scope (one item per line)" value={values.scope} onChange={field('scope')} rows={5} error={errors.scope} />
        <div className="pp-milestones" role="group" aria-labelledby="pp-ms-label">
          <div id="pp-ms-label" className="field-label">
            Timeline milestones
          </div>
          {values.timeline.map((m, i) => (
            <div key={i} className="pp-milestone">
              <TextField label={`Milestone ${i + 1}`} value={m.title} onChange={(x) => setMilestone(i, { title: x })} maxLength={160} error={errors[`timeline.${i}.title`]} />
              <TextField label="When" value={m.when} onChange={(x) => setMilestone(i, { when: x })} maxLength={80} />
              <button type="button" className="btn icon ghost" onClick={() => set({ ...values, timeline: values.timeline.filter((_, j) => j !== i) })} aria-label={`Remove milestone ${i + 1}`}>
                <Icon name="trash" />
              </button>
            </div>
          ))}
          <button type="button" className="btn small" onClick={() => set({ ...values, timeline: [...values.timeline, { title: '', when: '' }] })} disabled={values.timeline.length >= 20}>
            <Icon name="plus" /> Add milestone
          </button>
        </div>
      </section>
      <section className="card" aria-labelledby="h-pp-more">
        <h2 className="section-title" id="h-pp-more">
          Not included, care plans, why A&A, next steps
        </h2>
        <TextArea label="Not included (one per line)" value={values.not_included} onChange={field('not_included')} rows={4} error={errors.not_included} />
        <fieldset className="pp-care">
          <legend>Care plans to offer (monthly, from the price list)</legend>
          {carePlans.map((p) => (
            <Checkbox
              key={p.id}
              label={`${p.name}: ₹${p.price.toLocaleString('en-IN')} per month`}
              hint={p.description}
              checked={values.care_plan_ids.includes(p.id)}
              onChange={(on) => set({ ...values, care_plan_ids: on ? [...values.care_plan_ids, p.id] : values.care_plan_ids.filter((x) => x !== p.id) })}
            />
          ))}
        </fieldset>
        <TextArea label="Why A&A (one per line)" value={values.why} onChange={field('why')} rows={5} error={errors.why} hint="Only statements that are true for this job. No invented numbers or reviews." />
        <TextArea label="Next steps (one per line)" value={values.next_steps} onChange={field('next_steps')} rows={4} error={errors.next_steps} />
      </section>
    </fieldset>
  );
}
