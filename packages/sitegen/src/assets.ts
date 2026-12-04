// Copies the client's images into the generated site. Only files the spec references, only
// jpg/jpeg/png/webp/svg/avif, max 5 MB each, never outside assetsDir (no .., no absolute paths,
// no symlinks pointing elsewhere), and the bytes must match the extension. Anything wrong
// becomes a warning and the page falls back to a generated placeholder: never a crash.
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { extensionOf, imagePathProblem, MAX_IMAGE_BYTES } from './paths.ts';
import type { GeneratedFile } from './types.ts';

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  return sig.every((b, i) => bytes[offset + i] === b);
}

/** Checks the file signature matches the extension. Returns a problem or ''. */
export function imageBytesProblem(path: string, bytes: Uint8Array): string {
  const ext = extensionOf(path);
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return startsWith(bytes, [0xff, 0xd8, 0xff]) ? '' : 'is not a JPEG file';
    case 'png':
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ? '' : 'is not a PNG file';
    case 'webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP' ? '' : 'is not a WebP file';
    case 'avif':
      return ascii(4, 8) === 'ftyp' && /avi[fs]/.test(ascii(8, 12)) ? '' : 'is not an AVIF file';
    case 'svg': {
      const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes).slice(0, 200_000);
      if (!/<svg[\s>]/i.test(text)) return 'is not an SVG file';
      if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:|<!ENTITY|(?:\s|xlink:)href\s*=\s*(?:"(?!#)|'(?!#)|[^"'#\s>])|<iframe|<embed|<object/i.test(text)) {
        return 'contains scripts, event handlers or external references (SVGs must be plain drawings)';
      }
      return '';
    }
    default:
      return 'has an unsupported file type';
  }
}

export interface CollectedImages {
  files: GeneratedFile[];
  /** Paths (as written in the spec) that were copied and can be used in pages. */
  available: Set<string>;
  warnings: string[];
}

export async function collectImages(paths: Iterable<string>, assetsDir: string | undefined): Promise<CollectedImages> {
  const files: GeneratedFile[] = [];
  const available = new Set<string>();
  const warnings: string[] = [];
  const unique = [...new Set(paths)].filter(Boolean);
  if (!unique.length) return { files, available, warnings };
  if (!assetsDir) {
    warnings.push(`${unique.length} image(s) are referenced but no assets folder was given: placeholders are used (${unique.slice(0, 5).join(', ')}${unique.length > 5 ? ', ...' : ''})`);
    return { files, available, warnings };
  }
  let root: string;
  try {
    root = await realpath(resolve(assetsDir));
  } catch {
    warnings.push(`assets folder "${assetsDir}" does not exist: placeholders are used for all images`);
    return { files, available, warnings };
  }
  for (const p of unique) {
    const problem = imagePathProblem(p);
    if (problem) {
      warnings.push(`image "${p}" ${problem}: placeholder used`);
      continue;
    }
    const full = resolve(root, p);
    if (!full.startsWith(root + sep)) {
      warnings.push(`image "${p}" is outside the assets folder: placeholder used`);
      continue;
    }
    try {
      const real = await realpath(full);
      if (!real.startsWith(root + sep)) {
        warnings.push(`image "${p}" links outside the assets folder: placeholder used`);
        continue;
      }
      const info = await stat(real);
      if (!info.isFile()) {
        warnings.push(`image "${p}" is not a file: placeholder used`);
        continue;
      }
      if (info.size > MAX_IMAGE_BYTES) {
        warnings.push(`image "${p}" is ${(info.size / 1048576).toFixed(1)} MB (max 5 MB): placeholder used. Resize it to about 1600 px wide.`);
        continue;
      }
      const bytes = new Uint8Array(await readFile(real));
      const bad = imageBytesProblem(p, bytes);
      if (bad) {
        warnings.push(`image "${p}" ${bad}: placeholder used`);
        continue;
      }
      files.push({ path: p, content: bytes });
      available.add(p);
    } catch {
      warnings.push(`image "${p}" was not found in the assets folder: placeholder used`);
    }
  }
  return { files, available, warnings };
}
