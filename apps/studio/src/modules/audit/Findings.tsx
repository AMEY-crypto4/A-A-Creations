// Findings display, shared by the report page and the print view: per-group scores and the problem list.
import { Badge } from '../../components/ui.tsx';
import { AUDIT_GROUPS, AUDIT_GROUP_LABEL, scoreBand } from '../../../shared/finder.ts';
import type { AuditFinding, AuditGroup } from '../../../shared/finder.ts';

export function groupScore(findings: AuditFinding[], group: AuditGroup): number | null {
  let earned = 0;
  let possible = 0;
  for (const f of findings) {
    if (f.group !== group || f.status === 'skip') continue;
    possible += f.weight;
    earned += f.status === 'pass' ? f.weight : f.status === 'warn' ? f.weight / 2 : 0;
  }
  return possible ? Math.round((earned / possible) * 100) : null;
}

const STATUS_TONE = { pass: 'green', warn: 'amber', fail: 'red', skip: 'plain' } as const;
const STATUS_TEXT = { pass: 'OK', warn: 'Improve', fail: 'Problem', skip: 'Not checked' } as const;

export function GroupSummary({ findings, score }: { findings: AuditFinding[]; score: number | null }) {
  const band = scoreBand(score);
  return (
    <section className="card audit-summary" aria-label="Score">
      <div className={`audit-score ${band.tone}`}>
        <span className="audit-score-n">{score ?? '–'}</span>
        <span className="audit-score-of">/100</span>
        <span className="audit-score-label">{band.label}</span>
      </div>
      <dl className="audit-groups">
        {AUDIT_GROUPS.map((g) => {
          const s = groupScore(findings, g);
          return (
            <div key={g}>
              <dt>{AUDIT_GROUP_LABEL[g]}</dt>
              <dd>
                <Badge tone={scoreBand(s).tone}>{s === null ? 'n/a' : `${s}/100`}</Badge>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

export function FindingList({ findings, print }: { findings: AuditFinding[]; print?: boolean }) {
  const problems = findings.filter((f) => f.status === 'fail' || f.status === 'warn').sort((a, b) => (a.status === b.status ? b.weight - a.weight : a.status === 'fail' ? -1 : 1));
  const fine = findings.filter((f) => f.status === 'pass');
  return (
    <>
      {AUDIT_GROUPS.map((g) => {
        const list = problems.filter((f) => f.group === g);
        if (!list.length) return null;
        return (
          <section key={g} className={print ? 'audit-print-group' : 'card'} aria-labelledby={`h-g-${g}${print ? '-p' : ''}`}>
            <h2 className={print ? 'audit-print-h' : 'section-title'} id={`h-g-${g}${print ? '-p' : ''}`}>
              {AUDIT_GROUP_LABEL[g]}
            </h2>
            <ul className="audit-findings">
              {list.map((f) => (
                <li key={f.id}>
                  <div className="audit-finding-head">
                    <Badge tone={STATUS_TONE[f.status]}>{STATUS_TEXT[f.status]}</Badge> <strong>{f.title}</strong>
                    {f.detail ? <span className="small muted"> · {f.detail}</span> : null}
                  </div>
                  <p>
                    <span className="audit-label">What this costs you:</span> {f.cost}
                  </p>
                  <p>
                    <span className="audit-label">How we'd fix it:</span> {f.fix}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {fine.length ? (
        print ? (
          <section className="audit-print-group">
            <h2 className="audit-print-h">Already good</h2>
            <p className="small">{fine.map((f) => f.title).join(' · ')}</p>
          </section>
        ) : (
          <details className="card audit-passed">
            <summary>Already good ({fine.length})</summary>
            <ul className="list-plain small">
              {fine.map((f) => (
                <li key={f.id}>
                  <span>{f.title}</span>
                  <span className="muted">{f.detail}</span>
                </li>
              ))}
            </ul>
          </details>
        )
      ) : null}
    </>
  );
}
