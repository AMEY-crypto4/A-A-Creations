// Pre-launch checklist from the server (privacy notice, contact, WhatsApp number, alt text, titles,
// placeholder text, page weight). "Not checked" items need a preview build first.
import { Badge } from '../../components/ui.tsx';
import type { Tone } from '../../components/ui.tsx';
import type { CheckItem } from './model.ts';

const STATUS: Record<CheckItem['status'], [Tone, string]> = {
  pass: ['green', 'Done'],
  warn: ['amber', 'Check'],
  fail: ['red', 'Fix'],
  todo: ['plain', 'Not checked']
};

export function Checklist({ items, onGo }: { items: CheckItem[]; onGo?: (id: string) => void }) {
  const open = items.filter((i) => i.status === 'fail' || i.status === 'warn').length;
  return (
    <section className="card" aria-labelledby="sg-h-checklist" data-testid="sg-checklist">
      <div className="card-head">
        <h2 id="sg-h-checklist">Before launch</h2>
        <span className="small muted">{open ? `${open} to look at` : 'All clear'}</span>
      </div>
      <ul className="sg-status">
        {items.map((i) => {
          const [tone, label] = STATUS[i.status];
          return (
            <li key={i.id}>
              <Badge tone={tone}>{label}</Badge>
              <span>
                {onGo && (i.status === 'fail' || i.status === 'warn') ? (
                  <button type="button" className="btn ghost small" onClick={() => onGo(i.id)}>
                    {i.label}
                  </button>
                ) : (
                  i.label
                )}
                {i.detail ? <span className="detail"> {i.detail}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
