// Writing a generated site to disk or into a zip.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve, sep } from 'node:path';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { outputRelativePathProblem } from './paths.ts';
import type { GeneratedFile } from './types.ts';

/** Problem with a generated file path ('' when safe). Stricter than client image paths. */
export function outputPathProblem(p: unknown): string {
  if (typeof p !== 'string') return 'is not a string';
  if (isAbsolute(p) || /^[A-Za-z]:/.test(p)) return 'is absolute';
  return outputRelativePathProblem(p, 240);
}

/** Writes every file under outDir. Refuses the whole batch (writes nothing) if any path would escape outDir. */
export async function writeSite(files: GeneratedFile[], outDir: string): Promise<void> {
  if (!outDir) throw new Error('writeSite: outDir is required');
  const root = resolve(outDir);
  const planned: Array<{ full: string; content: string | Uint8Array }> = [];
  const seen = new Set<string>();
  for (const f of files) {
    const problem = outputPathProblem(f.path);
    if (problem) throw new Error(`writeSite: refused path "${String(f.path)}" (${problem})`);
    const full = resolve(root, f.path);
    if (!full.startsWith(root + sep)) throw new Error(`writeSite: refused path "${f.path}" (escapes the output folder)`);
    const key = full.toLowerCase();
    if (seen.has(key)) throw new Error(`writeSite: duplicate path "${f.path}"`);
    seen.add(key);
    planned.push({ full, content: f.content });
  }
  await mkdir(root, { recursive: true });
  for (const p of planned) {
    await mkdir(dirname(p.full), { recursive: true });
    await writeFile(p.full, p.content);
  }
}

/** Zips the files (deflate). Paths are checked the same way as writeSite. */
export function zipSite(files: GeneratedFile[], opts: { mtime?: Date } = {}): Uint8Array {
  const tree: Zippable = {};
  const mtime = opts.mtime ?? new Date();
  for (const f of files) {
    const problem = outputPathProblem(f.path);
    if (problem) throw new Error(`zipSite: refused path "${String(f.path)}" (${problem})`);
    if (f.path in tree) throw new Error(`zipSite: duplicate path "${f.path}"`);
    const data = typeof f.content === 'string' ? strToU8(f.content) : f.content;
    const ext = f.path.split('.').pop()?.toLowerCase() ?? '';
    const stored = ['woff2', 'jpg', 'jpeg', 'png', 'webp', 'avif'].includes(ext);
    tree[f.path] = [data, { level: stored ? 0 : 6, mtime }];
  }
  return zipSync(tree);
}
