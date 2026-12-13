// Site folders on disk: <dataDir>/sites/<siteId>/images/. Ids are integers and file names match
// IMAGE_NAME_RE; every resolved path is checked to stay under the site's folder, so a crafted name can
// never reach another file. Never inside the repo: dataDir is STUDIO_DATA_DIR (default <repo>/studio-data,
// which is git-ignored).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { badRequest, notFound, tooLarge } from '../errors.ts';
import {
  detectImageType,
  extensionType,
  IMAGE_NAME_RE,
  MAX_IMAGE_BYTES,
  MAX_SVG_BYTES,
  stripMetadata,
  svgProblem
} from './images.ts';
import type { ImageKind, ImageType } from './images.ts';

const MARKER = '.studio-site';

function checkId(siteId: number): string {
  if (!Number.isSafeInteger(siteId) || siteId < 1) throw badRequest('Bad site id.');
  return String(siteId);
}

/** <dataDir>/sites/<id>, resolved. */
export function siteDir(dataDir: string, siteId: number): string {
  const root = path.resolve(dataDir, 'sites');
  const dir = path.resolve(root, checkId(siteId));
  if (!dir.startsWith(root + path.sep)) throw badRequest('Bad site id.');
  return dir;
}

/** The assets folder handed to @aa/sitegen (spec image paths are "images/<name>" inside it). */
export function assetsDir(dataDir: string, siteId: number): string {
  return siteDir(dataDir, siteId);
}

export function imagesDir(dataDir: string, siteId: number): string {
  return path.join(siteDir(dataDir, siteId), 'images');
}

/** Absolute path of one stored image, after checking the name. Throws 400 for a bad name. */
export function imagePath(dataDir: string, siteId: number, name: string): string {
  if (typeof name !== 'string' || !IMAGE_NAME_RE.test(name)) throw badRequest('Bad image name.');
  const dir = imagesDir(dataDir, siteId);
  const full = path.resolve(dir, name);
  if (!full.startsWith(dir + path.sep) || path.dirname(full) !== dir) throw badRequest('Bad image name.');
  return full;
}

export function ensureSiteDir(dataDir: string, siteId: number): string {
  const dir = imagesDir(dataDir, siteId);
  mkdirSync(dir, { recursive: true });
  const marker = path.join(siteDir(dataDir, siteId), MARKER);
  if (!existsSync(marker)) writeFileSync(marker, 'Studio site generator folder. Deleted with the site.\n');
  return dir;
}

export interface StoredImage {
  name: string;
  /** Path to use in the spec, e.g. "images/rg-104.jpg". */
  path: string;
  bytes: number;
  type: ImageType;
}

export function listImages(dataDir: string, siteId: number): StoredImage[] {
  const dir = imagesDir(dataDir, siteId);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => IMAGE_NAME_RE.test(n))
    .map((n) => ({ name: n, path: `images/${n}`, bytes: statSync(path.join(dir, n)).size, type: extensionType(n) as ImageType }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** A safe stored name from the uploaded file name: lowercase, dashes, the extension of the real type. */
export function safeName(original: string, type: ImageType): string {
  const base = original
    .replace(/\.[A-Za-z0-9]+$/, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+|[-._]+$/g, '')
    .slice(0, 60);
  return `${base || 'image'}.${type}`;
}

const TYPE_LABEL: Record<ImageType, string> = { jpg: 'JPEG', png: 'PNG', webp: 'WebP', svg: 'SVG' };

/** Decodes a base64 upload (size checked on the text before decoding). */
export function decodeBase64(data: unknown): Buffer {
  if (typeof data !== 'string' || !data) throw badRequest('No file data.', { data: 'Choose a file.' });
  const clean = data.replace(/^data:[a-z/+.-]+;base64,/i, '');
  if (clean.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4) throw tooLarge('Images can be at most 5 MB. Resize it to about 1600 px wide.');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) throw badRequest('The file data is not valid base64.');
  return Buffer.from(clean, 'base64');
}

/**
 * Checks and stores one upload. The type comes from the magic bytes and must agree with the file name's
 * extension; SVG is allowed for logos only. Metadata is stripped before writing. Same name = replaced.
 */
export function saveImage(dataDir: string, siteId: number, kind: ImageKind, filename: string, raw: Buffer): StoredImage & { replaced: boolean } {
  if (raw.length === 0) throw badRequest('The file is empty.');
  if (raw.length > MAX_IMAGE_BYTES) throw tooLarge('Images can be at most 5 MB. Resize it to about 1600 px wide.');
  const declared = extensionType(filename);
  const actual = detectImageType(raw, kind === 'logo');
  if (!actual) {
    throw badRequest(kind === 'logo' ? 'Use a JPEG, PNG, WebP or SVG file.' : 'Use a JPEG, PNG or WebP photo.', { file: 'This file is not a JPEG, PNG or WebP image.' });
  }
  if (!declared) throw badRequest('The file name needs an image extension (.jpg, .png, .webp).', { file: 'Unknown extension.' });
  if (declared !== actual) {
    throw badRequest(`"${filename.slice(0, 80)}" is really a ${TYPE_LABEL[actual]} file, not ${TYPE_LABEL[declared]}. Rename it or export it again.`, { file: 'The extension does not match the file contents.' });
  }
  if (actual === 'svg') {
    if (raw.length > MAX_SVG_BYTES) throw tooLarge('SVG logos can be at most 512 KB.');
    let text = '';
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    } catch {
      throw badRequest('The SVG file is not UTF-8 text.');
    }
    const problem = svgProblem(text);
    if (problem) throw badRequest(`This SVG ${problem}. Export a plain SVG (no scripts or linked files).`, { file: 'Unsafe SVG.' });
  }
  const clean = stripMetadata(actual, raw);
  const name = safeName(filename, actual);
  const dir = ensureSiteDir(dataDir, siteId);
  const full = imagePath(dataDir, siteId, name);
  const replaced = existsSync(full);
  if (!full.startsWith(dir + path.sep)) throw badRequest('Bad image name.');
  writeFileSync(full, clean);
  return { name, path: `images/${name}`, bytes: clean.length, type: actual, replaced };
}

export function readImage(dataDir: string, siteId: number, name: string): Buffer {
  const full = imagePath(dataDir, siteId, name);
  if (!existsSync(full) || !statSync(full).isFile()) throw notFound('Image not found.');
  return readFileSync(full);
}

export function deleteImage(dataDir: string, siteId: number, name: string): void {
  const full = imagePath(dataDir, siteId, name);
  if (!existsSync(full)) throw notFound('Image not found.');
  rmSync(full, { force: true });
}

/** Removes the site's folder (images and marker). */
export function removeSiteFiles(dataDir: string, siteId: number): void {
  const dir = siteDir(dataDir, siteId);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}

/**
 * Deletes Studio site folders whose site row is gone (for example after a client was deleted, which
 * cascades to its sites in the database). Only numeric folders that carry the Studio marker are touched.
 */
export function pruneOrphanFolders(dataDir: string, liveIds: Set<number>): number {
  const root = path.resolve(dataDir, 'sites');
  if (!existsSync(root)) return 0;
  let removed = 0;
  for (const entry of readdirSync(root)) {
    if (!/^\d{1,12}$/.test(entry)) continue;
    const id = Number(entry);
    if (liveIds.has(id)) continue;
    const dir = path.join(root, entry);
    if (!existsSync(path.join(dir, MARKER))) continue;
    rmSync(dir, { recursive: true, force: true });
    removed++;
  }
  return removed;
}
