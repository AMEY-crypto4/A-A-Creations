// Tiny image files for the site generator tests: a 1x1 PNG (optionally with a text chunk), a JPEG skeleton
// with EXIF orientation, GPS-like text and a comment, and a WebP with an EXIF chunk. Fictional data only.

/** 1x1 PNG. */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
}

/** The PNG with a tEXt chunk after IHDR and junk after IEND. */
export function pngWithText(text: string): Buffer {
  const ihdrEnd = 8 + 25;
  return Buffer.concat([PNG.subarray(0, ihdrEnd), chunk('tEXt', Buffer.from(`Comment\0${text}`, 'latin1')), PNG.subarray(ihdrEnd), Buffer.from('TRAILING-SECRET')]);
}

/** JPEG skeleton: APP0 JFIF, APP1 EXIF (orientation 6 + a text tag), a comment, SOS, EOI. */
export function jpegWithExif(secret: string): Buffer {
  const jfif = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  // Little-endian TIFF: IFD0 with Orientation=6, then the secret text appended.
  const tiff = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const exifData = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, Buffer.from(secret, 'latin1')]);
  const app1Len = Buffer.alloc(2);
  app1Len.writeUInt16BE(exifData.length + 2);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), app1Len, exifData]);
  const com = Buffer.concat([Buffer.from([0xff, 0xfe, 0x00, secret.length + 2]), Buffer.from(secret, 'latin1')]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x12, 0x34, 0xff, 0xd9]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, app1, com, sos]);
}

/** WebP container: VP8X (EXIF flag set), a fake VP8L chunk and an EXIF chunk holding the secret. */
export function webpWithExif(secret: string): Buffer {
  const c = (fourcc: string, data: Buffer) => {
    const size = Buffer.alloc(4);
    size.writeUInt32LE(data.length);
    return Buffer.concat([Buffer.from(fourcc, 'latin1'), size, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
  };
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x08;
  const body = Buffer.concat([c('VP8X', vp8x), c('VP8L', Buffer.from([0x2f, 0, 0, 0, 0])), c('EXIF', Buffer.from(secret, 'latin1'))]);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}

export const b64 = (b: Buffer) => b.toString('base64');
