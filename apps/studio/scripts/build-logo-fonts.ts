// Builds apps/studio/shared/logo/font-data.ts: static glyph outlines (SVG path data, 1000 units per em, y up)
// for the logo fonts, taken from the variable WOFF2 files that are already installed for the site and Studio
// (@fontsource-variable/*, all SIL Open Font License 1.1). Logos are drawn from these outlines, so a downloaded
// SVG has no <text> and no font dependency: it looks the same on every computer and in CorelDRAW/Illustrator.
//
// Run from the repo root after changing the font list:  node apps/studio/scripts/build-logo-fonts.ts
//
// Reads fonts with `fontkitten` (MIT), which is installed as a dependency of Astro. It is only needed to run this
// script, never by Studio itself. fontkitten 1.0.3 cannot apply variations to WOFF2 fonts, so this script applies
// the gvar deltas itself through fontkitten's GlyphVariationProcessor (simple glyphs, composites and the phantom
// points that carry the advance width).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const OUT = path.join(ROOT, 'apps', 'studio', 'shared', 'logo', 'font-data.ts');
const require = createRequire(path.join(ROOT, 'package.json'));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const fk: { create: (b: Buffer) => Any } = await import(pathToFileURL(require.resolve('fontkitten')).href);

interface Spec {
  id: string;
  label: string;
  family: string;
  file: string;
  axes: Record<string, number>;
  /** Short description for the font picker. */
  note: string;
  licence: string;
  source: string;
}

const OFL = 'SIL Open Font License 1.1';
const SPECS: Spec[] = [
  { id: 'inter-light', label: 'Inter Display Light', family: 'Inter', file: 'inter/files/inter-latin-opsz-normal.woff2', axes: { wght: 300, opsz: 32 }, note: 'Calm, refined', licence: OFL, source: 'https://github.com/rsms/inter' },
  { id: 'inter-semibold', label: 'Inter Display SemiBold', family: 'Inter', file: 'inter/files/inter-latin-opsz-normal.woff2', axes: { wght: 600, opsz: 32 }, note: 'Clear, modern', licence: OFL, source: 'https://github.com/rsms/inter' },
  { id: 'inter-black', label: 'Inter Display ExtraBold', family: 'Inter', file: 'inter/files/inter-latin-opsz-normal.woff2', axes: { wght: 800, opsz: 32 }, note: 'Strong, bold', licence: OFL, source: 'https://github.com/rsms/inter' },
  { id: 'bricolage-light', label: 'Bricolage Grotesque Light', family: 'Bricolage Grotesque', file: 'bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2', axes: { wght: 300, opsz: 96, wdth: 100 }, note: 'Elegant, airy', licence: OFL, source: 'https://github.com/ateliertriay/bricolage' },
  { id: 'bricolage-bold', label: 'Bricolage Grotesque Bold', family: 'Bricolage Grotesque', file: 'bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2', axes: { wght: 700, opsz: 96, wdth: 100 }, note: 'Friendly, characterful', licence: OFL, source: 'https://github.com/ateliertriay/bricolage' },
  { id: 'bricolage-condensed', label: 'Bricolage Grotesque Condensed', family: 'Bricolage Grotesque', file: 'bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2', axes: { wght: 600, opsz: 96, wdth: 75 }, note: 'Tall, poster-like', licence: OFL, source: 'https://github.com/ateliertriay/bricolage' },
  { id: 'instrument-medium', label: 'Instrument Sans Medium', family: 'Instrument Sans', file: 'instrument-sans/files/instrument-sans-latin-standard-normal.woff2', axes: { wght: 500, wdth: 100 }, note: 'Neat, professional', licence: OFL, source: 'https://github.com/Instrument/instrument-sans' },
  { id: 'instrument-condensed', label: 'Instrument Sans Condensed Bold', family: 'Instrument Sans', file: 'instrument-sans/files/instrument-sans-latin-standard-normal.woff2', axes: { wght: 700, wdth: 75 }, note: 'Compact, confident', licence: OFL, source: 'https://github.com/Instrument/instrument-sans' },
  { id: 'mono-medium', label: 'JetBrains Mono Medium', family: 'JetBrains Mono', file: 'jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', axes: { wght: 500 }, note: 'Technical, precise', licence: OFL, source: 'https://github.com/JetBrains/JetBrainsMono' }
];

/** Printable ASCII plus a few typographic extras that business names use. */
const CHARS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), '’', '‘', '“', '”', '–', '—', '·', '•', '₹', 'é', 'É'];

interface Pt {
  x: number;
  y: number;
  onCurve: boolean;
}

function load(spec: Spec) {
  const buf = readFileSync(path.join(ROOT, 'node_modules', '@fontsource-variable', spec.file));
  const base = fk.create(buf);
  base.getGlyph(0); // decodes the WOFF2 glyf table at the default instance
  const coords = (base.fvar.axis as Any[]).map((a: Any) => {
    const tag = String(a.axisTag).trim();
    return tag in spec.axes ? Math.max(a.minValue, Math.min(a.maxValue, spec.axes[tag] as number)) : a.defaultValue;
  });
  const varied = new base.constructor(new base.stream.constructor(buf), coords);
  const vp = varied._variationProcessor;
  const sample = (base._transformedGlyphs as Any[]).find((g: Any) => g && g.points);
  const PointC = sample.points[0].constructor;
  const point = (x: number, y: number, onCurve: boolean, end: boolean) => new PointC(onCurve, end, x, y);
  const phantom = (x: number) => point(x, 0, false, true);
  const cache = new Map<number, { contours: Pt[][]; advance: number }>();

  function glyph(gid: number): { contours: Pt[][]; advance: number } {
    const hit = cache.get(gid);
    if (hit) return hit;
    const g = base._transformedGlyphs[gid];
    const m = base.getGlyph(gid)._getMetrics();
    let out: { contours: Pt[][]; advance: number };
    if (!g || !g.numberOfContours) {
      const ph = [phantom(0), phantom(m.advanceWidth), phantom(0), phantom(0)];
      vp.transformPoints(gid, ph);
      out = { contours: [], advance: ph[1].x - ph[0].x };
    } else if (g.numberOfContours > 0) {
      const pts = (g.points as Any[]).map((p: Any) => p.copy());
      const xMin = Math.min(...pts.map((p: Any) => p.x as number));
      const all = [...pts, phantom(xMin - m.leftBearing), phantom(xMin - m.leftBearing + m.advanceWidth), phantom(0), phantom(0)];
      vp.transformPoints(gid, all);
      const ph = all.slice(pts.length);
      const shift = ph[0].x as number;
      const contours: Pt[][] = [];
      let cur: Pt[] = [];
      for (const p of all.slice(0, pts.length)) {
        cur.push({ x: p.x - shift, y: p.y, onCurve: p.onCurve });
        if (p.endContour) {
          contours.push(cur);
          cur = [];
        }
      }
      out = { contours, advance: ph[1].x - ph[0].x };
    } else {
      const comps = g.components as Any[];
      const all = [...comps.map((c: Any) => point(c.dx, c.dy, true, true)), phantom(0), phantom(m.advanceWidth), phantom(0), phantom(0)];
      vp.transformPoints(gid, all);
      const ph = all.slice(comps.length);
      const contours: Pt[][] = [];
      comps.forEach((c: Any, i: number) => {
        const sub = glyph(c.glyphID);
        const off = all[i];
        for (const ct of sub.contours) {
          contours.push(ct.map((p) => ({ x: p.x * c.scaleX + p.y * c.scale01 + off.x - ph[0].x, y: p.y * c.scaleY + p.x * c.scale10 + off.y, onCurve: p.onCurve })));
        }
      });
      out = { contours, advance: ph[1].x - ph[0].x };
    }
    cache.set(gid, out);
    return out;
  }
  return { base, varied, glyph };
}

const r = (n: number) => Math.round(n);

/**
 * Pair kerning (GPOS lookup type 2, formats 1 and 2, also inside type 9 extensions) of the 'kern' feature, for
 * the glyphs we keep. Values are the default instance's (variation deltas are left out: a small difference).
 */
function kerning(base: Any, gids: Map<number, string>): Record<string, number> {
  const t = base.directory.tables.GPOS;
  if (!t) return {};
  const s = base._getTableStream('GPOS');
  const bytes: Uint8Array = s.buffer;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const g0 = s.pos as number;
  const u16 = (o: number) => dv.getUint16(o);
  const i16 = (o: number) => dv.getInt16(o);
  const u32 = (o: number) => dv.getUint32(o);
  const coverage = (o: number): Map<number, number> => {
    const m = new Map<number, number>();
    if (u16(o) === 1) for (let i = 0; i < u16(o + 2); i++) m.set(u16(o + 4 + i * 2), i);
    else
      for (let i = 0; i < u16(o + 2); i++) {
        const rr = o + 4 + i * 6;
        for (let g = u16(rr); g <= u16(rr + 2); g++) m.set(g, u16(rr + 4) + g - u16(rr));
      }
    return m;
  };
  const classDef = (o: number) => (gid: number): number => {
    if (u16(o) === 1) {
      const start = u16(o + 2);
      return gid >= start && gid < start + u16(o + 4) ? u16(o + 6 + (gid - start) * 2) : 0;
    }
    for (let i = 0; i < u16(o + 2); i++) {
      const rr = o + 4 + i * 6;
      if (gid >= u16(rr) && gid <= u16(rr + 2)) return u16(rr + 4);
    }
    return 0;
  };
  const vrSize = (fmt: number) => {
    let n = 0;
    for (let b = fmt; b; b >>= 1) n += b & 1;
    return n * 2;
  };
  /** XAdvance from a value record, or 0. */
  const xAdv = (o: number, fmt: number) => (fmt & 4 ? i16(o + (fmt & 1 ? 2 : 0) + (fmt & 2 ? 2 : 0)) : 0);
  const featureList = g0 + u16(g0 + 6);
  const lookupList = g0 + u16(g0 + 8);
  const lookups = new Set<number>();
  for (let i = 0; i < u16(featureList); i++) {
    const rec = featureList + 2 + i * 6;
    const tag = String.fromCharCode(...bytes.subarray(rec, rec + 4));
    if (tag !== 'kern') continue;
    const f = featureList + u16(rec + 4);
    for (let k = 0; k < u16(f + 2); k++) lookups.add(u16(f + 4 + k * 2));
  }
  const out: Record<string, number> = {};
  const done = new Set<string>();
  const list = [...gids.keys()];
  for (const li of [...lookups].sort((a, b) => a - b)) {
    const lk = lookupList + u16(lookupList + 2 + li * 2);
    for (let si = 0; si < u16(lk + 4); si++) {
      let type = u16(lk);
      let st = lk + u16(lk + 6 + si * 2);
      if (type === 9) {
        type = u16(st + 2);
        st = st + u32(st + 4);
      }
      if (type !== 2) continue;
      const fmt = u16(st);
      const cov = coverage(st + u16(st + 2));
      const vf1 = u16(st + 4);
      const vf2 = u16(st + 6);
      const recSize = vrSize(vf1) + vrSize(vf2);
      for (const left of list) {
        const ci = cov.get(left);
        if (ci === undefined) continue;
        for (const right of list) {
          const key = `${gids.get(left)}${gids.get(right)}`;
          if (done.has(key)) continue;
          let value: number | null = null;
          if (fmt === 1) {
            const ps = st + u16(st + 10 + ci * 2);
            for (let k = 0; k < u16(ps); k++) {
              const pr = ps + 2 + k * (2 + recSize);
              if (u16(pr) === right) {
                value = xAdv(pr + 2, vf1);
                break;
              }
            }
            if (value === null) continue; // format 1: try the next subtable
          } else if (fmt === 2) {
            const c1 = classDef(st + u16(st + 8))(left);
            const c2 = classDef(st + u16(st + 10))(right);
            const c2Count = u16(st + 14);
            value = xAdv(st + 16 + (c1 * c2Count + c2) * recSize, vf1);
          } else continue;
          done.add(key);
          if (value) out[key] = value;
        }
      }
    }
  }
  return out;
}

/** One TrueType (quadratic) contour as compact path data: implied on-curve points become explicit. */
function contourPath(ct: Pt[], s: number): string {
  const n = ct.length;
  if (!n) return '';
  let start = ct.findIndex((p) => p.onCurve);
  const pts = ct.map((p) => ({ x: r(p.x * s), y: r(p.y * s), onCurve: p.onCurve }));
  let first: { x: number; y: number };
  if (start < 0) {
    start = 0;
    first = { x: r(((pts[0] as Pt).x + (pts[1] as Pt).x) / 2), y: r(((pts[0] as Pt).y + (pts[1] as Pt).y) / 2) };
  } else first = pts[start] as Pt;
  let d = `M${first.x} ${first.y}`;
  let ctrl: Pt | null = null;
  for (let i = 1; i <= n; i++) {
    const p = pts[(start + i) % n] as Pt;
    if (i === n && p === pts[start] && !ctrl) break;
    if (p.onCurve) {
      d += ctrl ? `Q${ctrl.x} ${ctrl.y} ${p.x} ${p.y}` : `L${p.x} ${p.y}`;
      ctrl = null;
    } else {
      if (ctrl) d += `Q${ctrl.x} ${ctrl.y} ${r((ctrl.x + p.x) / 2)} ${r((ctrl.y + p.y) / 2)}`;
      ctrl = p;
    }
  }
  if (ctrl) d += `Q${ctrl.x} ${ctrl.y} ${first.x} ${first.y}`;
  return `${d}Z`;
}

const kern: Record<string, Record<string, number>> = {};
const fonts = SPECS.map((spec) => {
  const { base, glyph } = load(spec);
  const s = 1000 / base.unitsPerEm;
  const glyphs: Record<string, [number, string]> = {};
  const gids = new Map<number, string>();
  for (const ch of CHARS) {
    const cp = ch.codePointAt(0) as number;
    if (!base.hasGlyphForCodePoint(cp)) continue;
    const gid = base.glyphForCodePoint(cp).id as number;
    if (ch !== ' ') gids.set(gid, ch);
    const g = glyph(gid);
    glyphs[ch] = [r(g.advance * s), g.contours.map((c) => contourPath(c, s)).join('')];
  }
  if (!kern[spec.family]) {
    const pairs = kerning(base, gids);
    kern[spec.family] = Object.fromEntries(Object.entries(pairs).map(([k, v]) => [k, r(v * s)]).filter(([, v]) => Math.abs(v as number) >= 6));
  }
  const os2 = base['OS/2'];
  return {
    id: spec.id,
    label: spec.label,
    family: spec.family,
    note: spec.note,
    licence: spec.licence,
    source: spec.source,
    copyright: String(base.copyright ?? '').replace(/\s+/g, ' ').trim(),
    weight: spec.axes.wght ?? 400,
    capHeight: r((base.capHeight || os2.capHeight) * s),
    xHeight: r((base.xHeight || os2.xHeight) * s),
    ascent: r(base.ascent * s),
    descent: r(base.descent * s),
    glyphs
  };
});

const header = `// GENERATED by apps/studio/scripts/build-logo-fonts.ts. Do not edit by hand.
// Glyph outlines for logo text (1000 units per em, y up, origin on the baseline). Each entry: [advance, path].
// Fonts: ${[...new Set(SPECS.map((x) => x.family))].join(', ')}. All ${OFL} (https://openfontlicense.org).
import type { LogoFont } from './types.ts';

export const LOGO_FONTS: LogoFont[] = `;
const kernOut = `\n\n/** Pair kerning per family (units of 1000 per em) from each font's GPOS 'kern' feature, default instance. */\nexport const LOGO_KERNING: Record<string, Record<string, number>> = ${JSON.stringify(kern)};\n`;
writeFileSync(OUT, `${header}${JSON.stringify(fonts)};${kernOut}`);
const size = Buffer.byteLength(JSON.stringify(fonts)) + Buffer.byteLength(JSON.stringify(kern));
console.log(`Wrote ${OUT} (${fonts.length} fonts, ${(size / 1024).toFixed(0)} KB)`);
