// The agreement's parties, references and numbered clauses, shared by the agreement page and its print view.
import type { AgreementDoc } from '../../../shared/proposals.ts';

export function Clauses({ doc }: { doc: AgreementDoc }) {
  return (
    <div className="pp-clauses" data-testid="agreement-clauses">
      <div className="pp-parties">
        <div>
          <div className="label">Service provider</div>
          <div className="strong">{doc.provider.name}</div>
          {doc.provider.detail.map((x) => (
            <div key={x} className="small">
              {x}
            </div>
          ))}
        </div>
        <div>
          <div className="label">Client</div>
          <div className="strong">{doc.client.name}</div>
          {doc.client.detail.map((x) => (
            <div key={x} className="small">
              {x}
            </div>
          ))}
        </div>
      </div>
      <p className="small">Read with: {doc.references.join('; ')}.</p>
      <ol className="pp-clause-list">
        {doc.clauses.map((c) => (
          <li key={c.n}>
            <h3>
              <span className="pp-n">{String(c.n).padStart(2, '0')}</span> {c.heading}
            </h3>
            {c.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}
