// Logo & brand kit: text is outlines (no <text>, no fonts), every variant renders, names are escaped, palettes
// pass contrast, and the brand-kit API validates settings, regenerates SVG on the server and needs a session.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { LOGO_FONTS, LOGO_KERNING } from '../shared/logo/font-data.ts';
import { renderAll, renderLogo } from '../shared/logo/render.ts';
import { concepts, defaultSettings } from '../shared/logo/concepts.ts';
import { autoInitials } from '../shared/logo/mark.ts';
import { contrastChecks, fixContrast, INDUSTRY_PALETTES } from '../shared/logo/palettes.ts';
import { LOGO_FONT_IDS } from '../shared/logo/types.ts';
import { brandGuideHtml, coloursText } from '../shared/logo/kit.ts';
import { svgProblem } from '../server/sitegen/images.ts';
import { Client, makeClient, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';

const set = { fonts: LOGO_FONTS, kerning: LOGO_KERNING };

describe('logo engine', () => {
  test('every font id has outlines for letters and digits', () => {
    expect(LOGO_FONTS.map((f) => f.id).sort()).toEqual([...LOGO_FONT_IDS].sort());
    for (const f of LOGO_FONTS) for (const ch of 'AZaz09&') expect(f.glyphs[ch], `${f.id} ${ch}`).toBeTruthy();
    expect(LOGO_KERNING.Inter?.AV).toBeLessThan(0);
  });

  test('all concepts and variants render as outlines only', () => {
    for (const industry of ['jewellers', 'clinics', 'shops', 'other']) {
      for (const s of concepts('Ratnam Jewellers', 'Since 1998', industry)) {
        const all = renderAll(set, s);
        for (const r of Object.values(all)) {
          expect(r.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
          expect(r.svg).not.toMatch(/<text|<image|<script|font-family|href=|@import|url\((?!#)/i);
          expect(r.width).toBeGreaterThan(0);
          // The site generator accepts the kit logo as an upload.
          expect(svgProblem(r.svg)).toBe('');
        }
        expect(all.avatar.width).toBe(640);
      }
    }
  });

  test('one-colour version cuts out through a mask; reversed sits on the dark colour', () => {
    const s = { ...defaultSettings('Mehta Clinic', '', 'clinics'), frameStyle: 'solid' as const, frame: 'circle' as const };
    const mono = renderLogo(set, s, 'mono', { idPrefix: 't' }).svg;
    expect(mono).toContain('<mask id="t-cut"');
    expect(new Set(mono.match(/#[0-9a-f]{6}/g)).size).toBe(1);
    expect(renderLogo(set, s, 'reversed').svg).toContain(`fill="${s.colors.dark}"`);
  });

  test('names are escaped in the title and the brand guide', () => {
    const s = defaultSettings('Tom & <Jerry> "Shop"', 'Best <b>deals</b>', 'shops');
    const svg = renderLogo(set, s, 'full').svg;
    expect(svg).toContain('<title>Tom &amp; &lt;Jerry&gt; &quot;Shop&quot;</title>');
    const html = brandGuideHtml(set, s, '2026-12-12');
    expect(html).not.toContain('<Jerry>');
    expect(html).not.toContain('<b>deals');
    expect(coloursText(s)).toContain(s.colors.primary);
  });

  test('initials skip titles and small words', () => {
    expect(autoInitials('Ratnam Jewellers')).toBe('RJ');
    expect(autoInitials('Dr. Mehta Dental Care')).toBe('MD');
    expect(autoInitials('The Book Nook')).toBe('BN');
    expect(autoInitials('Zara')).toBe('Z');
  });

  test('every shipped palette passes the text checks; fixContrast repairs a weak palette', () => {
    for (const list of Object.values(INDUSTRY_PALETTES)) {
      for (const p of list) {
        const checks = contrastChecks(p.colors);
        for (const id of ['name', 'tagline', 'mark', 'reversed']) expect(checks.find((c) => c.id === id)?.pass, `${p.id} ${id}`).toBe(true);
      }
    }
    const weak = { primary: '#f5d76e', accent: '#ffe9a8', ink: '#999999', light: '#ffffff', dark: '#dddddd' };
    expect(contrastChecks(fixContrast(weak)).filter((c) => !c.pass && c.id !== 'mark' && c.id !== 'accent-dark')).toEqual([]);
  });
});

describe('brand kit API', () => {
  let t: TestServer;
  let c: Client;
  beforeAll(async () => {
    ({ t, c } = await signedIn());
  });
  afterAll(async () => {
    await t.close();
  });

  test('needs a session', async () => {
    const anon = new Client(t);
    expect((await anon.get('/api/brand-kits')).status).toBe(401);
    expect((await anon.post('/api/brand-kits', {})).status).toBe(401);
  });

  test('saves a kit per client, draws the SVG on the server, lists it for other tools', async () => {
    const clientId = await makeClient(c);
    const settings = concepts('Ratnam Jewellers', 'Since 1998', 'jewellers')[0];
    const res = await c.post('/api/brand-kits', { client_id: clientId, settings, svg: '<svg><script>alert(1)</script></svg>' });
    expect(res.status, res.text).toBe(200);
    expect(res.json.kit.svg).toMatch(/^<svg xmlns/);
    expect(res.json.kit.svg).not.toContain('script');
    const list = await c.get(`/api/brand-kits?client=${clientId}`);
    expect(list.json.kits).toHaveLength(1);
    expect(Object.values(list.json.kits[0])[0]).toMatch(/^<svg/);
    const file = await c.get(`/api/brand-kits/${res.json.kit.id}/svg?variant=mono`);
    expect(file.headers['content-type']).toContain('image/svg+xml');
    const upd = await c.put(`/api/brand-kits/${res.json.kit.id}`, { client_id: clientId, settings: { ...settings, layout: 'badge' } });
    expect(upd.json.kit.settings.layout).toBe('badge');
    expect((await c.del(`/api/brand-kits/${res.json.kit.id}`)).status).toBe(200);
  });

  test('refuses bad settings: unknown font, bad colour, characters the fonts cannot draw', async () => {
    const s = defaultSettings('Shop', '', 'shops');
    expect((await c.post('/api/brand-kits', { settings: { ...s, font: 'comic-sans' } })).status).toBe(400);
    expect((await c.post('/api/brand-kits', { settings: { ...s, colors: { ...s.colors, primary: 'red' } } })).status).toBe(400);
    const hindi = await c.post('/api/brand-kits', { settings: { ...s, name: 'रत्नम ज्वेलर्स' } });
    expect(hindi.status).toBe(400);
    expect(hindi.json.error.fields.name).toMatch(/cannot draw/);
  });
});
