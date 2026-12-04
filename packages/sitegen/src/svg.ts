// SVG artwork for generated sites: category placeholder illustrations (used when an item has
// no photo), the hero illustration and the monogram favicon. Each is a separate .svg file in
// the theme's colours, so pages never need inline styles. Jewellery placeholders follow the
// item's metal and stone attributes (rose-gold ring with ruby, silver chain, pearl pendant...).
import { escapeHtml } from '@aa/core';
import { mix, type Palette } from './theme.ts';

export type PlaceholderKind =
  | 'ring' | 'necklace' | 'earrings' | 'bangle' | 'pendant' | 'chain' | 'sparkle'
  | 'stethoscope' | 'consultation' | 'test' | 'package' | 'vaccine' | 'procedure'
  | 'bag' | 'box' | 'basket' | 'jar' | 'pot' | 'bottle' | 'gift' | 'diya' | 'tag'
  | 'plate' | 'cup' | 'scissors' | 'tools' | 'briefcase' | 'book';

const JEWELLERY: ReadonlySet<PlaceholderKind> = new Set(['ring', 'necklace', 'earrings', 'bangle', 'pendant', 'chain', 'sparkle']);
export function isJewelleryKind(kind: PlaceholderKind): boolean {
  return JEWELLERY.has(kind);
}

export type MetalId = 'gold' | 'rose' | 'white';
export type GemId = 'diamond' | 'ruby' | 'emerald' | 'sapphire' | 'pearl' | 'none';

interface Tone {
  light: string;
  base: string;
  dark: string;
}

const METALS: Record<MetalId, Tone> = {
  gold: { light: '#f6e3a1', base: '#cfa443', dark: '#8a6516' },
  rose: { light: '#f6d0c0', base: '#c98469', dark: '#8b4a35' },
  white: { light: '#f4f6f8', base: '#b5bcc6', dark: '#6a7280' }
};

const GEMS: Record<Exclude<GemId, 'none'>, Tone> = {
  diamond: { light: '#ffffff', base: '#dceefa', dark: '#86a7bf' },
  ruby: { light: '#ff9aa9', base: '#c2203f', dark: '#6e0f22' },
  emerald: { light: '#9ff0c8', base: '#169464', dark: '#0b4f35' },
  sapphire: { light: '#a9c6ff', base: '#2753b8', dark: '#132c66' },
  pearl: { light: '#ffffff', base: '#f1e8d8', dark: '#b9ab92' }
};

/** Metal tone from an item's attributes ("Rose gold", "Silver", "Platinum", "22K Gold"...). */
export function metalFor(attrs: Record<string, string> | undefined): MetalId {
  const text = Object.values(attrs ?? {}).join(' ').toLowerCase();
  if (/rose/.test(text)) return 'rose';
  if (/silver|platinum|white gold|sterling|925/.test(text)) return 'white';
  return 'gold';
}

/** Stone from an item's attributes. */
export function gemFor(attrs: Record<string, string> | undefined): GemId {
  const stone = (attrs?.stone ?? attrs?.stones ?? attrs?.gem ?? '').toLowerCase();
  const all = Object.values(attrs ?? {}).join(' ').toLowerCase();
  const text = stone || all;
  if (/ruby|red|garnet/.test(text)) return 'ruby';
  if (/emerald|green/.test(text)) return 'emerald';
  if (/sapphire|blue/.test(text)) return 'sapphire';
  if (/pearl|moti/.test(text)) return 'pearl';
  if (/diamond|solitaire|zircon|cz|polki|kundan|stone|moissanite|crystal/.test(text)) return 'diamond';
  return 'none';
}

const n = (v: number) => (Math.round(v * 10) / 10).toString();

function bezier(p: number[], t: number): [number, number] {
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] = p;
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3];
}

function grad(id: string, t: Tone, diagonal = true): string {
  const dir = diagonal ? 'x1="0" y1="0" x2="1" y2="1"' : 'x1="0" y1="0" x2="0" y2="1"';
  return `<linearGradient id="${id}" ${dir}><stop offset="0" stop-color="${t.light}"/><stop offset=".45" stop-color="${t.base}"/><stop offset="1" stop-color="${t.dark}"/></linearGradient>`;
}

interface JewelCtx {
  id: string;
  metal: Tone;
  gem: Tone | null;
  pearl: boolean;
}

function gemShape(c: JewelCtx, cx: number, cy: number, s: number): string {
  // A brilliant-cut stone seen from the side, or a pearl.
  if (c.pearl || !c.gem) {
    const g = c.gem ?? c.metal;
    return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(18 * s)}" fill="url(#${c.id}p)" stroke="${g.dark}" stroke-width="${n(1.5 * s)}"/>` +
      `<ellipse cx="${n(cx - 6 * s)}" cy="${n(cy - 7 * s)}" rx="${n(5 * s)}" ry="${n(4 * s)}" fill="#fff" opacity=".75"/>`;
  }
  const p = (dx: number, dy: number) => `${n(cx + dx * s)},${n(cy + dy * s)}`;
  return `<polygon points="${p(-32, -6)} ${p(-18, -22)} ${p(18, -22)} ${p(32, -6)} ${p(0, 34)}" fill="url(#${c.id}g)" stroke="${c.gem.dark}" stroke-width="${n(2 * s)}" stroke-linejoin="round"/>` +
    `<path d="M${p(-32, -6)}H${n(cx + 32 * s)}M${p(-18, -22)}L${p(-10, -6)}L${p(0, -22)}L${p(10, -6)}L${p(18, -22)}M${p(-10, -6)}L${p(0, 34)}L${p(10, -6)}" fill="none" stroke="${c.gem.dark}" stroke-width="${n(1.2 * s)}" opacity=".7"/>` +
    `<polygon points="${p(-14, -18)} ${p(0, -20)} ${p(-4, -9)}" fill="#fff" opacity=".7"/>`;
}

function sparkle(cx: number, cy: number, r: number, fill: string, opacity = 1): string {
  const k = r * 0.22;
  return `<path d="M${n(cx)} ${n(cy - r)}Q${n(cx + k)} ${n(cy - k)} ${n(cx + r)} ${n(cy)}Q${n(cx + k)} ${n(cy + k)} ${n(cx)} ${n(cy + r)}Q${n(cx - k)} ${n(cy + k)} ${n(cx - r)} ${n(cy)}Q${n(cx - k)} ${n(cy - k)} ${n(cx)} ${n(cy - r)}Z" fill="${fill}" opacity="${opacity}"/>`;
}

function jewelDefs(c: JewelCtx): string {
  const g = c.gem ?? c.metal;
  return grad(`${c.id}m`, c.metal) + (c.gem ? grad(`${c.id}g`, c.gem) : '') +
    `<radialGradient id="${c.id}p" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${g.light}"/><stop offset=".6" stop-color="${g.base}"/><stop offset="1" stop-color="${g.dark}"/></radialGradient>`;
}

function drawJewel(kind: PlaceholderKind, c: JewelCtx): string {
  const M = `url(#${c.id}m)`;
  const m = c.metal;
  switch (kind) {
    case 'ring': {
      return `<circle cx="200" cy="250" r="74" fill="none" stroke="${m.dark}" stroke-width="17"/>` +
        `<circle cx="200" cy="250" r="74" fill="none" stroke="${M}" stroke-width="13"/>` +
        `<path d="M136 214A74 74 0 0 1 196 176" fill="none" stroke="${m.light}" stroke-width="3" stroke-linecap="round" opacity=".9"/>` +
        `<path d="M184 182L190 150M216 182L210 150" stroke="${m.dark}" stroke-width="6" stroke-linecap="round"/>` +
        (c.gem ? gemShape(c, 200, 132, 1) : `<ellipse cx="200" cy="172" rx="30" ry="12" fill="${M}" stroke="${m.dark}" stroke-width="2"/>`) +
        sparkle(250, 104, 12, m.light);
    }
    case 'necklace': {
      const curve = [112, 92, 118, 252, 282, 252, 288, 92];
      let beads = '';
      for (let t = 0.03; t <= 0.97; t += 0.034) {
        if (Math.abs(t - 0.5) < 0.04) continue;
        const [x, y] = bezier(curve, t);
        const big = c.pearl;
        beads += `<circle cx="${n(x)}" cy="${n(y)}" r="${big ? 6.5 : 4.6}" fill="${big ? `url(#${c.id}p)` : (Math.round(t * 30) % 2 ? m.light : m.base)}" stroke="${big ? (c.gem ?? m).dark : m.dark}" stroke-width=".9"/>`;
      }
      const side = (t: number) => {
        const [x, y] = bezier(curve, t);
        return c.gem && !c.pearl
          ? `<circle cx="${n(x)}" cy="${n(y + 4)}" r="8" fill="url(#${c.id}g)" stroke="${m.dark}" stroke-width="2.5"/>`
          : `<circle cx="${n(x)}" cy="${n(y + 3)}" r="6" fill="${M}" stroke="${m.dark}" stroke-width="1.5"/>`;
      };
      const dropFill = c.gem ? (c.pearl ? `url(#${c.id}p)` : `url(#${c.id}g)`) : M;
      return beads + side(0.3) + side(0.7) +
        `<circle cx="200" cy="222" r="7" fill="none" stroke="${m.dark}" stroke-width="3"/>` +
        `<path d="M200 230C226 256 226 288 200 300C174 288 174 256 200 230Z" fill="${dropFill}" stroke="${m.base}" stroke-width="5" stroke-linejoin="round"/>` +
        `<path d="M200 230C226 256 226 288 200 300C174 288 174 256 200 230Z" fill="none" stroke="${m.dark}" stroke-width="1.2"/>` +
        `<ellipse cx="192" cy="258" rx="5" ry="9" fill="#fff" opacity=".55"/>` +
        sparkle(262, 118, 11, m.light);
    }
    case 'earrings': {
      const one = (cx: number) => {
        const dots: string[] = [];
        for (let i = -3; i <= 3; i++) {
          const x = cx + i * 10;
          const fill = c.gem && i % 2 === 0 ? (c.pearl ? `url(#${c.id}p)` : `url(#${c.id}g)`) : m.base;
          dots.push(`<path d="M${n(x)} 222V232" stroke="${m.dark}" stroke-width="1.5"/><circle cx="${n(x)}" cy="236" r="${c.pearl ? 5 : 4.2}" fill="${fill}" stroke="${m.dark}" stroke-width=".9"/>`);
        }
        return `<circle cx="${cx}" cy="126" r="11" fill="${c.gem ? (c.pearl ? `url(#${c.id}p)` : `url(#${c.id}g)`) : M}" stroke="${m.dark}" stroke-width="3"/>` +
          `<path d="M${cx} 137V160" stroke="${m.dark}" stroke-width="3"/>` +
          `<circle cx="${cx}" cy="166" r="8" fill="${M}" stroke="${m.dark}" stroke-width="1.5"/>` +
          `<path d="M${cx - 37} 216C${cx - 37} 170 ${cx + 37} 170 ${cx + 37} 216Z" fill="${M}" stroke="${m.dark}" stroke-width="2" stroke-linejoin="round"/>` +
          `<path d="M${cx - 24} 194C${cx - 14} 180 ${cx + 14} 180 ${cx + 24} 194" fill="none" stroke="${m.light}" stroke-width="2" opacity=".9"/>` +
          `<rect x="${cx - 39}" y="212" width="78" height="9" rx="4.5" fill="${m.dark}"/>` +
          (c.gem && !c.pearl ? `<circle cx="${cx}" cy="203" r="6" fill="url(#${c.id}g)" stroke="${m.dark}" stroke-width="1.2"/>` : '') +
          dots.join('');
      };
      return `<g transform="translate(0 34)">${one(140) + one(260)}</g>` + sparkle(200, 132, 9, m.light);
    }
    case 'bangle': {
      const band = (cy: number) =>
        `<ellipse cx="200" cy="${cy}" rx="110" ry="46" fill="none" stroke="${m.dark}" stroke-width="22"/>` +
        `<ellipse cx="200" cy="${cy}" rx="110" ry="46" fill="none" stroke="${M}" stroke-width="17"/>` +
        `<path d="M98 ${cy - 6}A110 46 0 0 1 302 ${cy - 6}" fill="none" stroke="${m.light}" stroke-width="2.5" opacity=".9"/>`;
      let studs = '';
      for (const deg of [28, 52, 76, 104, 128, 152]) {
        const a = (deg * Math.PI) / 180;
        const x = 200 + 110 * Math.cos(a);
        const y = 206 + 46 * Math.sin(a);
        studs += c.gem
          ? `<circle cx="${n(x)}" cy="${n(y)}" r="6" fill="${c.pearl ? `url(#${c.id}p)` : `url(#${c.id}g)`}" stroke="${m.dark}" stroke-width="1.5"/>`
          : `<circle cx="${n(x)}" cy="${n(y)}" r="3.2" fill="${m.light}"/>`;
      }
      return band(250) + band(206) + studs + sparkle(290, 130, 11, m.light);
    }
    case 'pendant': {
      const inner = c.gem
        ? `<ellipse cx="200" cy="262" rx="24" ry="32" fill="${c.pearl ? `url(#${c.id}p)` : `url(#${c.id}g)`}" stroke="${(c.gem).dark}" stroke-width="1.5"/>`
        : `<ellipse cx="200" cy="262" rx="24" ry="32" fill="${m.light}" stroke="${m.dark}" stroke-width="1.5"/><path d="M200 238V286M182 262H218" stroke="${m.base}" stroke-width="2"/>`;
      let dots = '';
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        dots += `<circle cx="${n(200 + 33 * Math.cos(a))}" cy="${n(262 + 42 * Math.sin(a))}" r="2.6" fill="${m.light}"/>`;
      }
      return `<path d="M126 80L194 198M274 80L206 198" stroke="${m.base}" stroke-width="5" stroke-linecap="round" stroke-dasharray=".1 9"/>` +
        `<rect x="190" y="194" width="20" height="22" rx="8" fill="${M}" stroke="${m.dark}" stroke-width="1.5"/>` +
        `<ellipse cx="200" cy="262" rx="42" ry="52" fill="${M}" stroke="${m.dark}" stroke-width="2"/>` +
        dots + inner +
        `<ellipse cx="191" cy="250" rx="6" ry="9" fill="#fff" opacity=".5"/>` +
        sparkle(262, 214, 10, m.light);
    }
    case 'chain': {
      let faces = '';
      let edges = '';
      const count = 19;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const x = 72 + t * 256;
        const y = 132 + 128 * Math.sin(t * Math.PI);
        const dy = (128 * Math.PI * Math.cos(t * Math.PI)) / 256;
        const deg = (Math.atan(dy) * 180) / Math.PI;
        const rot = `transform="rotate(${n(deg)} ${n(x)} ${n(y)})"`;
        if (i % 2 === 0) {
          faces += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="12.5" ry="7.5" ${rot} fill="none" stroke="${m.dark}" stroke-width="6.5"/><ellipse cx="${n(x)}" cy="${n(y)}" rx="12.5" ry="7.5" ${rot} fill="none" stroke="${M}" stroke-width="4"/>`;
        } else {
          edges += `<rect x="${n(x - 12)}" y="${n(y - 3.2)}" width="24" height="6.4" rx="3.2" ${rot} fill="${M}" stroke="${m.dark}" stroke-width="1.3"/>`;
        }
      }
      return faces + edges +
        `<circle cx="66" cy="118" r="8" fill="none" stroke="${m.dark}" stroke-width="4"/>` +
        `<path d="M334 116c10-6 22 0 22 12s-10 18-20 14" fill="none" stroke="${m.dark}" stroke-width="5" stroke-linecap="round"/>` +
        sparkle(286, 116, 11, m.light) + sparkle(118, 236, 7, m.light);
    }
    default: {
      return (c.gem ? gemShape(c, 200, 196, 2.2) : gemShape({ ...c, gem: GEMS.diamond, pearl: false }, 200, 196, 2.2)) +
        sparkle(286, 120, 16, m.light) + sparkle(116, 270, 10, m.light);
    }
  }
}

interface LineCtx {
  line: string;
  a: string;
  b: string;
  w: string;
}

function drawObject(kind: PlaceholderKind, c: LineCtx): string {
  const { line: L, a: A, b: B, w: W } = c;
  const s = (width: number) => `stroke="${L}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case 'stethoscope':
      return `<path d="M162 96C162 150 176 180 200 198M238 96C238 150 224 180 200 198" fill="none" ${s(9)}/>` +
        `<circle cx="162" cy="90" r="10" fill="${B}" ${s(4)}/><circle cx="238" cy="90" r="10" fill="${B}" ${s(4)}/>` +
        `<path d="M200 198V238C200 288 236 312 268 302C296 293 304 266 302 240" fill="none" ${s(9)}/>` +
        `<circle cx="302" cy="214" r="28" fill="${A}" ${s(6)}/><circle cx="302" cy="214" r="12" fill="${W}" ${s(4)}/>` +
        `<path d="M96 300h30l10-22 14 40 12-30h28" fill="none" ${s(5)} opacity=".45"/>`;
    case 'consultation':
      return `<rect x="96" y="104" width="160" height="104" rx="24" fill="${W}" ${s(6)}/>` +
        `<path d="M138 206l-8 32 36-30" fill="${W}" ${s(6)}/>` +
        `<path d="M126 140h100M126 164h80M126 188h48" fill="none" ${s(8)} opacity=".35"/>` +
        `<rect x="172" y="196" width="134" height="92" rx="24" fill="${B}" ${s(6)}/>` +
        `<path d="M272 286l8 30-34-28" fill="${B}" ${s(6)}/>` +
        `<path d="M239 222v40M219 242h40" fill="none" stroke="${W}" stroke-width="11" stroke-linecap="round"/>`;
    case 'test':
      return `<path d="M156 100V250a14 14 0 0 0 28 0V100Z" fill="${W}"/><path d="M156 178h28v72a14 14 0 0 1-28 0Z" fill="${A}"/>` +
        `<path d="M156 100V250a14 14 0 0 0 28 0V100M148 100h44" fill="none" ${s(6)}/>` +
        `<path d="M216 100V250a14 14 0 0 0 28 0V100Z" fill="${W}"/><path d="M216 150h28v100a14 14 0 0 1-28 0Z" fill="${B}"/>` +
        `<path d="M216 100V250a14 14 0 0 0 28 0V100M208 100h44" fill="none" ${s(6)}/>` +
        `<rect x="120" y="214" width="160" height="18" rx="7" fill="${L}"/>` +
        `<rect x="132" y="230" width="12" height="62" rx="4" fill="${L}"/><rect x="256" y="230" width="12" height="62" rx="4" fill="${L}"/>` +
        `<rect x="114" y="288" width="172" height="12" rx="6" fill="${L}"/>` +
        `<circle cx="298" cy="128" r="16" fill="${A}" ${s(4)}/><circle cx="318" cy="166" r="9" fill="${B}" ${s(3)}/>`;
    case 'package': {
      let rows = '';
      for (let i = 0; i < 4; i++) {
        const y = 144 + i * 36;
        rows += `<rect x="152" y="${y - 12}" width="24" height="24" rx="7" fill="${i < 3 ? B : W}" ${s(4)}/>` +
          (i < 3 ? `<path d="M158 ${y}l5 6 9-11" fill="none" ${s(4)}/>` : '') +
          `<path d="M192 ${y}H${i % 2 ? 228 : 246}" fill="none" ${s(7)} opacity=".35"/>`;
      }
      return `<rect x="128" y="92" width="144" height="208" rx="20" fill="${W}" ${s(6)}/>` +
        `<rect x="166" y="76" width="68" height="32" rx="11" fill="${A}" ${s(5)}/>` + rows;
    }
    case 'vaccine':
      return `<g transform="rotate(-35 200 200)">` +
        `<rect x="122" y="178" width="138" height="44" rx="9" fill="${W}" ${s(6)}/>` +
        `<rect x="170" y="185" width="84" height="30" rx="5" fill="${B}"/>` +
        `<path d="M144 178v14M164 178v10M184 178v14M204 178v10M224 178v14" fill="none" ${s(3)}/>` +
        `<rect x="94" y="189" width="28" height="22" rx="4" fill="${A}" ${s(5)}/><path d="M86 172v56" fill="none" ${s(9)}/>` +
        `<rect x="260" y="190" width="20" height="20" rx="3" fill="${A}" ${s(5)}/><path d="M280 200h48" fill="none" ${s(4)}/></g>` +
        `<path d="M300 112c8 12 8 20 0 24-8-4-8-12 0-24Z" fill="${B}" ${s(3)}/>`;
    case 'procedure':
      return `<g transform="rotate(-30 200 200)"><rect x="94" y="164" width="212" height="72" rx="36" fill="${B}" ${s(6)}/>` +
        `<rect x="164" y="174" width="72" height="52" rx="10" fill="${W}" ${s(4)}/>` +
        `<g fill="${L}" opacity=".45"><circle cx="124" cy="190" r="4"/><circle cx="140" cy="210" r="4"/><circle cx="124" cy="210" r="4"/><circle cx="140" cy="190" r="4"/>` +
        `<circle cx="260" cy="190" r="4"/><circle cx="276" cy="210" r="4"/><circle cx="260" cy="210" r="4"/><circle cx="276" cy="190" r="4"/></g></g>` +
        `<path d="M300 96v32M284 112h32" fill="none" ${s(7)}/><path d="M104 280v20M94 290h20" fill="none" ${s(5)} opacity=".6"/>`;
    case 'bag':
      return `<path d="M166 150v-22a34 34 0 0 1 68 0v22" fill="none" ${s(8)}/>` +
        `<path d="M124 146h152l14 156a12 12 0 0 1-12 13H122a12 12 0 0 1-12-13Z" fill="${A}" ${s(6)}/>` +
        `<path d="M124 146h152l3 30H121Z" fill="${B}" ${s(5)}/>` +
        `<circle cx="200" cy="244" r="32" fill="${W}" ${s(5)}/>` +
        `<path d="M186 244l10 10 20-22" fill="none" ${s(6)}/>`;
    case 'box':
      return `<polygon points="200,108 302,154 200,200 98,154" fill="${W}" ${s(6)}/>` +
        `<polygon points="98,154 200,200 200,312 98,266" fill="${A}" ${s(6)}/>` +
        `<polygon points="302,154 200,200 200,312 302,266" fill="${B}" ${s(6)}/>` +
        `<polygon points="146,130 248,176 264,169 162,123" fill="${L}" opacity=".3"/>` +
        `<path d="M222 232l50-22M222 252l34-15" fill="none" stroke="${W}" stroke-width="6" stroke-linecap="round" opacity=".8"/>`;
    case 'basket': {
      const xl = (y: number) => 104 + (20 * (y - 196)) / 110;
      return `<path d="M128 198C128 110 272 110 272 198" fill="none" ${s(9)}/>` +
        `<circle cx="168" cy="182" r="30" fill="${B}" ${s(5)}/><path d="M168 152c4-10 14-14 22-12-2 10-10 16-22 12Z" fill="${A}" ${s(3)}/>` +
        `<circle cx="228" cy="178" r="26" fill="${A}" ${s(5)}/>` +
        `<path d="M104 196h192l-20 110a12 12 0 0 1-12 10H136a12 12 0 0 1-12-10Z" fill="${W}" ${s(6)}/>` +
        `<path d="M${n(xl(240) + 6)} 240H${n(400 - xl(240) - 6)}M${n(xl(272) + 6)} 272H${n(400 - xl(272) - 6)}M150 214v92M200 214v96M250 214v92" fill="none" ${s(4)} opacity=".35"/>` +
        `<rect x="94" y="184" width="212" height="24" rx="12" fill="${A}" ${s(6)}/>`;
    }
    case 'jar':
      return `<rect x="146" y="92" width="108" height="36" rx="9" fill="${A}" ${s(6)}/>` +
        `<rect x="158" y="126" width="84" height="16" rx="3" fill="${W}" ${s(5)}/>` +
        `<rect x="124" y="140" width="152" height="172" rx="32" fill="${W}" ${s(6)}/>` +
        `<path d="M127 228h146v52a29 29 0 0 1-29 29H156a29 29 0 0 1-29-29Z" fill="${B}"/>` +
        `<g fill="${L}" opacity=".3"><circle cx="160" cy="262" r="4"/><circle cx="184" cy="284" r="4"/><circle cx="214" cy="256" r="4"/><circle cx="236" cy="286" r="4"/><circle cx="250" cy="258" r="4"/><circle cx="196" cy="296" r="3"/></g>` +
        `<rect x="124" y="140" width="152" height="172" rx="32" fill="none" ${s(6)}/>` +
        `<rect x="150" y="170" width="100" height="44" rx="9" fill="${A}" ${s(4)}/><path d="M168 192h64" fill="none" stroke="${W}" stroke-width="6" stroke-linecap="round"/>`;
    case 'pot':
      return `<path d="M168 96c-10 12 10 20 0 32M200 86c-10 12 10 20 0 32M232 96c-10 12 10 20 0 32" fill="none" ${s(5)} opacity=".45"/>` +
        `<path d="M122 170a78 36 0 0 1 156 0Z" fill="${A}" ${s(6)}/>` +
        `<rect x="186" y="124" width="28" height="16" rx="7" fill="${B}" ${s(5)}/>` +
        `<rect x="78" y="196" width="34" height="18" rx="9" fill="${L}"/><rect x="288" y="196" width="34" height="18" rx="9" fill="${L}"/>` +
        `<path d="M110 178h180v76a44 44 0 0 1-44 44h-92a44 44 0 0 1-44-44Z" fill="${B}" ${s(6)}/>` +
        `<rect x="100" y="168" width="200" height="16" rx="8" fill="${W}" ${s(5)}/>` +
        `<path d="M140 222h120" fill="none" stroke="${W}" stroke-width="6" stroke-linecap="round" opacity=".7"/>`;
    case 'bottle':
      return `<path d="M178 84h50v16h-50Z" fill="${A}" ${s(5)}/><path d="M228 92h26" fill="none" ${s(6)}/>` +
        `<rect x="191" y="100" width="18" height="28" fill="${W}" ${s(5)}/>` +
        `<rect x="172" y="126" width="56" height="24" rx="6" fill="${A}" ${s(5)}/>` +
        `<rect x="136" y="148" width="128" height="164" rx="28" fill="${B}" ${s(6)}/>` +
        `<rect x="158" y="192" width="84" height="76" rx="12" fill="${W}" ${s(4)}/>` +
        `<path d="M200 206c12 16 16 26 16 32a16 16 0 0 1-32 0c0-6 4-16 16-32Z" fill="${A}" ${s(3)}/>`;
    case 'gift':
      return `<rect x="120" y="190" width="160" height="122" rx="10" fill="${A}" ${s(6)}/>` +
        `<rect x="106" y="158" width="188" height="42" rx="9" fill="${B}" ${s(6)}/>` +
        `<rect x="187" y="158" width="26" height="154" fill="${W}" ${s(4)}/>` +
        `<path d="M200 156c-14-30-52-40-56-18-3 16 30 20 56 18ZM200 156c14-30 52-40 56-18 3 16-30 20-56 18Z" fill="${W}" ${s(5)}/>`;
    case 'diya':
      return `<path d="M200 106C224 142 226 168 200 184C174 168 176 142 200 106Z" fill="${B}" ${s(5)}/>` +
        `<path d="M200 140C208 154 208 164 200 172C192 164 192 154 200 140Z" fill="${W}"/>` +
        `<rect x="196" y="182" width="8" height="18" rx="3" fill="${L}"/>` +
        `<ellipse cx="200" cy="304" rx="70" ry="10" fill="${L}" opacity=".18"/>` +
        `<path d="M104 200H296C290 254 252 288 200 288S110 254 104 200Z" fill="${A}" ${s(6)}/>` +
        `<path d="M276 200l42-16-14 34" fill="${A}" ${s(6)}/>` +
        `<g fill="${W}"><circle cx="150" cy="232" r="6"/><circle cx="178" cy="244" r="6"/><circle cx="206" cy="248" r="6"/><circle cx="234" cy="242" r="6"/><circle cx="258" cy="230" r="6"/></g>`;
    case 'tag':
      return `<path d="M120 132a12 12 0 0 1 12-12h88l92 92a14 14 0 0 1 0 20l-80 80a14 14 0 0 1-20 0l-92-92Z" fill="${B}" ${s(6)}/>` +
        `<circle cx="160" cy="160" r="13" fill="${W}" ${s(5)}/>` +
        `<path d="M151 151C118 120 112 92 130 76" fill="none" ${s(4)}/>` +
        `<path d="M204 262l60-60" fill="none" stroke="${W}" stroke-width="7" stroke-linecap="round"/>` +
        `<circle cx="214" cy="214" r="10" fill="none" stroke="${W}" stroke-width="6"/><circle cx="256" cy="252" r="10" fill="none" stroke="${W}" stroke-width="6"/>`;
    case 'plate':
      return `<path d="M170 110c-10 12 10 20 0 32M200 100c-10 12 10 20 0 32M230 110c-10 12 10 20 0 32" fill="none" ${s(5)} opacity=".45"/>` +
        `<ellipse cx="200" cy="292" rx="120" ry="18" fill="${W}" ${s(5)}/>` +
        `<path d="M100 186h200c0 62-44 100-100 100S100 248 100 186Z" fill="${A}" ${s(6)}/>` +
        `<path d="M118 186c20-24 44-30 82-30s62 6 82 30" fill="${B}" ${s(5)}/>`;
    case 'cup':
      return `<path d="M176 102c-10 12 10 20 0 32M214 96c-10 12 10 20 0 32" fill="none" ${s(5)} opacity=".45"/>` +
        `<ellipse cx="200" cy="296" rx="112" ry="16" fill="${W}" ${s(5)}/>` +
        `<path d="M126 160h148v70a56 56 0 0 1-56 56h-36a56 56 0 0 1-56-56Z" fill="${A}" ${s(6)}/>` +
        `<path d="M274 178h14a26 26 0 0 1 0 52h-18" fill="none" ${s(8)}/>` +
        `<path d="M128 172h144" fill="none" stroke="${B}" stroke-width="10"/>`;
    case 'scissors':
      return `<circle cx="146" cy="276" r="32" fill="${W}" ${s(7)}/><circle cx="254" cy="276" r="32" fill="${W}" ${s(7)}/>` +
        `<path d="M168 252L262 98M232 252L138 98" fill="none" ${s(12)}/>` +
        `<path d="M168 252L262 98M232 252L138 98" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round"/>` +
        `<circle cx="200" cy="200" r="9" fill="${A}" ${s(4)}/>`;
    case 'tools':
      return `<g transform="rotate(45 200 200)"><rect x="186" y="96" width="28" height="170" rx="10" fill="${A}" ${s(6)}/>` +
        `<path d="M176 268h48l-6 40h-36Z" fill="${B}" ${s(6)}/></g>` +
        `<g transform="rotate(-45 200 200)"><rect x="190" y="120" width="20" height="170" rx="8" fill="${W}" ${s(6)}/>` +
        `<path d="M178 92a26 26 0 1 0 44 0l-10 24h-24Z" fill="${B}" ${s(6)}/></g>`;
    case 'briefcase':
      return `<path d="M168 148v-20a12 12 0 0 1 12-12h40a12 12 0 0 1 12 12v20" fill="none" ${s(7)}/>` +
        `<rect x="104" y="146" width="192" height="150" rx="18" fill="${A}" ${s(6)}/>` +
        `<path d="M104 200h192" fill="none" ${s(5)}/><rect x="184" y="188" width="32" height="26" rx="6" fill="${B}" ${s(5)}/>`;
    case 'book':
      return `<path d="M200 128c-30-20-66-24-96-16v178c30-8 66-4 96 16Z" fill="${W}" ${s(6)}/>` +
        `<path d="M200 128c30-20 66-24 96-16v178c-30-8-66-4-96 16Z" fill="${A}" ${s(6)}/>` +
        `<path d="M126 150c20-4 40-2 56 6M126 180c20-4 40-2 56 6M126 210c20-4 40-2 56 6" fill="none" ${s(4)} opacity=".35"/>` +
        `<path d="M250 100v56l14-12 14 12v-60" fill="${B}" ${s(4)}/>`;
    default:
      return drawObject('tag', c);
  }
}

function svgDoc(w: number, h: number, body: string, label?: string): string {
  const a11y = label ? ` role="img" aria-label="${escapeHtml(label)}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${a11y}>${body}</svg>\n`;
}

export interface PlaceholderRequest {
  kind: PlaceholderKind;
  metal?: MetalId;
  gem?: GemId;
  /** 0 or 1: alternates the background for non-jewellery kinds. */
  variant?: number;
}

/** Stable output path for a placeholder (identical requests share one file). */
export function placeholderPath(r: PlaceholderRequest): string {
  if (isJewelleryKind(r.kind)) return `assets/ph/${r.kind}-${r.metal ?? 'gold'}-${r.gem ?? 'none'}.svg`;
  return `assets/ph/${r.kind}-${r.variant ? 2 : 1}.svg`;
}

export function placeholderSvg(r: PlaceholderRequest, p: Palette): string {
  if (isJewelleryKind(r.kind)) {
    const metal = METALS[r.metal ?? 'gold'];
    const gemId = r.gem ?? 'none';
    const c: JewelCtx = { id: 'j', metal, gem: gemId === 'none' ? null : GEMS[gemId], pearl: gemId === 'pearl' };
    const centre = mix(p.paper, '#ffffff', 0.7);
    const edge = mix(p.paper2, p.accentRaw, 0.16);
    const body =
      `<defs>${jewelDefs(c)}<radialGradient id="bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="${centre}"/><stop offset="1" stop-color="${edge}"/></radialGradient></defs>` +
      `<rect width="400" height="400" fill="url(#bg)"/>` +
      `<circle cx="200" cy="200" r="160" fill="none" stroke="${p.accentRaw}" stroke-width="1" opacity=".35"/>` +
      `<circle cx="200" cy="200" r="152" fill="none" stroke="${p.accentRaw}" stroke-width=".6" opacity=".25"/>` +
      `<ellipse cx="200" cy="330" rx="96" ry="9" fill="${p.ink}" opacity=".07"/>` +
      drawJewel(r.kind, c);
    return svgDoc(400, 400, body);
  }
  const v = r.variant ? 1 : 0;
  const top = mix(v ? p.accentRaw : p.primaryRaw, p.paper, 0.9);
  const bottom = mix(v ? p.primaryRaw : p.accentRaw, p.paper, 0.86);
  const blob = mix(v ? p.accentRaw : p.primaryRaw, p.paper, 0.78);
  const c: LineCtx = {
    line: mix(p.primaryInk, p.ink, 0.35),
    a: mix(p.primaryRaw, '#ffffff', 0.5),
    b: mix(p.accentRaw, '#ffffff', 0.35),
    w: '#ffffff'
  };
  const body =
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
    `<rect width="400" height="400" fill="url(#bg)"/>` +
    `<circle cx="200" cy="206" r="128" fill="${blob}"/>` +
    `<circle cx="${v ? 326 : 72}" cy="${v ? 300 : 96}" r="22" fill="${blob}"/><circle cx="${v ? 70 : 330}" cy="${v ? 110 : 316}" r="12" fill="${blob}"/>` +
    drawObject(r.kind, c);
  return svgDoc(400, 400, body);
}

/** Decorative hero illustration for the home page, in theme colours. */
export function heroSvg(kind: PlaceholderKind, p: Palette): string {
  if (isJewelleryKind(kind)) {
    // Drawn for the deep (velvet) hero band of the classic style.
    const gold: JewelCtx = { id: 'h', metal: METALS.gold, gem: GEMS.diamond, pearl: false };
    const ruby: JewelCtx = { id: 'r', metal: METALS.gold, gem: GEMS.ruby, pearl: false };
    const line = p.accentOnDeep;
    let rays = '';
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      rays += `<path d="M${n(280 + 214 * Math.cos(a))} ${n(250 + 214 * Math.sin(a))}L${n(280 + 226 * Math.cos(a))} ${n(250 + 226 * Math.sin(a))}" stroke="${line}" stroke-width="1" opacity=".45"/>`;
    }
    const body =
      `<defs>${jewelDefs(gold)}${jewelDefs(ruby)}<radialGradient id="glow" cx=".5" cy=".45" r=".5"><stop offset="0" stop-color="${p.accentRaw}" stop-opacity=".28"/><stop offset="1" stop-color="${p.accentRaw}" stop-opacity="0"/></radialGradient></defs>` +
      `<circle cx="280" cy="250" r="250" fill="url(#glow)"/>` +
      `<circle cx="280" cy="250" r="232" fill="none" stroke="${line}" stroke-width="1" opacity=".6"/>` +
      `<circle cx="280" cy="250" r="206" fill="none" stroke="${line}" stroke-width=".6" opacity=".35"/>` + rays +
      `<g transform="translate(70 20) scale(1.05)">${drawJewel('necklace', gold)}</g>` +
      `<g transform="translate(318 300) scale(.48)">${drawJewel('ring', ruby)}</g>` +
      `<g transform="translate(40 300) scale(.42)">${drawJewel('earrings', gold)}</g>` +
      sparkle(470, 90, 14, line, 0.9) + sparkle(96, 120, 9, line, 0.7) + sparkle(500, 400, 8, line, 0.6);
    return svgDoc(560, 500, body);
  }
  const c: LineCtx = {
    line: mix(p.primaryInk, p.ink, 0.35),
    a: mix(p.primaryRaw, '#ffffff', 0.5),
    b: mix(p.accentRaw, '#ffffff', 0.35),
    w: '#ffffff'
  };
  const soft = mix(p.primaryRaw, p.paper, 0.84);
  const soft2 = mix(p.accentRaw, p.paper, 0.78);
  const card = (x: number, y: number, w: number, h: number, inner: string) =>
    `<g><rect x="${x + 6}" y="${y + 8}" width="${w}" height="${h}" rx="22" fill="${c.line}" opacity=".08"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="#fff" stroke="${p.line}" stroke-width="2"/>${inner}</g>`;
  let extra = '';
  if (kind === 'stethoscope') {
    // Clinic: appointment card + pulse card.
    let cal = '';
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
      const on = r === 1 && k === 2;
      cal += `<rect x="${388 + k * 30}" y="${96 + r * 26}" width="20" height="16" rx="5" fill="${on ? p.primary : soft}"/>`;
    }
    extra = card(368, 50, 150, 140, `<rect x="388" y="68" width="70" height="12" rx="6" fill="${c.line}" opacity=".7"/>${cal}`) +
      card(24, 330, 190, 110, `<path d="M44 392h36l12-28 18 52 14-40 10 16h52" fill="none" stroke="${p.primary}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`);
  } else {
    extra = card(380, 60, 132, 132, `<g transform="translate(380 60) scale(.33)">${drawObject('tag', c)}</g>`) +
      card(30, 320, 150, 150, `<g transform="translate(30 320) scale(.375)">${drawObject(kind === 'basket' ? 'bag' : 'gift', c)}</g>`);
  }
  const body =
    `<circle cx="280" cy="260" r="210" fill="${soft}"/>` +
    `<circle cx="470" cy="420" r="70" fill="${soft2}"/><circle cx="90" cy="110" r="44" fill="${soft2}"/>` +
    `<g transform="translate(60 40) scale(1.1)">${drawObject(kind, c)}</g>` + extra;
  return svgDoc(560, 500, body);
}

/** Up to two initials from a business name, for the monogram. */
export function initials(name: string): string {
  const skip = new Set(['the', 'and', '&', 'of', 'a', 'an', 'dr', 'dr.', 'm/s', 'shri', 'shree', 'sri']);
  const words = name.split(/\s+/).filter((w) => w && !skip.has(w.toLowerCase()) && /[\p{L}\p{N}]/u.test(w));
  const letters = words.slice(0, 2).map((w) => Array.from(w.replace(/^[^\p{L}\p{N}]+/u, ''))[0] ?? '');
  const out = letters.join('').toUpperCase();
  return out || (Array.from(name.trim())[0] ?? 'A').toUpperCase();
}

export function faviconSvg(name: string, p: Palette): string {
  const text = escapeHtml(initials(name));
  const serif = p.style === 'classic';
  const font = serif ? "Georgia, 'Times New Roman', serif" : "'Segoe UI', Roboto, Arial, sans-serif";
  const size = text.length > 1 ? 27 : 34;
  const ring = serif ? `<rect x="5" y="5" width="54" height="54" rx="${p.style === 'classic' ? 10 : 14}" fill="none" stroke="${p.accentOnDeep}" stroke-width="1.5"/>` : '';
  const bg = serif ? p.deep : p.primary;
  const fg = serif ? p.accentOnDeep : p.onPrimary;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="${p.style === 'warm' ? 20 : 14}" fill="${bg}"/>${ring}<text x="32" y="${text.length > 1 ? 41.5 : 44}" text-anchor="middle" font-family="${font}" font-size="${size}" font-weight="${serif ? 600 : 700}" fill="${fg}">${text}</text></svg>\n`;
}
