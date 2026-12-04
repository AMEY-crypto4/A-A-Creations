import { describe, it, expect, afterEach } from 'vitest';
import { mkdtemp, readdir, readFile, rm, mkdir, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { writeSite, zipSite, generateSite } from '../src/index.ts';
import { collectImages, imageBytesProblem } from '../src/assets.ts';
import { jewellerSpec } from './fixtures.ts';

const temps: string[] = [];
async function temp(): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), 'sitegen-out-'));
  temps.push(d);
  return d;
}
afterEach(async () => {
  while (temps.length) await rm(temps.pop()!, { recursive: true, force: true });
});

describe('writeSite', () => {
  it('writes files into nested folders', async () => {
    const out = join(await temp(), 'site');
    await writeSite([{ path: 'index.html', content: '<p>hi</p>' }, { path: 'assets/a/b.txt', content: new Uint8Array([104, 105]) }], out);
    expect(await readFile(join(out, 'index.html'), 'utf8')).toBe('<p>hi</p>');
    expect(await readFile(join(out, 'assets/a/b.txt'), 'utf8')).toBe('hi');
  });

  it('refuses escaping or absolute paths and writes nothing at all', async () => {
    for (const bad of ['../escape.txt', 'a/../../escape.txt', '/abs.txt', 'C:/x.txt', 'a\\b.txt', '', 'a//b.txt', './x.txt']) {
      const root = await temp();
      const out = join(root, 'site');
      await expect(writeSite([{ path: 'ok.txt', content: 'ok' }, { path: bad, content: 'bad' }], out), JSON.stringify(bad)).rejects.toThrow(/refused/);
      expect(await readdir(root), JSON.stringify(bad)).toEqual([]);
    }
  });

  it('refuses duplicate paths', async () => {
    const out = join(await temp(), 'site');
    await expect(writeSite([{ path: 'a.txt', content: '1' }, { path: 'a.txt', content: '2' }], out)).rejects.toThrow();
  });
});

describe('zipSite', () => {
  it('contains every generated file with identical bytes', async () => {
    const files = await generateSite(jewellerSpec(), { now: new Date('2026-12-01T10:00:00Z') });
    const zip = zipSite(files);
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    const back = unzipSync(zip);
    expect(Object.keys(back).sort()).toEqual(files.map((f) => f.path).sort());
    for (const f of files) {
      const got = back[f.path]!;
      if (typeof f.content === 'string') expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(got), f.path).toBe(f.content);
      else expect(Buffer.from(got).equals(Buffer.from(f.content)), f.path).toBe(true);
    }
  });

  it('refuses unsafe entry names', () => {
    expect(() => zipSite([{ path: '../evil.txt', content: 'x' }])).toThrow();
  });
});

describe('image checks', () => {
  it('checks magic bytes and rejects active SVG content', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(imageBytesProblem('a.png', png)).toBe('');
    expect(imageBytesProblem('a.jpg', jpg)).toBe('');
    expect(imageBytesProblem('a.jpg', png)).not.toBe('');
    expect(imageBytesProblem('a.png', enc('<html>'))).not.toBe('');
    expect(imageBytesProblem('a.svg', enc('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>'))).toBe('');
    expect(imageBytesProblem('a.svg', enc(`<svg xmlns="http://www.w3.org/2000/svg"><path id="p" d="M0 0h4"/><use href="#p"/><use xlink:href='#p'/></svg>`))).toBe('');
    for (const bad of [
      '<svg><script>alert(1)</script></svg>',
      '<svg onload="alert(1)"></svg>',
      '<svg><a href="javascript:alert(1)">x</a></svg>',
      '<svg><foreignObject><p>x</p></foreignObject></svg>',
      '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg>&x;</svg>',
      '<svg><image href="https://evil.test/x.png"/></svg>',
      '<svg><image xlink:href=data:image/png;base64,AAAA /></svg>'
    ]) {
      expect(imageBytesProblem('a.svg', enc(bad)), bad).not.toBe('');
    }
  });

  it('collectImages refuses traversal and links that leave the assets folder', async () => {
    const root = await temp();
    const assets = join(root, 'assets-in');
    await mkdir(join(assets, 'images'), { recursive: true });
    await writeFile(join(root, 'outside.png'), Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    let linked = false;
    try {
      await symlink(join(root, 'outside.png'), join(assets, 'images', 'link.png'), 'file');
      linked = true;
    } catch {
      // Creating symlinks needs Developer Mode or admin rights on Windows; skip that case there.
    }
    const r = await collectImages(['../outside.png', '/etc/passwd.png', 'images/link.png', 'images/none.png'], assets);
    expect(r.files).toEqual([]);
    expect(r.available.size).toBe(0);
    const w = r.warnings.join('\n');
    expect(w).toContain('../outside.png');
    expect(w).toContain('/etc/passwd.png');
    if (linked) expect(w).toContain('links outside the assets folder');
    expect(w).toContain('images/none.png');
  });
});
