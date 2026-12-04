import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { main } from '../src/cli.ts';
import { jewellerSpec } from './fixtures.ts';

let dir = '';
let specPath = '';
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sitegen-cli-'));
  specPath = join(dir, 'spec', 'site.json');
  await mkdir(join(dir, 'spec'));
  await writeFile(specPath, JSON.stringify(jewellerSpec()));
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

describe('sitegen CLI', () => {
  it('builds a folder and a zip', async () => {
    const out = join(dir, 'out', 'site');
    expect(await main([specPath, '--out', out, '--zip'])).toBe(0);
    const names = await readdir(out);
    for (const n of ['index.html', 'catalogue.html', '_headers', 'netlify.toml', 'README.txt']) expect(names).toContain(n);
    const zip = unzipSync(new Uint8Array(await readFile(`${out}.zip`)));
    expect(Object.keys(zip)).toContain('index.html');
  });

  it('exits 1 for a production build without seo.siteUrl and for an invalid spec', async () => {
    expect(await main([specPath, '--out', join(dir, 'p'), '--mode', 'production'])).toBe(1);
    await writeFile(specPath, JSON.stringify({ ...jewellerSpec(), slug: 'Bad Slug' }));
    expect(await main([specPath, '--out', join(dir, 'q')])).toBe(1);
  });

  it('exits 2 for bad arguments and refuses dangerous output folders', async () => {
    expect(await main([])).toBe(2);
    expect(await main([specPath, '--mode', 'live'])).toBe(2);
    expect(await main([specPath, '--out', join(dir, 'spec'), '--clean'])).toBe(2);
    expect(await main([specPath, '--out', dir, '--clean'])).toBe(2);
    expect(await main([specPath, '--out', homedir(), '--clean'])).toBe(2);
    expect(await main([specPath, '--out', process.cwd(), '--clean'])).toBe(2);
  });

  it('will not overwrite a non-empty custom folder without --clean', async () => {
    const out = join(dir, 'busy');
    await mkdir(out);
    await writeFile(join(out, 'keep.txt'), 'mine');
    expect(await main([specPath, '--out', out])).toBe(2);
    expect(await readFile(join(out, 'keep.txt'), 'utf8')).toBe('mine');
    expect(await main([specPath, '--out', out, '--clean'])).toBe(0);
    expect(await readdir(out)).not.toContain('keep.txt');
  });
});
