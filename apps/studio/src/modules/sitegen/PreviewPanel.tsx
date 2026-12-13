// Live preview of the saved spec. The built site is served from /preview/<site>/<token>/ with its own strict CSP
// plus `sandbox`, and shown in a sandboxed iframe without allow-same-origin, so it can never reach Studio.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { Notice, TableWrap } from '../../components/ui.tsx';
import { kb } from './model.ts';
import type { PreviewResult } from './model.ts';

const DEVICES: Array<[number, string, number]> = [
  [375, 'Phone', 760],
  [768, 'Tablet', 900],
  [1280, 'Desktop', 800]
];

export function PreviewPanel({ result, busy, onBuild }: { result: PreviewResult | null; busy: boolean; onBuild: () => void }) {
  const [width, setWidth] = useState(375);
  const [avail, setAvail] = useState(800);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setAvail(Math.max(200, el.clientWidth - 20));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const height = DEVICES.find((d) => d[0] === width)?.[2] ?? 800;
  const scale = Math.min(1, avail / width);
  const report = result?.report;

  return (
    <section className="card" aria-labelledby="sg-h-preview">
      <div className="sg-preview-bar">
        <h2 id="sg-h-preview">Preview</h2>
        <div className="segmented" role="group" aria-label="Preview width">
          {DEVICES.map(([w, label]) => (
            <button key={w} type="button" className={`btn small ${width === w ? 'primary' : ''}`} aria-pressed={width === w} onClick={() => setWidth(w)} data-testid={`sg-width-${w}`}>
              {label} {w}
            </button>
          ))}
        </div>
        <div className="actions">
          <button type="button" className="btn small" onClick={onBuild} disabled={busy} data-testid="sg-build-preview">
            <Icon name="refresh" /> {busy ? 'Building…' : result?.url ? 'Rebuild' : 'Build preview'}
          </button>
          {result?.url ? (
            <a className="btn small ghost" href={result.url} target="_blank" rel="noopener noreferrer">
              <Icon name="external" /> Open<span className="sr-only"> preview in a new tab</span>
            </a>
          ) : null}
        </div>
      </div>
      {result && !result.url ? <Notice tone="error" title="Fix the errors first">The preview is built from a valid saved version.</Notice> : null}
      <div className="sg-frame-wrap" ref={wrap}>
        {result?.url ? (
          <div className="sg-frame-box" style={{ width: width * scale, height: height * scale }}>
            <iframe
              key={result.url}
              src={result.url}
              title={`Website preview at ${width} pixels wide`}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
              style={{ width, height, transform: `scale(${scale})` }}
              data-testid="sg-preview-frame"
            />
          </div>
        ) : (
          <p className="muted small">{busy ? 'Building the site…' : 'Save, then build a preview to see the site.'}</p>
        )}
      </div>
      {scale < 1 && result?.url ? <p className="small muted">Shown at {Math.round(scale * 100)}% to fit.</p> : null}
      {report ? (
        <div className="stack" data-testid="sg-report">
          <p className="small">
            {report.pages.length} pages, {report.fileCount} files, {kb(report.totalBytes)} in all. Home page loads {kb(report.homeBytes)}.
            {report.mode === 'preview' ? ' Preview build: not indexed by search engines.' : ''}
          </p>
          <TableWrap label="Pages in the build">
            <table>
              <thead>
                <tr>
                  <th scope="col">Page</th>
                  <th scope="col">Title</th>
                  <th scope="col" className="num">Size</th>
                </tr>
              </thead>
              <tbody>
                {report.pages.map((p) => (
                  <tr key={p.path}>
                    <td className="mono">{p.path}</td>
                    <td>{p.title}</td>
                    <td className="num">{kb(p.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {report.warnings.length ? (
            <Notice tone="warn" title="Build warnings">
              <ul className="sg-errors">
                {report.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Notice>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
