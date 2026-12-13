// QR matrix from the `qrcode` package (browser build), plus caption presets and the defaults for each type.
import QRCode from 'qrcode';
import type { QrMatrix, QrLevel } from '../../../shared/qr-render.ts';
import type { QrFields, QrKind } from '../../../shared/qr.ts';

export function makeMatrix(payload: string, level: QrLevel): { matrix: QrMatrix | null; error: string } {
  try {
    const code = QRCode.create(payload, { errorCorrectionLevel: level });
    const m = code.modules;
    return { matrix: { size: m.size, isDark: (x, y) => m.get(y, x) === 1 }, error: '' };
  } catch {
    return { matrix: null, error: 'Too much text for one QR code. Shorten it, or use a lower error correction level.' };
  }
}

export const CAPTIONS = [
  'Scan to pay',
  'Scan for our catalogue',
  'Scan to chat on WhatsApp',
  'Scan to review us on Google',
  'Scan for the menu',
  'Scan to call us',
  'Scan to save our contact',
  'Scan to join our Wi-Fi',
  'Scan to visit our website'
];

export const DEFAULT_CAPTION: Record<QrKind, string> = {
  url: 'Scan to visit our website',
  whatsapp: 'Scan to chat on WhatsApp',
  upi: 'Scan to pay',
  review: 'Scan to review us on Google',
  phone: 'Scan to call us',
  vcard: 'Scan to save our contact',
  wifi: 'Scan to join our Wi-Fi',
  text: ''
};

export interface QrOptions {
  level: QrLevel;
  fg: string;
  bg: string;
  quiet: number;
  size: number;
  caption: string;
}

export const DEFAULT_OPTIONS: QrOptions = { level: 'M', fg: '#14161f', bg: '#ffffff', quiet: 4, size: 2048, caption: '' };

/** Line printed under the code on the sheets, so people who cannot scan still get the detail. */
export function sheetFooter(kind: QrKind, f: QrFields): string {
  const v = (k: string) => (f[k] ?? '').trim();
  switch (kind) {
    case 'upi':
      return v('vpa') ? `UPI ID: ${v('vpa')}` : '';
    case 'whatsapp':
    case 'phone':
      return v('phone');
    case 'url':
      return v('url').replace(/^https?:\/\//, '').replace(/\/$/, '');
    case 'wifi':
      return v('ssid') ? `Wi-Fi: ${v('ssid')}` : '';
    default:
      return '';
  }
}

export function svgFile(svg: string): Blob {
  return new Blob([svg], { type: 'image/svg+xml' });
}
