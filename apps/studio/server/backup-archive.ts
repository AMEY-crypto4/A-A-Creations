// Encrypted backup archives (.aasb): pure functions, no file system access. Used by backup-cli.ts.
//
// Two layers:
//
// 1. Archive (inside the encryption): a list of files packed into one buffer, then gzipped.
//      "AASBPACK"            8 bytes, ASCII
//      version               uint16 BE (1)
//      entry count           uint32 BE
//      per entry:  path length uint16 BE, path (UTF-8, relative POSIX), data length uint64 BE, data
//    Only studio.sqlite, business.json and sites/... are allowed; see archivePathProblem().
//
// 2. Encrypted file (what is written to disk), format version 1:
//      offset  size  field
//      0       16    magic "AA-STUDIO-BACKUP" (ASCII)
//      16      2     format version, uint16 BE (1)
//      18      1     key derivation: 1 = scrypt
//      19      1     cipher: 1 = AES-256-GCM
//      20      4     scrypt N, uint32 BE (power of two)
//      24      4     scrypt r, uint32 BE
//      28      4     scrypt p, uint32 BE
//      32      16    salt (random)
//      48      12    IV (random)
//      60      8     ciphertext length, uint64 BE
//      68      32    header check: HMAC-SHA256(mac key, bytes 0..67)
//      100     n     ciphertext
//      100+n   16    GCM authentication tag
//    scrypt(passphrase, salt) gives 64 bytes: the first 32 are the AES key, the last 32 the HMAC key. The
//    header check lets us say "wrong passphrase" apart from "damaged body". The whole 100-byte header is
//    the GCM additional data, so a change to any header or body byte makes decryption fail.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

export const BACKUP_EXTENSION = '.aasb';
export const BACKUP_MAGIC = Buffer.from('AA-STUDIO-BACKUP', 'ascii');
export const BACKUP_FORMAT_VERSION = 1;
export const PACK_MAGIC = Buffer.from('AASBPACK', 'ascii');
export const PACK_VERSION = 1;
export const MIN_PASSPHRASE_CHARS = 12;

const KDF_SCRYPT = 1;
const CIPHER_AES_256_GCM = 1;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const CHECK_BYTES = 32;
/** Bytes 0..67: everything the header check covers. */
const HEADER_FIELDS_BYTES = 68;
export const HEADER_BYTES = HEADER_FIELDS_BYTES + CHECK_BYTES;

export interface KdfParams {
  N: number;
  r: number;
  p: number;
}

/** scrypt N=2^17, r=8, p=1: 128 MiB of memory and roughly half a second per try on a laptop. */
export const DEFAULT_KDF: KdfParams = { N: 2 ** 17, r: 8, p: 1 };
/** Accepted when reading a file: N 2^14..2^20, r 1..32, p 1..4, and at most 256 MiB of scrypt memory. */
const KDF_MIN_N = 2 ** 14;
const KDF_MAX_N = 2 ** 20;
const KDF_MAX_R = 32;
const KDF_MAX_P = 4;
const KDF_MAX_MEMORY = 256 * 1024 * 1024;

export interface ArchiveLimits {
  maxEntries: number;
  /** UTF-8 bytes of one relative path. */
  maxPathBytes: number;
  maxFileBytes: number;
  /** Sum of all file sizes. Everything is held in memory, so keep this well below the machine's RAM. */
  maxTotalBytes: number;
}

export const DEFAULT_LIMITS: ArchiveLimits = {
  maxEntries: 100_000,
  maxPathBytes: 255,
  maxFileBytes: 1024 * 1024 * 1024,
  maxTotalBytes: 2 * 1024 * 1024 * 1024
};

/** Largest .aasb file we will read: the archive limit plus room for gzip and per-entry overhead. */
export const MAX_BACKUP_FILE_BYTES = DEFAULT_LIMITS.maxTotalBytes + 64 * 1024 * 1024;

export type BackupErrorCode =
  | 'not_backup'
  | 'unsupported_version'
  | 'truncated'
  | 'damaged'
  | 'wrong_passphrase'
  | 'weak_passphrase'
  | 'unsafe_path'
  | 'too_large'
  | 'bad_input';

/** An expected problem with a clear message for the owner. The CLI prints the message without a stack. */
export class BackupError extends Error {
  readonly code: string;
  constructor(code: BackupErrorCode | (string & {}), message: string) {
    super(message);
    this.name = 'BackupError';
    this.code = code;
  }
}

export interface ArchiveEntry {
  /** Relative POSIX path: "studio.sqlite", "business.json" or "sites/...". */
  path: string;
  data: Buffer;
}

// ---------------------------------------------------------------------------------------------------------
// Paths

const WINDOWS_RESERVED = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3])(\.|$)/i;
const WINDOWS_BAD_CHARS = /[<>:"|?*]/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Why a path may not be in a Studio backup, or null when it is fine. Allowed: "studio.sqlite",
 * "business.json" and "sites/<one or more segments>". Refused: absolute paths, drive letters, backslashes,
 * "." and ".." segments, empty segments, control characters, characters or names Windows cannot store.
 */
export function archivePathProblem(p: unknown, maxPathBytes = DEFAULT_LIMITS.maxPathBytes): string | null {
  if (typeof p !== 'string' || p.length === 0) return 'empty path';
  if (Buffer.byteLength(p, 'utf8') > maxPathBytes) return `path longer than ${maxPathBytes} bytes`;
  if (CONTROL_CHARS.test(p)) return 'control character in path';
  if (p.includes('\\')) return 'backslash in path';
  if (p.startsWith('/')) return 'absolute path';
  if (/^[A-Za-z]:/.test(p)) return 'drive letter in path';
  const segments = p.split('/');
  for (const s of segments) {
    if (s === '') return 'empty path segment';
    if (s === '.' || s === '..') return `"${s}" segment in path`;
    if (WINDOWS_BAD_CHARS.test(s)) return 'character Windows cannot store in path';
    if (/[. ]$/.test(s)) return 'path segment ends with a dot or space';
    if (WINDOWS_RESERVED.test(s)) return 'reserved Windows device name in path';
  }
  if (p === 'studio.sqlite' || p === 'business.json') return null;
  if (segments[0] === 'sites' && segments.length >= 2) return null;
  return 'not allowed in a Studio backup (only studio.sqlite, business.json and sites/...)';
}

/** Throws unless every path is allowed, unique (ignoring case) and no file is also used as a folder. */
function checkEntryPaths(paths: string[], limits: ArchiveLimits): void {
  const files = new Set<string>();
  const folders = new Set<string>();
  for (const p of paths) {
    const problem = archivePathProblem(p, limits.maxPathBytes);
    if (problem) throw new BackupError('unsafe_path', `Unsafe path in backup (${problem}): ${JSON.stringify(String(p).slice(0, 120))}`);
    const key = p.normalize('NFC').toLowerCase();
    if (files.has(key)) throw new BackupError('unsafe_path', `Duplicate path in backup: ${JSON.stringify(p)}`);
    files.add(key);
    const parts = key.split('/');
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join('/'));
  }
  for (const f of files) {
    if (folders.has(f)) throw new BackupError('unsafe_path', `Path used as both a file and a folder in backup: ${JSON.stringify(f)}`);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Pack and unpack

/** Packs files into one length-prefixed buffer and gzips it. Refuses paths unpack would refuse. */
export function packArchive(entries: ArchiveEntry[], limits: ArchiveLimits = DEFAULT_LIMITS): Buffer {
  if (entries.length > limits.maxEntries) throw new BackupError('too_large', `Too many files for one backup (${entries.length}; the limit is ${limits.maxEntries}).`);
  checkEntryPaths(
    entries.map((e) => e.path),
    limits
  );
  let total = 0;
  const parts: Buffer[] = [];
  const head = Buffer.alloc(PACK_MAGIC.length + 6);
  PACK_MAGIC.copy(head, 0);
  head.writeUInt16BE(PACK_VERSION, PACK_MAGIC.length);
  head.writeUInt32BE(entries.length, PACK_MAGIC.length + 2);
  parts.push(head);
  for (const e of entries) {
    if (!Buffer.isBuffer(e.data)) throw new BackupError('bad_input', `No data for ${e.path}.`);
    if (e.data.length > limits.maxFileBytes) throw new BackupError('too_large', `${e.path} is larger than the ${formatBytes(limits.maxFileBytes)} limit for one file.`);
    total += e.data.length;
    if (total > limits.maxTotalBytes) throw new BackupError('too_large', `The backup would be larger than the ${formatBytes(limits.maxTotalBytes)} limit.`);
    const name = Buffer.from(e.path, 'utf8');
    const meta = Buffer.alloc(2 + name.length + 8);
    meta.writeUInt16BE(name.length, 0);
    name.copy(meta, 2);
    meta.writeBigUInt64BE(BigInt(e.data.length), 2 + name.length);
    parts.push(meta, e.data);
  }
  return gzipSync(Buffer.concat(parts));
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Gunzips and parses an archive made by packArchive, refusing unsafe paths, duplicates and oversize data. */
export function unpackArchive(gz: Buffer, limits: ArchiveLimits = DEFAULT_LIMITS): ArchiveEntry[] {
  const maxRaw = PACK_MAGIC.length + 6 + limits.maxEntries * (2 + limits.maxPathBytes + 8) + limits.maxTotalBytes;
  let raw: Buffer;
  try {
    raw = gunzipSync(gz, { maxOutputLength: maxRaw });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'ERR_BUFFER_TOO_LARGE' || err instanceof RangeError) throw new BackupError('too_large', `The backup unpacks to more than the ${formatBytes(limits.maxTotalBytes)} limit.`);
    throw new BackupError('damaged', 'The backup contents could not be unpacked (damaged archive).');
  }
  const bad = (why: string) => new BackupError('damaged', `The backup contents are damaged (${why}).`);
  if (raw.length < PACK_MAGIC.length + 6 || !raw.subarray(0, PACK_MAGIC.length).equals(PACK_MAGIC)) throw bad('no archive header');
  const version = raw.readUInt16BE(PACK_MAGIC.length);
  if (version !== PACK_VERSION) throw new BackupError('unsupported_version', `The archive inside this backup uses version ${version}; this Studio reads version ${PACK_VERSION}. Update Studio, then try again.`);
  const count = raw.readUInt32BE(PACK_MAGIC.length + 2);
  if (count > limits.maxEntries) throw new BackupError('too_large', `The backup lists ${count} files; the limit is ${limits.maxEntries}.`);
  let off = PACK_MAGIC.length + 6;
  let total = 0;
  const entries: ArchiveEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (off + 2 > raw.length) throw bad('entry cut short');
    const nameLen = raw.readUInt16BE(off);
    off += 2;
    if (nameLen === 0 || nameLen > limits.maxPathBytes) throw new BackupError('unsafe_path', `Unsafe path in backup (path length ${nameLen} bytes).`);
    if (off + nameLen + 8 > raw.length) throw bad('entry cut short');
    let name: string;
    try {
      name = utf8.decode(raw.subarray(off, off + nameLen));
    } catch {
      throw new BackupError('unsafe_path', 'Unsafe path in backup (not valid UTF-8).');
    }
    off += nameLen;
    const size = raw.readBigUInt64BE(off);
    off += 8;
    if (size > BigInt(limits.maxFileBytes)) throw new BackupError('too_large', `${name.slice(0, 120)} is larger than the ${formatBytes(limits.maxFileBytes)} limit for one file.`);
    const n = Number(size);
    total += n;
    if (total > limits.maxTotalBytes) throw new BackupError('too_large', `The backup unpacks to more than the ${formatBytes(limits.maxTotalBytes)} limit.`);
    if (off + n > raw.length) throw bad('file data cut short');
    entries.push({ path: name, data: raw.subarray(off, off + n) });
    off += n;
  }
  if (off !== raw.length) throw bad('extra bytes after the last file');
  checkEntryPaths(
    entries.map((e) => e.path),
    limits
  );
  return entries;
}

// ---------------------------------------------------------------------------------------------------------
// Encrypt and decrypt

function kdfProblem(k: KdfParams): string | null {
  const { N, r, p } = k;
  if (!Number.isInteger(N) || N < KDF_MIN_N || N > KDF_MAX_N || (N & (N - 1)) !== 0) return 'scrypt N must be a power of two from 2^14 to 2^20';
  if (!Number.isInteger(r) || r < 1 || r > KDF_MAX_R) return `scrypt r must be 1 to ${KDF_MAX_R}`;
  if (!Number.isInteger(p) || p < 1 || p > KDF_MAX_P) return `scrypt p must be 1 to ${KDF_MAX_P}`;
  if (128 * N * r > KDF_MAX_MEMORY) return 'scrypt settings need too much memory';
  return null;
}

function deriveKeys(passphrase: string, salt: Buffer, k: KdfParams): { encKey: Buffer; macKey: Buffer } {
  const out = scryptSync(passphrase.normalize('NFC'), salt, 64, { N: k.N, r: k.r, p: k.p, maxmem: 128 * k.N * k.r + 32 * 1024 * 1024 });
  return { encKey: out.subarray(0, 32), macKey: out.subarray(32, 64) };
}

function headerCheck(macKey: Buffer, fields: Buffer): Buffer {
  return createHmac('sha256', macKey).update(fields).digest();
}

export function passphraseProblem(passphrase: unknown): string | null {
  if (typeof passphrase !== 'string' || passphrase.length === 0) return 'The passphrase is empty.';
  if ([...passphrase].length < MIN_PASSPHRASE_CHARS) return `Use a passphrase of at least ${MIN_PASSPHRASE_CHARS} characters (a few unrelated words works well).`;
  return null;
}

/** Encrypts plaintext with a passphrase-derived key. Returns the complete .aasb file. */
export function encryptBackup(plain: Buffer, passphrase: string, kdf: KdfParams = DEFAULT_KDF): Buffer {
  const weak = passphraseProblem(passphrase);
  if (weak) throw new BackupError('weak_passphrase', weak);
  const kp = kdfProblem(kdf);
  if (kp) throw new BackupError('bad_input', kp);
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const fields = Buffer.alloc(HEADER_FIELDS_BYTES);
  BACKUP_MAGIC.copy(fields, 0);
  fields.writeUInt16BE(BACKUP_FORMAT_VERSION, 16);
  fields.writeUInt8(KDF_SCRYPT, 18);
  fields.writeUInt8(CIPHER_AES_256_GCM, 19);
  fields.writeUInt32BE(kdf.N, 20);
  fields.writeUInt32BE(kdf.r, 24);
  fields.writeUInt32BE(kdf.p, 28);
  salt.copy(fields, 32);
  iv.copy(fields, 48);
  fields.writeBigUInt64BE(BigInt(plain.length), 60);
  const { encKey, macKey } = deriveKeys(passphrase, salt, kdf);
  try {
    const header = Buffer.concat([fields, headerCheck(macKey, fields)]);
    const cipher = createCipheriv('aes-256-gcm', encKey, iv, { authTagLength: TAG_BYTES });
    cipher.setAAD(header);
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([header, body, cipher.getAuthTag()]);
  } finally {
    encKey.fill(0);
    macKey.fill(0);
  }
}

export interface BackupHeader {
  version: number;
  kdf: KdfParams;
  salt: Buffer;
  iv: Buffer;
  bodyBytes: number;
}

/** Reads and checks the header without the passphrase: magic, version, settings and file length. */
export function readBackupHeader(file: Buffer): BackupHeader {
  if (file.length < BACKUP_MAGIC.length) {
    if (file.length === 0 || BACKUP_MAGIC.subarray(0, file.length).equals(file)) throw truncated();
    throw notBackup();
  }
  if (!file.subarray(0, BACKUP_MAGIC.length).equals(BACKUP_MAGIC)) throw notBackup();
  if (file.length < 18) throw truncated();
  const version = file.readUInt16BE(16);
  if (version > BACKUP_FORMAT_VERSION) {
    throw new BackupError('unsupported_version', `This backup was made by a newer version of Studio (backup format ${version}; this Studio reads format ${BACKUP_FORMAT_VERSION}). Update Studio, then try again.`);
  }
  if (version !== BACKUP_FORMAT_VERSION) throw damaged(`unknown format version ${version}`);
  if (file.length < HEADER_BYTES) throw truncated();
  if (file.readUInt8(18) !== KDF_SCRYPT || file.readUInt8(19) !== CIPHER_AES_256_GCM) throw damaged('unknown encryption settings');
  const kdf: KdfParams = { N: file.readUInt32BE(20), r: file.readUInt32BE(24), p: file.readUInt32BE(28) };
  if (kdfProblem(kdf)) throw damaged('bad key settings');
  const body = file.readBigUInt64BE(60);
  const expected = BigInt(HEADER_BYTES) + body + BigInt(TAG_BYTES);
  if (BigInt(file.length) < expected) throw truncated();
  if (BigInt(file.length) > expected) throw damaged('extra bytes at the end');
  return { version, kdf, salt: Buffer.from(file.subarray(32, 48)), iv: Buffer.from(file.subarray(48, 60)), bodyBytes: Number(body) };
}

/** Checks the header, derives the key and decrypts. Any changed byte, or a wrong passphrase, throws. */
export function decryptBackup(file: Buffer, passphrase: string): Buffer {
  if (typeof passphrase !== 'string' || passphrase.length === 0) throw new BackupError('wrong_passphrase', 'No passphrase given.');
  const h = readBackupHeader(file);
  const { encKey, macKey } = deriveKeys(passphrase, h.salt, h.kdf);
  try {
    const fields = file.subarray(0, HEADER_FIELDS_BYTES);
    const check = file.subarray(HEADER_FIELDS_BYTES, HEADER_BYTES);
    if (!timingSafeEqual(headerCheck(macKey, fields), check)) {
      throw new BackupError('wrong_passphrase', 'Wrong passphrase (or the start of the file is damaged). Check the passphrase and try again.');
    }
    const decipher = createDecipheriv('aes-256-gcm', encKey, h.iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(file.subarray(0, HEADER_BYTES));
    decipher.setAuthTag(file.subarray(file.length - TAG_BYTES));
    const body = file.subarray(HEADER_BYTES, file.length - TAG_BYTES);
    try {
      return Buffer.concat([decipher.update(body), decipher.final()]);
    } catch {
      throw new BackupError('damaged', 'The passphrase is right, but the backup file is damaged or has been changed. Use another copy of the backup.');
    }
  } finally {
    encKey.fill(0);
    macKey.fill(0);
  }
}

function notBackup(): BackupError {
  return new BackupError('not_backup', `This file is not an A&A Studio backup (${BACKUP_EXTENSION}).`);
}
function truncated(): BackupError {
  return new BackupError('truncated', 'The backup file is incomplete (it was cut short, perhaps while copying). Use another copy of the backup.');
}
function damaged(why: string): BackupError {
  return new BackupError('damaged', `The backup file is damaged (${why}). Use another copy of the backup.`);
}

// ---------------------------------------------------------------------------------------------------------
// Whole file

/** Packs, gzips and encrypts. Returns the bytes of a .aasb file. */
export function createBackupFile(entries: ArchiveEntry[], passphrase: string, opts: { kdf?: KdfParams; limits?: ArchiveLimits } = {}): Buffer {
  return encryptBackup(packArchive(entries, opts.limits), passphrase, opts.kdf);
}

/** Decrypts, verifies and unpacks a .aasb file. */
export function openBackupFile(file: Buffer, passphrase: string, limits: ArchiveLimits = DEFAULT_LIMITS): ArchiveEntry[] {
  return unpackArchive(decryptBackup(file, passphrase), limits);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
