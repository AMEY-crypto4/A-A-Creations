// Image uploads for client sites: JPEG, PNG and WebP (plus a plain SVG for logos), max 5 MB, type taken
// from the file's first bytes (the extension must agree), metadata stripped without any extra package:
// JPEG drops EXIF/XMP/IPTC/comments (keeping only the rotation flag), PNG keeps only image chunks, WebP drops
// its EXIF and XMP chunks. Files live in <dataDir>/sites/<siteId>/images/<name>; names are checked against a
// strict pattern and every path is resolved and checked to stay inside that folder.
import { badRequest } from '../errors.ts';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_SVG_BYTES = 512 * 1024;
/** JSON body limit for uploads: base64 of 5 MB plus room for the other fields. Checked before buffering. */
export const UPLOAD_BODY_LIMIT = Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 16 * 1024;
export const IMAGE_KINDS = ['catalogue', 'gallery', 'logo'] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];
export type ImageType = 'jpg' | 'png' | 'webp' | 'svg';

/** Stored file names: lowercase letters, digits, dot, dash, underscore; one known extension. */
export const IMAGE_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,79}\.(jpg|png|webp|svg)$/;

// ------------------------------------------------------------------------------------------- type checks

function startsWith(b: Uint8Array, sig: number[], at = 0): boolean {
  return sig.every((x, i) => b[at + i] === x);
}

function ascii(b: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...b.subarray(from, to));
}

/** Type from the magic bytes, or null. SVG is only recognised when allowSvg is set (logos). */
export function detectImageType(b: Uint8Array, allowSvg = false): ImageType | null {
  if (b.length >= 3 && startsWith(b, [0xff, 0xd8, 0xff])) return 'jpg';
  if (b.length >= 8 && startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'webp';
  if (allowSvg) {
    const head = new TextDecoder('utf-8', { fatal: false }).decode(b.subarray(0, 4096)).replace(/^﻿/, '').trimStart();
    if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) return 'svg';
  }
  return null;
}

const EXT_TYPE: Record<string, ImageType> = { jpg: 'jpg', jpeg: 'jpg', png: 'png', webp: 'webp', svg: 'svg' };

export function extensionType(filename: string): ImageType | null {
  const m = /\.([A-Za-z0-9]+)$/.exec(filename);
  return m ? (EXT_TYPE[(m[1] as string).toLowerCase()] ?? null) : null;
}

/** Problem with an SVG logo ('' when it is a plain drawing). Stricter than the generator's own check. */
export function svgProblem(text: string): string {
  if (!/<svg[\s>]/i.test(text)) return 'is not an SVG drawing';
  if (/<script|<foreignObject|<iframe|<embed|<object|<!ENTITY|<!DOCTYPE|javascript:|@import/i.test(text)) return 'contains scripts or embedded content';
  if (/\son[a-z]+\s*=/i.test(text)) return 'contains event handlers';
  if (/(?:\s|:)href\s*=\s*(?:"(?!#)|'(?!#)|[^"'#\s>])/i.test(text)) return 'links to other files (only #references are allowed)';
  if (/url\(\s*['"]?(?!#)/i.test(text)) return 'loads other files through url()';
  return '';
}

// ------------------------------------------------------------------------------------------- metadata

/** Orientation (1-8) from an EXIF APP1 payload (starting at "Exif\0\0"), or 1. */
function exifOrientation(seg: Uint8Array): number {
  try {
    const t = 6;
    const le = ascii(seg, t, t + 2) === 'II';
    const u16 = (o: number) => (le ? (seg[o] as number) | ((seg[o + 1] as number) << 8) : ((seg[o] as number) << 8) | (seg[o + 1] as number));
    const u32 = (o: number) => (le ? u16(o) + u16(o + 2) * 65536 : u16(o) * 65536 + u16(o + 2));
    const ifd = t + u32(t + 4);
    const count = u16(ifd);
    for (let i = 0; i < count && i < 200; i++) {
      const e = ifd + 2 + i * 12;
      if (e + 12 > seg.length) break;
      if (u16(e) === 0x0112) {
        const v = u16(e + 8);
        return v >= 1 && v <= 8 ? v : 1;
      }
    }
  } catch {
    /* unreadable EXIF: treat as upright */
  }
  return 1;
}

/** A minimal EXIF APP1 segment holding only the orientation tag (so phone photos stay the right way up). */
function orientationSegment(orientation: number): Uint8Array {
  const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0];
  const data = [...[0x45, 0x78, 0x69, 0x66, 0, 0], ...tiff];
  const len = data.length + 2;
  return Uint8Array.from([0xff, 0xe1, len >> 8, len & 255, ...data]);
}

function stripJpeg(b: Uint8Array): Uint8Array {
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let pos = 2;
  let orientation = 1;
  let insertAt = 1;
  while (pos < b.length) {
    if (b[pos] !== 0xff) throw new Error('bad marker');
    let m = pos + 1;
    while (b[m] === 0xff && m < b.length) m++;
    const marker = b[m] as number;
    const start = pos;
    if (marker === 0xd9) {
      out.push(b.subarray(start, m + 1));
      break;
    }
    if (marker === 0xda) {
      out.push(b.subarray(start));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(b.subarray(start, m + 1));
      pos = m + 1;
      continue;
    }
    if (m + 2 >= b.length) throw new Error('truncated');
    const len = ((b[m + 1] as number) << 8) | (b[m + 2] as number);
    const end = m + 1 + len;
    if (len < 2 || end > b.length) throw new Error('truncated');
    const payload = b.subarray(m + 3, end);
    let keep = true;
    if (marker === 0xe1) {
      if (ascii(payload, 0, 6) === 'Exif\0\0') orientation = exifOrientation(payload);
      keep = false;
    } else if (marker === 0xe2) keep = ascii(payload, 0, 12) === 'ICC_PROFILE\0';
    else if (marker === 0xfe || (marker >= 0xe3 && marker <= 0xef && marker !== 0xee)) keep = false;
    if (keep) {
      out.push(b.subarray(start, end));
      if (marker === 0xe0) insertAt = out.length;
    }
    pos = end;
  }
  if (orientation !== 1) out.splice(insertAt, 0, orientationSegment(orientation));
  return Buffer.concat(out);
}

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT']);

function stripPng(b: Uint8Array): Uint8Array {
  const out: Uint8Array[] = [b.subarray(0, 8)];
  let pos = 8;
  let ended = false;
  while (pos + 12 <= b.length) {
    const len = (((b[pos] as number) << 24) >>> 0) + ((b[pos + 1] as number) << 16) + ((b[pos + 2] as number) << 8) + (b[pos + 3] as number);
    const type = ascii(b, pos + 4, pos + 8);
    const end = pos + 12 + len;
    if (end > b.length) throw new Error('truncated');
    if (PNG_KEEP.has(type)) out.push(b.subarray(pos, end));
    pos = end;
    if (type === 'IEND') {
      ended = true;
      break; // anything after IEND (a hidden second file) is dropped
    }
  }
  if (!ended) throw new Error('no IEND');
  return Buffer.concat(out);
}

function stripWebp(b: Uint8Array): Uint8Array {
  const u32 = (o: number) => ((b[o] as number) | ((b[o + 1] as number) << 8) | ((b[o + 2] as number) << 16)) + (b[o + 3] as number) * 16777216;
  const riffEnd = Math.min(b.length, 8 + u32(4));
  const chunks: Uint8Array[] = [];
  let pos = 12;
  while (pos + 8 <= riffEnd) {
    const fourcc = ascii(b, pos, pos + 4);
    const size = u32(pos + 4);
    const end = pos + 8 + size + (size % 2);
    if (pos + 8 + size > riffEnd) throw new Error('truncated');
    if (['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP'].includes(fourcc)) {
      const chunk = Buffer.from(b.subarray(pos, Math.min(end, riffEnd)));
      if (fourcc === 'VP8X' && chunk.length > 8) chunk[8] = (chunk[8] as number) & ~0x0c; // clear EXIF and XMP flags
      chunks.push(chunk.length % 2 ? Buffer.concat([chunk, Buffer.alloc(1)]) : chunk);
    }
    pos = end;
  }
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}

/** Copy of the image without metadata. Throws a 400 when the file structure cannot be read. */
export function stripMetadata(type: ImageType, bytes: Uint8Array): Uint8Array {
  try {
    if (type === 'jpg') return stripJpeg(bytes);
    if (type === 'png') return stripPng(bytes);
    if (type === 'webp') return stripWebp(bytes);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return Buffer.from(text.replace(/<metadata[\s\S]*?<\/metadata>/gi, '').replace(/<!--[\s\S]*?-->/g, ''), 'utf8');
  } catch {
    throw badRequest(`This ${type.toUpperCase()} file looks damaged. Export it again and retry.`);
  }
}
