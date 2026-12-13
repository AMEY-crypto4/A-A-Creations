// QR codes: payload builders (UPI, Wi-Fi escaping, vCard, WhatsApp, review), the SVG drawing and the saved-codes API.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import QRCode from 'qrcode';
import { qrPayload, upiPayload, vcardPayload, whatsappPayload, wifiEscape, wifiPayload, reviewPayload } from '../shared/qr.ts';
import { modulesPath, qrColoursCheck, qrSvg } from '../shared/qr-render.ts';
import { LOGO_FONTS, LOGO_KERNING } from '../shared/logo/font-data.ts';
import { Client, makeClient, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';

describe('payload builders', () => {
  test('UPI: pa, pn, optional am with 2 decimals, INR, note; VPA checked', () => {
    expect(upiPayload({ vpa: 'sample.shop@okaxis', payee: 'Sample Shop' }).payload).toBe('upi://pay?pa=sample.shop%40okaxis&pn=Sample%20Shop&cu=INR');
    expect(upiPayload({ vpa: 'example@upi', payee: 'A & B Traders', amount: '499.5', note: 'INV 2026-001' }).payload).toBe(
      'upi://pay?pa=example%40upi&pn=A%20%26%20B%20Traders&am=499.50&cu=INR&tn=INV%202026-001'
    );
    expect(upiPayload({ vpa: 'not-a-vpa', payee: 'X' })).toMatchObject({ field: 'vpa' });
    expect(upiPayload({ vpa: 'example@upi', payee: '' })).toMatchObject({ field: 'payee' });
    expect(upiPayload({ vpa: 'example@upi', payee: 'X', amount: '-5' })).toMatchObject({ field: 'amount' });
    expect(upiPayload({ vpa: 'example@upi', payee: 'X', amount: '12.345' })).toMatchObject({ field: 'amount' });
    expect(upiPayload({ vpa: 'example@upi', payee: 'X', amount: '300000' })).toMatchObject({ field: 'amount' });
  });

  test('Wi-Fi: special characters escaped per the spec, security types, hidden flag', () => {
    expect(wifiEscape('a;b,c:d"e\\f')).toBe('a\\;b\\,c\\:d\\"e\\\\f');
    expect(wifiPayload({ ssid: 'Cafe;Guest', security: 'WPA', password: 'pass:word,1' }).payload).toBe('WIFI:T:WPA;S:Cafe\\;Guest;P:pass\\:word\\,1;;');
    expect(wifiPayload({ ssid: 'Open Net', security: 'nopass', hidden: 'true' }).payload).toBe('WIFI:T:nopass;S:Open Net;H:true;;');
    expect(wifiPayload({ ssid: 'Old', security: 'WEP', password: 'abcde' }).payload).toBe('WIFI:T:WEP;S:Old;P:abcde;;');
    expect(wifiPayload({ ssid: 'Home', security: 'WPA', password: 'short' })).toMatchObject({ field: 'password' });
    expect(wifiPayload({ ssid: '', security: 'nopass' })).toMatchObject({ field: 'ssid' });
  });

  test('vCard 3.0 with CRLF lines and escaped values', () => {
    const v = vcardPayload({ name: 'Riya Sample', org: 'Sample, Gems; Co', phone: '+91 90000 12345', email: 'hello@example.com', url: 'https://example.com' }).payload ?? '';
    const lines = v.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCARD');
    expect(lines).toContain('VERSION:3.0');
    expect(lines).toContain('FN:Riya Sample');
    expect(lines).toContain('ORG:Sample\\, Gems\\; Co');
    expect(lines.some((l) => l.startsWith('TEL;TYPE=CELL:+91'))).toBe(true);
    expect(lines.at(-1)).toBe('END:VCARD');
    expect(vcardPayload({ name: '' })).toMatchObject({ field: 'name' });
  });

  test('WhatsApp uses wa.me with the number in digits and the message encoded', () => {
    expect(whatsappPayload({ phone: '+91 90000 12345', message: 'Hi! Price for 2 items?' }).payload).toBe('https://wa.me/919000012345?text=Hi!%20Price%20for%202%20items%3F');
    expect(whatsappPayload({ phone: '12' })).toMatchObject({ field: 'phone' });
  });

  test('Google review from a Place ID or a Google link only', () => {
    expect(reviewPayload({ place: 'ChIJN1t_tDeuEmsRUsoyG83frY4' }).payload).toBe('https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4');
    expect(reviewPayload({ place: 'https://g.page/r/abc123/review' }).payload).toBe('https://g.page/r/abc123/review');
    expect(reviewPayload({ place: 'https://evil.example/review' }).error).toBeTruthy();
    expect(qrPayload('phone', { phone: '+91 90000 12345' }).payload).toBe('tel:+919000012345');
    expect(qrPayload('url', { url: 'javascript:alert(1)' }).error).toBeTruthy();
  });
});

describe('QR drawing', () => {
  const set = { fonts: LOGO_FONTS, kerning: LOGO_KERNING };
  const code = QRCode.create('upi://pay?pa=example%40upi&pn=X&cu=INR', { errorCorrectionLevel: 'M' }).modules;
  const m = { size: code.size, isDark: (x: number, y: number) => code.get(y, x) === 1 };

  test('refuses light-on-dark and low contrast colours', () => {
    expect(qrColoursCheck('#000000', '#ffffff').ok).toBe(true);
    expect(qrColoursCheck('#ffffff', '#000000').ok).toBe(false);
    expect(qrColoursCheck('#9aa0aa', '#ffffff').ok).toBe(false);
  });

  test('draws every dark module once, with the quiet zone and an outlined caption', () => {
    const d = modulesPath(m, 4);
    const area = [...d.matchAll(/h(\d+)/g)].reduce((n, x) => n + Number(x[1]), 0);
    let dark = 0;
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) dark += m.isDark(x, y) ? 1 : 0;
    expect(area).toBe(dark);
    const r = qrSvg(m, { fg: '#14161f', bg: '#ffffff', quiet: 4, caption: 'Scan to pay' }, set, 1024);
    expect(r.svg).toContain(`viewBox="0 0 ${m.size + 8} `);
    expect(r.height).toBeGreaterThan(1024);
    expect(r.svg).not.toMatch(/<text|font-family/);
  });
});

describe('saved QR codes API', () => {
  let t: TestServer;
  let c: Client;
  beforeAll(async () => {
    ({ t, c } = await signedIn());
  });
  afterAll(async () => {
    await t.close();
  });
  const options = { level: 'M', fg: '#14161f', bg: '#ffffff', quiet: 4, size: 2048, caption: 'Scan to pay' };

  test('needs a session', async () => {
    const anon = new Client(t);
    expect((await anon.get('/api/qr-codes')).status).toBe(401);
    expect((await anon.post('/api/qr-codes', {})).status).toBe(401);
  });

  test('saves with the payload rebuilt on the server, lists per client, deletes', async () => {
    const clientId = await makeClient(c);
    const res = await c.post('/api/qr-codes', { client_id: clientId, kind: 'upi', label: 'Counter', fields: { vpa: 'example@upi', payee: 'Sample Shop', amount: '250' }, options });
    expect(res.status, res.text).toBe(200);
    expect(res.json.code.payload).toBe('upi://pay?pa=example%40upi&pn=Sample%20Shop&am=250.00&cu=INR');
    expect((await c.get(`/api/qr-codes?client=${clientId}`)).json.codes).toHaveLength(1);
    expect((await c.del(`/api/qr-codes/${res.json.code.id}`)).status).toBe(200);
    expect((await c.get(`/api/qr-codes?client=${clientId}`)).json.codes).toHaveLength(0);
  });

  test('refuses invalid fields and unreadable colours', async () => {
    const bad = await c.post('/api/qr-codes', { kind: 'upi', fields: { vpa: 'nope', payee: 'X' }, options });
    expect(bad.status).toBe(400);
    expect(bad.json.error.fields['fields.vpa']).toBeTruthy();
    const pale = await c.post('/api/qr-codes', { kind: 'text', fields: { text: 'hello' }, options: { ...options, fg: '#ffffff', bg: '#111111' } });
    expect(pale.status).toBe(400);
    const big = await c.post('/api/qr-codes', { kind: 'text', fields: { text: 'hello' }, options: { ...options, size: 9000 } });
    expect(big.status).toBe(400);
  });
});
