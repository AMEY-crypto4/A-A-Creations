import { describe, it, expect } from 'vitest';
import { industries } from '@aa/core';
import { validateSpec, defaultSpec } from '../src/index.ts';
import { jewellerSpec } from './fixtures.ts';

function errorsOf(input: unknown): string[] {
  const r = validateSpec(input);
  return r.ok ? [] : r.errors;
}

describe('validateSpec', () => {
  it('accepts the fixture and returns a normalised copy without touching the input', () => {
    const input = jewellerSpec();
    input.business.name = '  Test Jewellers  ';
    const before = JSON.stringify(input);
    const r = validateSpec(input);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.spec.business.name).toBe('Test Jewellers');
    expect(JSON.stringify(input)).toBe(before);
  });

  it('defaultSpec() validates for every industry', () => {
    for (const ind of industries) {
      const r = validateSpec(defaultSpec(ind.id, `Demo ${ind.name}`));
      expect(r.ok, `${ind.id}: ${r.ok ? '' : r.errors.join('; ')}`).toBe(true);
    }
  });

  it('defaultSpec() makes a folder-safe slug and never invents trust points', () => {
    const s = defaultSpec('shops', 'Gupta & Sons  Kirana!');
    expect(s.slug).toBe('gupta-sons-kirana');
    expect(s.business.trustPoints ?? []).toEqual([]);
    expect(defaultSpec('shops', '!!!').slug).toBe('new-site');
  });

  it('rejects non-objects', () => {
    expect(errorsOf(null)).toEqual(['spec must be a JSON object']);
    expect(errorsOf([])).toEqual(['spec must be a JSON object']);
    expect(errorsOf('x')).toEqual(['spec must be a JSON object']);
  });

  it('reports clear, path-prefixed errors', () => {
    const s = jewellerSpec() as unknown as Record<string, any>;
    s.version = 2;
    s.slug = 'My Shop';
    s.industry = 'spaceships';
    s.business.name = '';
    s.business.email = 'not-an-email';
    s.business.mapsUrl = 'javascript:alert(1)';
    s.theme.primary = 'red';
    s.theme.style = 'neon';
    s.catalogue.priceMode = 'free';
    const errs = errorsOf(s).join('\n');
    expect(errs).toContain('version must be 1');
    expect(errs).toContain('slug "My Shop"');
    expect(errs).toContain('industry "spaceships"');
    expect(errs).toContain('business.name is required');
    expect(errs).toContain('business.email');
    expect(errs).toContain('business.mapsUrl');
    expect(errs).toContain('theme.primary "red"');
    expect(errs).toContain('theme.style must be one of');
    expect(errs).toContain('catalogue.priceMode');
  });

  it('checks catalogue items: codes, duplicates, prices', () => {
    const s = jewellerSpec();
    const items = s.catalogue!.items as unknown as Array<Record<string, unknown>>;
    items.push({ code: 'rg-1', name: 'Duplicate in another case', category: 'Rings' });
    items.push({ code: 'BAD CODE', name: 'Space in code', category: 'Rings' });
    items.push({ code: 'PR-1', name: 'Bad price', category: 'Rings', price: 'abc' });
    items.push({ code: 'PR-2', name: 'Negative', category: 'Rings', price: -5 });
    items.push({ code: 'PR-3', category: 'Rings' });
    const errs = errorsOf(s).join('\n');
    expect(errs).toMatch(/catalogue\.items\[3\]\.code .*RG-1|catalogue\.items\[3\]\.code.*duplicate/i);
    expect(errs).toContain('catalogue.items[4].code "BAD CODE"');
    expect(errs).toContain('catalogue.items[5].price');
    expect(errs).toContain('catalogue.items[6].price');
    expect(errs).toContain('catalogue.items[7].name is required');
  });

  it('refuses image paths that could escape the assets folder', () => {
    for (const bad of ['../secret.jpg', '/etc/passwd.jpg', 'C:/x.jpg', 'images/../../x.jpg', 'images\\x.jpg', 'https://evil.test/x.jpg', 'assets/site.jpg', 'images/x.gif', '.hidden/x.jpg']) {
      const s = jewellerSpec();
      s.catalogue!.items[0]!.image = bad;
      const errs = errorsOf(s);
      expect(errs.length, bad).toBeGreaterThan(0);
      expect(errs.join('\n'), bad).toContain('catalogue.items[0].image');
    }
    const ok = jewellerSpec();
    ok.catalogue!.items[0]!.image = 'images/Ring 1 (front).webp';
    expect(validateSpec(ok).ok).toBe(true);
  });

  it('normalises WhatsApp to digits and warns; drops an mrp that is not higher than the price', () => {
    const s = jewellerSpec();
    s.business.whatsapp = '+91 84540-21541';
    s.catalogue!.items[0]!.mrp = 20000;
    const r = validateSpec(s);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.spec.business.whatsapp).toBe('918454021541');
    expect(r.warnings.join('\n')).toContain('normalised to digits');
    expect(r.spec.catalogue!.items[0]!.mrp).toBeUndefined();
    expect(r.warnings.join('\n')).toContain('mrp is ignored');
  });

  it('rejects a WhatsApp number that is too short and an invalid E.164 phone', () => {
    const s = jewellerSpec();
    s.business.whatsapp = '12345';
    s.business.phoneE164 = '98200';
    const errs = errorsOf(s).join('\n');
    expect(errs).toContain('business.whatsapp');
    expect(errs).toContain('business.phoneE164');
  });

  it('enforces limits', () => {
    const s = jewellerSpec();
    s.catalogue!.items = Array.from({ length: 1001 }, (_, i) => ({ code: `C-${i}`, name: `Item ${i}`, category: 'Rings' }));
    expect(errorsOf(s).join('\n')).toContain('max 1000');
    const t = jewellerSpec();
    t.business.name = 'x'.repeat(500);
    expect(errorsOf(t).join('\n')).toContain('business.name is too long');
  });

  it('warns about unknown fields and an enabled catalogue with no items', () => {
    const s = jewellerSpec() as unknown as Record<string, any>;
    s.colour = 'blue';
    s.catalogue.items = [];
    const r = validateSpec(s);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const w = r.warnings.join('\n');
    expect(w).toContain('colour');
    expect(w.toLowerCase()).toContain('no items');
  });
});
