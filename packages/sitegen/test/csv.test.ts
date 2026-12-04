import { describe, it, expect } from 'vitest';
import { industries } from '@aa/core';
import { parseCatalogueCsv, catalogueCsvTemplate, catalogueToCsv, validateSpec } from '../src/index.ts';
import { jewellerSpec } from './fixtures.ts';

const HEADER = 'code,name,category,price,mrp,description,image,badge,in_stock';

describe('parseCatalogueCsv', () => {
  it('reads a simple file with a BOM, CRLF line ends and case-insensitive headers', () => {
    const csv = '﻿Code,NAME,Category,Price,MRP,Description,Image,Badge,In_Stock\r\nRG-1,Ring,Rings,"₹1,250",1500,Nice,rg-1.jpg,New,yes\r\nRG-2,Band,Rings,,,,,,no\r\n';
    const { items, errors } = parseCatalogueCsv(csv);
    expect(errors).toEqual([]);
    expect(items).toEqual([
      { code: 'RG-1', name: 'Ring', category: 'Rings', price: 1250, mrp: 1500, description: 'Nice', image: 'images/rg-1.jpg', badge: 'New', inStock: true },
      { code: 'RG-2', name: 'Band', category: 'Rings', inStock: false }
    ]);
  });

  it('handles quoted commas, escaped quotes and newlines inside quotes', () => {
    const csv = `${HEADER}\nNK-1,"Necklace, temple","Necklaces","",,"Line one\nline two with ""quotes""",,,\n`;
    const { items, errors } = parseCatalogueCsv(csv);
    expect(errors).toEqual([]);
    expect(items[0]?.name).toBe('Necklace, temple');
    expect(items[0]?.description).toBe('Line one\nline two with "quotes"');
  });

  it('turns extra columns into attributes (lower-cased keys, empty cells skipped)', () => {
    const csv = `code,name,category,Metal,Purity\nRG-1,Ring,Rings,Gold,22K\nRG-2,Band,Rings,Silver,\n`;
    const { items, errors } = parseCatalogueCsv(csv);
    expect(errors).toEqual([]);
    expect(items[0]?.attrs).toEqual({ metal: 'Gold', purity: '22K' });
    expect(items[1]?.attrs).toEqual({ metal: 'Silver' });
  });

  it('gives spreadsheet row numbers for duplicate codes, bad prices and bad stock values', () => {
    const csv = [HEADER, 'A-1,One,Cat,100,,,,,', 'a-1,Dup,Cat,100,,,,,', 'A-3,Three,Cat,abc,,,,,', 'A-4,Four,Cat,100,90,,,,', 'A-5,Five,Cat,,,,,,maybe', ',No code,Cat,,,,,,', 'A 7,Space,Cat,,,,,,'].join('\n');
    const { items, errors } = parseCatalogueCsv(csv);
    expect(items.map((i) => i.code)).toEqual(['A-1']);
    expect(errors).toContain('Row 3: code "a-1" is already used on row 2');
    expect(errors).toContain('Row 4: price "abc" is not a number');
    expect(errors).toContain('Row 5: mrp must be higher than price (or leave it empty)');
    expect(errors).toContain('Row 6: in_stock "maybe" must be yes or no');
    expect(errors).toContain('Row 7: code is empty');
    expect(errors.some((e) => e.startsWith('Row 8: code "A 7"'))).toBe(true);
  });

  it('reports missing required columns and empty files', () => {
    expect(parseCatalogueCsv('').errors).toEqual(['The CSV file is empty']);
    expect(parseCatalogueCsv('name,price\nRing,100\n').errors).toContain('The header is missing the "code" column');
    expect(parseCatalogueCsv(`${HEADER}\n`).errors).toContain('The CSV file has a header but no items');
  });

  it('reports an unclosed quote', () => {
    const { errors } = parseCatalogueCsv(`${HEADER}\nA-1,"Broken,Cat,,,,,,\n`);
    expect(errors.join('\n').toLowerCase()).toContain('quote');
  });

  it('refuses unsafe image paths per row', () => {
    const { items, errors } = parseCatalogueCsv(`${HEADER}\nA-1,One,Cat,,,,../../etc/x.jpg,,\nA-2,Two,Cat,,,,images/x.exe,,\n`);
    expect(items).toEqual([]);
    expect(errors.some((e) => e.startsWith('Row 2: image'))).toBe(true);
    expect(errors.some((e) => e.startsWith('Row 3: image'))).toBe(true);
  });

  it('stops after 1000 items', () => {
    const rows = Array.from({ length: 1005 }, (_, i) => `C-${i},Item ${i},Cat,,,,,,`);
    const { items, errors } = parseCatalogueCsv([HEADER, ...rows].join('\n'));
    expect(items).toHaveLength(1000);
    expect(errors.join('\n')).toContain('more than 1000 items');
  });

  it('skips blank lines', () => {
    const { items, errors } = parseCatalogueCsv(`\n${HEADER}\n\nA-1,One,Cat,,,,,,\n,,,,,,,,\n`);
    expect(errors).toEqual([]);
    expect(items).toHaveLength(1);
  });
});

describe('catalogueCsvTemplate and catalogueToCsv', () => {
  it('every industry template parses cleanly', () => {
    for (const ind of industries) {
      const csv = catalogueCsvTemplate(ind.id);
      expect(csv.endsWith('\r\n')).toBe(true);
      const { items, errors } = parseCatalogueCsv(csv);
      expect(errors, ind.id).toEqual([]);
      expect(items.length, ind.id).toBe(2);
    }
  });

  it('round-trips a catalogue, and neutralises spreadsheet formulas', () => {
    const items = jewellerSpec().catalogue!.items;
    items.push({ code: 'X-1', name: '=HYPERLINK("http://evil")', category: 'Rings', description: '+cmd' });
    const csv = catalogueToCsv(items, ['metal', 'purity']);
    expect(csv).not.toMatch(/(^|,)=HYPERLINK/m);
    const back = parseCatalogueCsv(csv);
    expect(back.errors).toEqual([]);
    expect(back.items).toEqual(items);
    const s = jewellerSpec();
    s.catalogue!.items = back.items;
    expect(validateSpec(s).ok).toBe(true);
  });
});
