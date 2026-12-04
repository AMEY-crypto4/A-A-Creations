import { describe, it, expect } from 'vitest';
import {
  formatINR, inrToUsd, numberToIndianWords, amountInWords, computeTotals, depositPaise, formatDocNumber,
  waLink, basketMessage, escapeHtml, safeJsonLd, safeHttpUrl, csvCell, slugify, estimate, margin,
  pricing, business, industries, getBundle, getPackage, getAddon, isPlaceholder
} from '../src/index.ts';

describe('content integrity', () => {
  it('has the three packages with workbook prices', () => {
    expect(pricing.packages.map((p) => [p.id, p.price])).toEqual([['starter', 7999], ['growth', 19999], ['custom', 34999]]);
  });
  it('every bundle points to a real package, real add-ons and a real industry', () => {
    for (const b of pricing.bundles) {
      expect(getPackage(b.basePackage)).toBeTruthy();
      for (const a of b.addons) expect(getAddon(a), a).toBeTruthy();
      expect(industries.some((i) => i.id === b.industry)).toBe(true);
    }
  });
  it('every industry bundle reference exists', () => {
    for (const i of industries) if (i.bundle) expect(getBundle(i.bundle), i.id).toBeTruthy();
  });
  it('add-on ids are unique', () => {
    const ids = pricing.addons.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('bundles cost less than their parts', () => {
    for (const b of pricing.bundles) {
      const parts = getPackage(b.basePackage)!.price + b.addons.reduce((s, id) => s + getAddon(id)!.price, 0);
      expect(b.price, b.id).toBeLessThanOrEqual(parts);
    }
  });
  it('real contact details are present and the old wrong address is not', () => {
    expect(business.contact.email).toBe('aacreations114119201@gmail.com');
    expect(business.contact.whatsapp).toBe('918454021541');
    expect(JSON.stringify(business)).not.toContain('aacreations@gmail.com');
  });
  it('detects placeholders', () => {
    expect(isPlaceholder('TODO(real-content): x')).toBe(true);
    expect(isPlaceholder('Mumbai')).toBe(false);
  });
});

describe('money', () => {
  it('formats INR with Indian grouping', () => {
    expect(formatINR(1234567)).toBe('₹12,34,567');
    expect(formatINR(7999)).toBe('₹7,999');
  });
  it('converts to USD with one rate', () => {
    expect(inrToUsd(8800, 88)).toBe(100);
  });
  it('writes Indian number words', () => {
    expect(numberToIndianWords(22999)).toBe('Twenty-Two Thousand Nine Hundred Ninety-Nine');
    expect(numberToIndianWords(12345678)).toBe('One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight');
    expect(amountInWords(799950)).toBe('Rupees Seven Thousand Nine Hundred Ninety-Nine and Fifty Paise Only');
    expect(amountInWords(0)).toBe('Rupees Zero Only');
  });
});

describe('invoice maths', () => {
  const lines = [{ description: 'Growth website', qty: 1, unitPaise: 1999900 }, { description: 'Extra page', qty: 2, unitPaise: 199900 }];
  it('applies discount before tax and splits CGST/SGST', () => {
    const t = computeTotals({ lines, discountPercent: 10, taxMode: 'cgst_sgst', taxRatePercent: 18 });
    expect(t.subtotal).toBe(2399700);
    expect(t.discount).toBe(239970);
    expect(t.taxable).toBe(2159730);
    expect(t.cgst).toBe(194376);
    expect(t.sgst).toBe(194376);
    expect(t.total).toBe(2159730 + 388752);
  });
  it('uses IGST for other states and nothing when not registered', () => {
    expect(computeTotals({ lines, taxMode: 'igst', taxRatePercent: 18 }).igst).toBe(431946);
    expect(computeTotals({ lines, taxMode: 'none' }).total).toBe(2399700);
  });
  it('rejects bad input', () => {
    expect(() => computeTotals({ lines: [{ description: 'x', qty: -1, unitPaise: 1 }], taxMode: 'none' })).toThrow();
    expect(() => computeTotals({ lines: [{ description: 'x', qty: 1, unitPaise: 1.5 }], taxMode: 'none' })).toThrow();
  });
  it('rounds deposits to whole rupees and numbers documents', () => {
    expect(depositPaise(2299900, 50)).toBe(1150000);
    expect(formatDocNumber('AA-INV', 7)).toBe('AA-INV-0007');
  });
});

describe('whatsapp', () => {
  it('builds wa.me links', () => {
    expect(waLink('+91 84540 21541', 'Hi there')).toBe('https://wa.me/918454021541?text=Hi%20there');
    expect(() => waLink('123')).toThrow();
  });
  it('lists basket items with codes', () => {
    const m = basketMessage('Demo Jewellers', [{ code: 'RG-1', name: 'Ring', qty: 2 }], 'design');
    expect(m).toContain('1. Ring (RG-1) × 2');
    expect(m).toContain('designs');
  });
});

describe('escaping', () => {
  it('escapes quotes for attributes', () => {
    expect(escapeHtml(`"><img src=x onerror=alert(1)>'`)).toBe('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&#39;');
  });
  it('keeps JSON-LD from closing the script tag', () => {
    expect(safeJsonLd({ n: '</script><script>alert(1)</script>' })).not.toContain('</script>');
  });
  it('allows only http(s) URLs', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBe('');
    expect(safeHttpUrl('https://example.com/a')).toBe('https://example.com/a');
  });
  it('neutralises CSV formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  });
  it('slugifies', () => {
    expect(slugify('Sharma Jewellers & Sons!')).toBe('sharma-jewellers-sons');
  });
});

describe('estimator and margins', () => {
  it('skips add-ons a package already includes', () => {
    const e = estimate('growth', { 'basic-seo': 1, 'whatsapp-catalogue': 1, 'care-plan': 1 });
    expect(e.oneTimeTotal).toBe(19999 + 4999);
    expect(e.monthlyTotal).toBe(799);
    expect(e.skipped).toEqual([{ id: 'basic-seo', reason: 'included' }]);
  });
  it('marks Custom as a starting price', () => {
    expect(estimate('custom', {}).isStartingPrice).toBe(true);
  });
  it('supports services without a website', () => {
    const e = estimate(null, { gbp: 1, 'basic-seo': 1 });
    expect(e.oneTimeTotal).toBe(1999);
    expect(e.skipped).toEqual([{ id: 'basic-seo', reason: 'not-available' }]);
  });
  it('matches the workbook margin maths', () => {
    const m = margin(19999, 14);
    expect(m.cost).toBe(4200);
    expect(m.marginPct).toBeCloseTo(0.79, 2);
    expect(m.minViablePrice).toBeCloseTo(7636.36, 1);
  });
});
