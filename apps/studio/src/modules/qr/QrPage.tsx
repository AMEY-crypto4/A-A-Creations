// QR codes: pick a type, fill it in, style it, then download PNG / SVG / printable sheets or save it.
import { useMemo, useState } from 'react';
import { errorMessage, post, saveBlob } from '../../api.ts';
import { useApi, useCatalog, useTabTitle } from '../../hooks.ts';
import { Notice, PageHeader, SelectField, TextField, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { QR_KINDS, QR_KIND_LABEL, qrPayload } from '../../../shared/qr.ts';
import type { QrFields, QrKind } from '../../../shared/qr.ts';
import { cardSvg, qrColoursCheck, qrSvg, tableTentSvg } from '../../../shared/qr-render.ts';
import type { Client } from '../../types.ts';
import type { PageProps } from '../types.ts';
import { svgDataUrl, svgToPng } from '../logo/exporting.ts';
import { useFontSet } from '../logo/useFontSet.ts';
import { DEFAULT_CAPTION, DEFAULT_OPTIONS, makeMatrix, sheetFooter, svgFile } from './qrExport.ts';
import type { QrOptions } from './qrExport.ts';
import { QrFieldsForm } from './QrFieldsForm.tsx';
import { QrOptionsForm } from './QrOptionsForm.tsx';
import type { KitOption } from './QrOptionsForm.tsx';
import { QrRecent } from './QrRecent.tsx';
import type { SavedQr } from './QrRecent.tsx';
import './qr.css';

type AllFields = Record<QrKind, QrFields>;
const empty = (): AllFields => Object.fromEntries(QR_KINDS.map((k) => [k, {}])) as unknown as AllFields;

export function QrPage({ query }: PageProps) {
  useTabTitle('QR codes');
  const catalog = useCatalog();
  const { set: fonts } = useFontSet();
  const clients = useApi<{ clients: Client[] }>('/api/clients', { live: false }).data?.clients ?? [];
  const kits = useApi<{ kits: Array<KitOption & { mark_svg: string }> }>('/api/brand-kits').data?.kits ?? [];
  const [kind, setKind] = useState<QrKind>((QR_KINDS as readonly string[]).includes(query.get('type') ?? '') ? (query.get('type') as QrKind) : 'upi');
  const [fields, setFields] = useState<AllFields>(empty);
  const [o, setO] = useState<QrOptions>({ ...DEFAULT_OPTIONS, caption: DEFAULT_CAPTION.upi });
  const [kitId, setKitId] = useState('');
  const [clientId, setClientId] = useState(query.get('client') ?? '');
  const [label, setLabel] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const f = fields[kind];
  const ownWhatsapp = catalog?.business.whatsapp ?? '';
  const client = clients.find((c) => String(c.id) === clientId);

  const used = kind === 'whatsapp' && !f.phone && !client && ownWhatsapp ? { ...f, phone: ownWhatsapp } : f;
  const built = qrPayload(kind, used);
  const level = kitId ? 'H' : o.level;
  const { matrix, error: matrixError } = useMemo(() => (built.payload ? makeMatrix(built.payload, level) : { matrix: null, error: '' }), [built.payload, level]);
  const colours = qrColoursCheck(o.fg, o.bg);
  const logoSvg = kits.find((k) => String(k.id) === kitId)?.mark_svg;
  const look = { fg: o.fg, bg: o.bg, quiet: o.quiet, caption: o.caption, logoSvg };
  const preview = matrix && fonts ? qrSvg(matrix, look, fonts, 512) : null;
  // The sheets print the caption as their own line, so their code has no caption band.
  const sheetQr = () => (matrix && fonts ? qrSvg(matrix, { ...look, caption: '' }, fonts, 512).svg : '');
  const ready = !!preview && colours.ok;
  const name = `qr-${kind}${label ? `-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : ''}`;
  const sheet = { title: title || client?.business_name || '', caption: o.caption, footer: sheetFooter(kind, used) };

  const setField = (k: string, v: string) => setFields((all) => ({ ...all, [kind]: { ...all[kind], [k]: v } }));
  const setOpt = <K extends keyof QrOptions>(k: K, v: QrOptions[K]) => setO((x) => ({ ...x, [k]: v }));
  function pickKind(k: QrKind) {
    if (o.caption === DEFAULT_CAPTION[kind]) setOpt('caption', DEFAULT_CAPTION[k]);
    if (k === 'upi' && !fields.upi.payee) setFields((all) => ({ ...all, upi: { ...all.upi, payee: client?.business_name ?? '' } }));
    setKind(k);
  }
  function load(q: SavedQr) {
    setKind(q.kind);
    setFields((all) => ({ ...all, [q.kind]: q.fields }));
    setO({ ...DEFAULT_OPTIONS, ...q.options });
    setKitId(q.brand_kit_id ? String(q.brand_kit_id) : '');
    setLabel(q.label);
    if (q.client_id) setClientId(String(q.client_id));
    window.scrollTo({ top: 0 });
    toast('Loaded. Download it again or change it.');
  }
  async function png() {
    if (!matrix || !fonts) return;
    const big = qrSvg(matrix, look, fonts, o.size);
    saveBlob(await svgToPng(big.svg, big.width, big.height), `${name}-${o.size}px.png`);
  }
  async function save() {
    setBusy(true);
    try {
      await post('/api/qr-codes', { client_id: clientId ? Number(clientId) : null, brand_kit_id: kitId ? Number(kitId) : null, kind, label, fields: used, options: { ...o, level } });
      toast('QR code saved.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page wide">
      <PageHeader eyebrow="Tools" title="QR codes" subtitle="Payment, WhatsApp, review, Wi-Fi and contact QR codes, ready to print." />
      <div className="inline-tabs" role="tablist" aria-label="QR code type">
        {QR_KINDS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => pickKind(k)} data-testid={`qr-kind-${k}`}>
            {QR_KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="qr-layout">
        <div className="stack">
          <section className="card" aria-label={`${QR_KIND_LABEL[kind]} details`}>
            {kind === 'whatsapp' && !f.phone && ownWhatsapp && !client ? <p className="muted small">Empty number: uses your business WhatsApp from the Business profile.</p> : null}
            <QrFieldsForm kind={kind} f={f} set={setField} errorField={built.error ? built.field : undefined} error={built.error} />
            {kind === 'upi' ? <p className="muted small qr-note">UPI codes work in any UPI app. Only print codes for a UPI ID the business owns, and test it with ₹1 before printing.</p> : null}
          </section>
          <QrOptionsForm o={o} set={setOpt} kits={kits} kitId={kitId} setKitId={setKitId} />
        </div>
        <section className="card qr-stage" aria-label="Preview and downloads">
          <div className="qr-preview">{preview ? <img src={svgDataUrl(preview.svg)} alt={`QR code: ${QR_KIND_LABEL[kind]}`} data-testid="qr-preview" /> : <p className="muted small">{matrixError || built.error || 'Fill in the details to see the code.'}</p>}</div>
          {built.payload && kind !== 'wifi' ? <p className="qr-payload mono small" title="What the code contains">{built.payload}</p> : null}
          {!colours.ok ? <Notice tone="error" title="This code would not scan">{colours.message}</Notice> : null}
          <div className="qr-downloads">
            <button type="button" className="btn primary small" onClick={() => void png()} disabled={!ready}><Icon name="download" /> PNG {o.size}px</button>
            <button type="button" className="btn small" onClick={() => preview && saveBlob(svgFile(preview.svg), `${name}.svg`)} disabled={!ready}><Icon name="download" /> SVG</button>
            <button type="button" className="btn small" onClick={() => preview && fonts && saveBlob(svgFile(tableTentSvg(fonts, sheetQr(), sheet)), `${name}-a4-table-tent.svg`)} disabled={!ready}><Icon name="print" /> A4 table tent</button>
            <button type="button" className="btn small" onClick={() => preview && fonts && saveBlob(svgFile(cardSvg(fonts, sheetQr(), sheet)), `${name}-a6-card.svg`)} disabled={!ready}><Icon name="print" /> A6 card</button>
          </div>
          <TextField label="Heading on the printed sheet" value={title} onChange={setTitle} maxLength={40} placeholder={client?.business_name || 'Business name'} />
          <div className="qr-save">
            <SelectField label="Client" value={clientId} onChange={setClientId} placeholder="No client" options={clients.map((c) => ({ value: String(c.id), label: c.business_name }))} />
            <TextField label="Label" value={label} onChange={setLabel} maxLength={80} placeholder="Counter, table 4…" />
            <button type="button" className="btn" onClick={() => void save()} disabled={!ready || busy}><Icon name="check" /> Save</button>
          </div>
        </section>
      </div>
      <QrRecent clientId={clientId} onLoad={load} />
    </div>
  );
}
