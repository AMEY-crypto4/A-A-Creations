// WhatsApp click-to-chat helpers (wa.me links). No API, no tracking.

/** Keeps digits only. "+91 84540 21541" -> "918454021541". */
export function waDigits(phone: string): string {
  return phone.replace(/\D+/g, '');
}

/** https://wa.me/<digits>?text=<message>. Throws if the number has fewer than 10 digits. */
export function waLink(phone: string, message?: string): string {
  const digits = waDigits(phone);
  if (digits.length < 10 || digits.length > 15) throw new Error('WhatsApp number must have 10 to 15 digits incl. country code');
  return message ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : `https://wa.me/${digits}`;
}

export interface BasketLine {
  code: string;
  name: string;
  qty?: number;
  price?: number;
}

/** Message for an enquiry basket: one line per item with its code. */
export function basketMessage(businessName: string, lines: BasketLine[], itemLabel = 'item'): string {
  const head = `Hi ${businessName}, I'm interested in these ${itemLabel}s from your website:`;
  const body = lines.map((l, i) => {
    const qty = l.qty && l.qty > 1 ? ` × ${l.qty}` : '';
    return `${i + 1}. ${l.name} (${l.code})${qty}`;
  });
  return [head, ...body, '', 'Please share availability and price.'].join('\n');
}
