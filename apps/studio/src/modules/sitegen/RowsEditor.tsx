// Repeatable rows (hours, services, FAQ, testimonials): one small group of labelled fields per row, with
// move up and remove buttons. Validation messages come from validateSpec paths like "sections.faq[2].a".
import { TextArea, TextField } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { errorAt } from './model.ts';
import type { Validation } from './model.ts';

export interface RowField {
  key: string;
  label: string;
  max: number;
  multiline?: boolean;
  required?: boolean;
  placeholder?: string;
}

type Row = Record<string, string | undefined>;

export function RowsEditor<T extends object>({
  rows,
  fields,
  onChange,
  itemLabel,
  addLabel,
  max,
  path,
  validation,
  empty
}: {
  rows: T[];
  fields: RowField[];
  onChange: (rows: T[]) => void;
  itemLabel: string;
  addLabel: string;
  max: number;
  /** Spec path for error messages, e.g. "sections.services". */
  path: string;
  validation: Validation | null;
  empty?: string;
}) {
  const list = rows as unknown as Row[];
  const set = (i: number, key: string, value: string) => onChange(list.map((r, j) => (j === i ? { ...r, [key]: value } : r)) as unknown as T[]);
  const remove = (i: number) => onChange(list.filter((_, j) => j !== i) as unknown as T[]);
  const up = (i: number) => {
    if (i === 0) return;
    const next = [...list];
    [next[i - 1], next[i]] = [next[i] as Row, next[i - 1] as Row];
    onChange(next as unknown as T[]);
  };
  const add = () => onChange([...list, Object.fromEntries(fields.map((f) => [f.key, '']))] as unknown as T[]);
  return (
    <div className="sg-rows">
      {!list.length && empty ? <p className="muted small">{empty}</p> : null}
      {list.map((row, i) => (
        <div className="sg-row" key={i} role="group" aria-label={`${itemLabel} ${i + 1}`}>
          <div className={fields.some((f) => f.multiline) ? 'sg-row-fields stack' : 'sg-row-fields form-grid'}>
            {fields.map((f) =>
              f.multiline ? (
                <TextArea
                  key={f.key}
                  label={`${f.label} (${itemLabel.toLowerCase()} ${i + 1})`}
                  value={row[f.key] ?? ''}
                  onChange={(v) => set(i, f.key, v)}
                  maxLength={f.max}
                  rows={2}
                  required={f.required}
                  placeholder={f.placeholder}
                  error={errorAt(validation, `${path}[${i}].${f.key}`)}
                />
              ) : (
                <TextField
                  key={f.key}
                  label={`${f.label} (${itemLabel.toLowerCase()} ${i + 1})`}
                  value={row[f.key] ?? ''}
                  onChange={(v) => set(i, f.key, v)}
                  maxLength={f.max}
                  required={f.required}
                  placeholder={f.placeholder}
                  error={errorAt(validation, `${path}[${i}].${f.key}`)}
                />
              )
            )}
          </div>
          <div className="sg-row-actions">
            <button type="button" className="btn icon ghost small sg-up" onClick={() => up(i)} disabled={i === 0} aria-label={`Move ${itemLabel.toLowerCase()} ${i + 1} up`} title="Move up">
              <Icon name="left" />
            </button>
            <button type="button" className="btn icon ghost small" onClick={() => remove(i)} aria-label={`Remove ${itemLabel.toLowerCase()} ${i + 1}`} title="Remove">
              <Icon name="trash" />
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="btn small" onClick={add} disabled={list.length >= max}>
        <Icon name="plus" /> {addLabel}
      </button>
    </div>
  );
}
