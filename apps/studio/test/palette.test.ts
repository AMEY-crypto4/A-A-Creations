import { describe, expect, test } from 'vitest';
import { entryScore, isPaletteShortcut, matchScore, normalise, rankEntries, shortcutLabel } from '../src/palette-match.ts';

describe('normalise', () => {
  test('lower case, accents gone, & read as and, punctuation collapsed', () => {
    expect(normalise('  Logo & brand kit ')).toBe('logo and brand kit');
    expect(normalise('Café-Bazaar, Pune')).toBe('cafe bazaar pune');
    expect(normalise('Price list & margins')).toBe('price list and margins');
  });
});

describe('matchScore', () => {
  test('whole text beats start of text beats a whole word beats start of a word beats anywhere', () => {
    const whole = matchScore('leads', 'Leads');
    const start = matchScore('lead', 'Leads');
    const word = matchScore('lead', 'New lead');
    const wordStart = matchScore('lead', 'Find leads');
    const inside = matchScore('ead', 'Find leads');
    expect(whole).toBeGreaterThan(start);
    expect(start).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(wordStart);
    expect(wordStart).toBeGreaterThan(inside);
    expect(inside).toBeGreaterThan(0);
  });

  test('every query word starting a word in the text matches in any order', () => {
    expect(matchScore('quote new', 'New quote')).toBe(300);
    expect(matchScore('brand logo', 'Logo & brand kit')).toBe(300);
  });

  test('letters in order match loosely, tighter matches score higher', () => {
    expect(matchScore('nq', 'New quote')).toBeGreaterThan(0);
    expect(matchScore('nwqt', 'New quote')).toBeGreaterThan(0);
    expect(matchScore('nq', 'New quote')).toBeLessThan(matchScore('new', 'New quote'));
    expect(matchScore('pln', 'Pipeline')).toBeGreaterThan(matchScore('pln', 'Proposals & agreements, the long one'));
  });

  test('case and accents do not matter', () => {
    expect(matchScore('SHREE', 'Shree Ganesh Jewellers')).toBe(800);
    expect(matchScore('cafe', 'Café Mocha')).toBe(800);
  });

  test('no match, empty query or a single stray letter scores 0', () => {
    expect(matchScore('zzz', 'Leads')).toBe(0);
    expect(matchScore('', 'Leads')).toBe(0);
    expect(matchScore('   ', 'Leads')).toBe(0);
    expect(matchScore('x', 'Leads')).toBe(0);
    expect(matchScore('qn', 'New quote')).toBe(0);
  });
});

describe('entryScore and rankEntries', () => {
  const entries = [
    { label: 'Home' },
    { label: 'Leads' },
    { label: 'Find leads', keywords: ['nearby', 'map'] },
    { label: 'Invoices', keywords: ['bill', 'payment'] },
    { label: 'New lead' },
    { label: 'Settings', keywords: ['backup', 'password'] }
  ];

  test('an empty query returns every entry in its original order', () => {
    expect(rankEntries('', entries)).toEqual(entries);
    expect(rankEntries('  ', entries, 2)).toEqual(entries.slice(0, 2));
  });

  test('best match first, ties keep the original order', () => {
    expect(rankEntries('lead', entries).map((e) => e.label)).toEqual(['Leads', 'New lead', 'Find leads']);
    expect(rankEntries('leads', entries).map((e) => e.label)).toEqual(['Leads', 'Find leads']);
  });

  test('keywords find an entry by a word start, but never fuzzily', () => {
    expect(rankEntries('back', entries).map((e) => e.label)).toEqual(['Settings']);
    expect(rankEntries('bill', entries).map((e) => e.label)).toEqual(['Invoices']);
    expect(entryScore('bkp', entries[5] as (typeof entries)[number])).toBe(0);
  });

  test('a label match beats the same keyword match', () => {
    const list = [{ label: 'Invoices', keywords: ['payments'] }, { label: 'Payments' }];
    expect(rankEntries('payments', list).map((e) => e.label)).toEqual(['Payments', 'Invoices']);
  });

  test('no matches gives an empty list, and limit caps the result', () => {
    expect(rankEntries('zzzz', entries)).toEqual([]);
    expect(rankEntries('e', entries, 1)).toHaveLength(1);
  });
});

describe('shortcut', () => {
  const key = (over: Partial<Parameters<typeof isPaletteShortcut>[0]>) => ({ key: 'k', code: 'KeyK', ctrlKey: false, metaKey: false, altKey: false, ...over });

  test('Ctrl+K and Cmd+K open the palette, in either case and on other layouts', () => {
    expect(isPaletteShortcut(key({ ctrlKey: true }))).toBe(true);
    expect(isPaletteShortcut(key({ metaKey: true }))).toBe(true);
    expect(isPaletteShortcut(key({ ctrlKey: true, key: 'K' }))).toBe(true);
    expect(isPaletteShortcut(key({ ctrlKey: true, key: 'क' }))).toBe(true);
  });

  test('plain K, Alt and AltGr combinations and other letters do not', () => {
    expect(isPaletteShortcut(key({}))).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true, altKey: true }))).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true, key: 'j', code: 'KeyJ' }))).toBe(false);
  });

  test('label follows the platform', () => {
    expect(shortcutLabel('MacIntel')).toBe('⌘ K');
    expect(shortcutLabel('iPhone')).toBe('⌘ K');
    expect(shortcutLabel('Win32')).toBe('Ctrl K');
    expect(shortcutLabel('Linux x86_64')).toBe('Ctrl K');
  });
});
