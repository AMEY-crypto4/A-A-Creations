// QR codes as PNG data URLs (rendered by the UI with <img>, allowed by img-src data:).
import QRCode from 'qrcode';

export function qrDataUrl(text: string, width = 220): Promise<string> {
  return QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 1, width, color: { dark: '#14161f', light: '#ffffff' } });
}

/** upi://pay link. Amount in rupees with 2 decimals; tn (note) carries the invoice number. */
export function upiUri(opts: { pa: string; pn: string; amountPaise: number; note: string }): string {
  const params = [
    `pa=${encodeURIComponent(opts.pa)}`,
    `pn=${encodeURIComponent(opts.pn)}`,
    `am=${(opts.amountPaise / 100).toFixed(2)}`,
    'cu=INR',
    `tn=${encodeURIComponent(opts.note)}`
  ];
  return `upi://pay?${params.join('&')}`;
}
