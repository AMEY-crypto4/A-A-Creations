// Logo & brand kit: start from a client (or a typed name), pick one of twelve concepts, then edit and export.
// Saved kits are listed below and open at /tools/logo/:id.
import { useMemo, useState } from 'react';
import { useApi, useCatalog, useTabTitle } from '../../hooks.ts';
import { Empty, ErrorNotice, Link, Loading, PageHeader, SelectField, TextField } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate } from '../../format.ts';
import type { FontSet } from '../../../shared/logo/mark.ts';
import { concepts } from '../../../shared/logo/concepts.ts';
import { renderLogo } from '../../../shared/logo/render.ts';
import { INDUSTRY_PALETTES } from '../../../shared/logo/palettes.ts';
import { NAME_MAX, TAGLINE_MAX } from '../../../shared/logo/types.ts';
import type { LogoSettings } from '../../../shared/logo/types.ts';
import type { Client } from '../../types.ts';
import type { PageProps } from '../types.ts';
import { svgDataUrl } from './exporting.ts';
import { LogoStudio } from './LogoStudio.tsx';
import { useFontSet } from './useFontSet.ts';
import './logo.css';

export interface KitSummary {
  id: number;
  svg: string;
  client_id: number | null;
  client_name: string | null;
  name: string;
  updated_at: string;
}

const titleCase = (id: string) => id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

function Concepts({ set, list, onPick }: { set: FontSet; list: LogoSettings[]; onPick: (s: LogoSettings) => void }) {
  const art = useMemo(() => list.map((s, i) => renderLogo(set, s, 'full', { idPrefix: `c${i}` }).svg), [set, list]);
  return (
    <section className="card" aria-labelledby="logo-concepts-title">
      <h2 id="logo-concepts-title" className="section-title">Pick a starting point</h2>
      <p className="muted small">Every option can be changed afterwards: colours, fonts, layout, icon and spacing.</p>
      <ul className="logo-concepts">
        {list.map((s, i) => (
          <li key={i}>
            <button type="button" className="logo-concept" onClick={() => onPick(s)}>
              <span className="logo-concept-art">
                <img src={svgDataUrl(art[i] as string)} alt="" />
              </span>
              <span className="small">Option {i + 1}</span>
              <span className="sr-only">, open in the editor</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LogoPage({ query }: PageProps) {
  useTabTitle('Logo & brand kit');
  const { set, error: fontError } = useFontSet();
  const catalog = useCatalog();
  const clients = useApi<{ clients: Client[] }>('/api/clients', { live: false }).data?.clients ?? [];
  const kits = useApi<{ kits: KitSummary[] }>('/api/brand-kits');
  const [clientId, setClientId] = useState(query.get('client') ?? '');
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [industry, setIndustry] = useState('jewellers');
  const [list, setList] = useState<LogoSettings[] | null>(null);
  const [picked, setPicked] = useState<LogoSettings | null>(null);
  const industries = (catalog?.industries.filter((i) => INDUSTRY_PALETTES[i.id]) ?? []).map((i) => ({ value: i.id, label: i.name }));
  const industryOptions = industries.length ? [...industries, { value: 'other', label: 'Other' }] : Object.keys(INDUSTRY_PALETTES).map((k) => ({ value: k, label: titleCase(k) }));

  function pickClient(id: string) {
    setClientId(id);
    const c = clients.find((x) => String(x.id) === id);
    if (c) {
      setName(c.business_name.slice(0, NAME_MAX));
      if (INDUSTRY_PALETTES[c.industry]) setIndustry(c.industry);
    }
  }

  if (picked && set) {
    return (
      <div className="page wide">
        <PageHeader eyebrow="Tools" title="Logo & brand kit" subtitle="Edit, check the colours, then save the kit or download it." actions={<button type="button" className="btn ghost" onClick={() => setPicked(null)}><Icon name="left" /> Back to options</button>} />
        <LogoStudio set={set} initial={picked} kit={null} clientId={clientId ? Number(clientId) : null} />
      </div>
    );
  }

  return (
    <div className="page wide">
      <PageHeader eyebrow="Tools" title="Logo & brand kit" subtitle="Clean vector logos with industry colours, contrast checks and a brand kit to hand over." />
      {fontError ? <ErrorNotice error={fontError} /> : null}
      <form
        className="card logo-start"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) setList(concepts(name.trim(), tagline.trim(), industry));
        }}
      >
        <h2 className="section-title">Start</h2>
        <div className="form-grid">
          <SelectField label="Client" value={clientId} onChange={pickClient} placeholder="No client: type a name" options={clients.map((c) => ({ value: String(c.id), label: c.business_name }))} />
          <TextField label="Business name" value={name} onChange={setName} maxLength={NAME_MAX} required />
          <TextField label="Tagline" value={tagline} onChange={setTagline} maxLength={TAGLINE_MAX} hint="Optional, for example Since 1998." />
          <SelectField label="Industry" value={industry} onChange={setIndustry} options={industryOptions} hint="Sets the colours, fonts and icons suggested." />
        </div>
        <div className="actions">
          <button type="submit" className="btn primary" disabled={!name.trim() || !set}>
            <Icon name="logo" /> {set ? 'Make logo options' : 'Loading fonts…'}
          </button>
        </div>
      </form>
      {list && set ? <Concepts set={set} list={list} onPick={setPicked} /> : null}
      <section className="card" aria-labelledby="logo-kits-title">
        <h2 id="logo-kits-title" className="section-title">Saved brand kits</h2>
        {kits.loading ? <Loading /> : kits.error ? <ErrorNotice error={kits.error} /> : !kits.data?.kits.length ? (
          <Empty title="No brand kits yet">Make a logo above and save it to a client. The site generator can then use it.</Empty>
        ) : (
          <ul className="logo-kits">
            {kits.data.kits.map((k) => (
              <li key={k.id}>
                <Link to={`/tools/logo/${k.id}`} className="logo-kit">
                  <span className="logo-concept-art">
                    <img src={svgDataUrl(k.svg)} alt="" />
                  </span>
                  <strong>{k.name}</strong>
                  <span className="muted small">{k.client_name ?? 'No client'} · {formatDate(k.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
