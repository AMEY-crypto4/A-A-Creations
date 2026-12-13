// Saved QR codes: the last ones made (per client when one was picked), so they can be regenerated later. The
// server rebuilds the payload from the fields with the shared builders, so a stored payload is always valid.
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { badRequest, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow } from '../util.ts';
import { HEX_RE } from '../../shared/logo/types.ts';
import { QR_KINDS, qrPayload } from '../../shared/qr.ts';
import type { QrFields, QrKind } from '../../shared/qr.ts';
import { QR_LEVELS, qrColoursCheck } from '../../shared/qr-render.ts';

const FIELD_KEYS = ['url', 'phone', 'message', 'vpa', 'payee', 'amount', 'note', 'place', 'name', 'org', 'title', 'email', 'address', 'ssid', 'password', 'security', 'hidden', 'text'];
const hex = v.str({ max: 7, lower: true, required: true, pattern: HEX_RE, message: 'Use a colour like #14161f.' });

const qrShape = {
  client_id: v.id(),
  brand_kit_id: v.id(),
  kind: v.enumOf(QR_KINDS),
  label: v.str({ max: 80 }),
  fields: (value: unknown, path: string, errors: Record<string, string>): QrFields => {
    const out: QrFields = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      errors[path] = 'Must be an object.';
      return out;
    }
    for (const key of FIELD_KEYS) {
      const x = (value as Record<string, unknown>)[key];
      if (x === undefined || x === null) continue;
      if (typeof x !== 'string' || x.length > 1000) errors[`${path}.${key}`] = 'Text up to 1000 characters.';
      else out[key] = x;
    }
    return out;
  },
  options: v.obj({
    level: v.enumOf(QR_LEVELS, { default: 'M' }),
    fg: hex,
    bg: hex,
    quiet: v.num({ min: 2, max: 8, integer: true, default: 4 }),
    size: v.num({ min: 1024, max: 4096, integer: true, default: 2048 }),
    caption: v.str({ max: 40 })
  })
};

interface QrRow {
  id: number;
  client_id: number | null;
  brand_kit_id: number | null;
  kind: QrKind;
  label: string;
  fields: string;
  options: string;
  payload: string;
  created_at: string;
  updated_at: string;
  client_name?: string | null;
}

function present(row: QrRow) {
  return { ...row, fields: JSON.parse(row.fields) as QrFields, options: JSON.parse(row.options) as Record<string, unknown> };
}

function getQr(app: AppContext, id: number): QrRow {
  const row = one<QrRow>(app.db, 'SELECT q.*, c.business_name AS client_name FROM qr_codes q LEFT JOIN clients c ON c.id = q.client_id WHERE q.id = ?', id);
  if (!row) throw notFound('QR code not found.');
  return row;
}

export default function qrRoutes(r: Router): void {
  r.get('/api/qr-codes', (ctx) => {
    const raw = ctx.query.get('client');
    const sql = 'SELECT q.*, c.business_name AS client_name FROM qr_codes q LEFT JOIN clients c ON c.id = q.client_id';
    const rows = raw ? all<QrRow>(ctx.app.db, `${sql} WHERE q.client_id = ? ORDER BY q.updated_at DESC LIMIT 50`, paramId(raw)) : all<QrRow>(ctx.app.db, `${sql} ORDER BY q.updated_at DESC LIMIT 50`);
    return { codes: rows.map(present) };
  });

  r.post('/api/qr-codes', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(qrShape, ctx.body);
    const built = qrPayload(b.kind, b.fields);
    if (built.error !== undefined) throw badRequest(built.error, { [`fields.${built.field ?? 'value'}`]: built.error });
    const colours = qrColoursCheck(b.options.fg, b.options.bg);
    if (!colours.ok) throw badRequest(colours.message, { 'options.fg': colours.message });
    // A centre logo hides part of the code: only the highest error correction recovers it.
    const options = { ...b.options, level: b.brand_kit_id ? 'H' : b.options.level };
    const id = tx(app.db, () => {
      if (b.client_id && !one(app.db, 'SELECT id FROM clients WHERE id = ?', b.client_id)) throw badRequest('Client not found.', { client_id: 'Choose a client from the list.' });
      if (b.brand_kit_id && !one(app.db, 'SELECT id FROM brand_kits WHERE id = ?', b.brand_kit_id)) throw badRequest('Brand kit not found.', { brand_kit_id: 'Choose a saved brand kit.' });
      const now = isoNow(app);
      const newId = run(
        app.db,
        'INSERT INTO qr_codes (client_id, brand_kit_id, kind, label, fields, options, payload, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        b.client_id, b.brand_kit_id, b.kind, b.label, JSON.stringify(b.fields), JSON.stringify(options), built.payload, now, now
      ).lastInsertRowid;
      // Keep the list short: the newest 200 codes.
      run(app.db, 'DELETE FROM qr_codes WHERE id NOT IN (SELECT id FROM qr_codes ORDER BY updated_at DESC, id DESC LIMIT 200)');
      audit(app.db, now, { actor: me, action: 'qr_save', targetType: 'qr_code', targetId: newId, details: { kind: b.kind } });
      return newId;
    });
    return { code: present(getQr(app, id)) };
  });

  r.delete('/api/qr-codes/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      getQr(app, id);
      run(app.db, 'DELETE FROM qr_codes WHERE id = ?', id);
      audit(app.db, isoNow(app), { actor: me, action: 'qr_delete', targetType: 'qr_code', targetId: id });
    });
    return { ok: true };
  });
}
