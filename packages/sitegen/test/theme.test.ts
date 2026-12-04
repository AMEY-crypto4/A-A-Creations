import { describe, it, expect } from 'vitest';
import { buildPalette, contrast } from '../src/index.ts';
import { STYLES, ensureContrast } from '../src/theme.ts';
import { html, raw, toString } from '../src/html.ts';

const BRANDS: Array<[string, string]> = [
  ['#6b1d2f', '#b8913a'], // wine and gold
  ['#0e6b68', '#e8a33d'], // teal and saffron
  ['#d9480f', '#2f9e44'], // orange and green
  ['#ffff00', '#ffffff'], // worst case: very light brand colours
  ['#000000', '#111111'], // worst case: very dark
  ['#7f7f7f', '#808080'] // mid grey
];

describe('buildPalette', () => {
  it('keeps every text pair at WCAG AA (4.5:1) for any brand colours and style', () => {
    for (const style of STYLES) {
      for (const [primary, accent] of BRANDS) {
        const p = buildPalette(primary, accent, style);
        const pairs: Array<[string, string, string]> = [
          ['ink/paper', p.ink, p.paper],
          ['inkSoft/paper', p.inkSoft, p.paper],
          ['inkSoft/paper2', p.inkSoft, p.paper2],
          ['ink/surface', p.ink, p.surface],
          ['onPrimary/primary', p.onPrimary, p.primary],
          ['primaryInk/paper', p.primaryInk, p.paper],
          ['primaryInk/surface', p.primaryInk, p.surface],
          ['onAccent/accent', p.onAccent, p.accent],
          ['accentInk/paper', p.accentInk, p.paper],
          ['onDeep/deep', p.onDeep, p.deep],
          ['onDeepSoft/deep', p.onDeepSoft, p.deep],
          ['accentOnDeep/deep', p.accentOnDeep, p.deep]
        ];
        for (const [label, fg, bg] of pairs) {
          expect(contrast(fg, bg), `${style} ${primary}/${accent} ${label}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(p.lineStrong, p.surface), `${style} lineStrong`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('contrast() matches known WCAG values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 1);
  });

  it('ensureContrast() moves a colour until it passes', () => {
    const fixed = ensureContrast('#ffcc00', ['#ffffff'], 4.5);
    expect(contrast(fixed, '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('html template', () => {
  it('escapes values and keeps raw() markup', () => {
    const out = toString(html`<p title="${'"x"'}">${'<b>&'}${raw('<i>ok</i>')}${['<a>', raw('<br>')]}${null}${false}</p>`);
    expect(out).toBe('<p title="&quot;x&quot;">&lt;b&gt;&amp;<i>ok</i>&lt;a&gt;<br></p>');
  });
});
