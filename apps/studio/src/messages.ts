// Prefilled WhatsApp messages. Short, plain and in the owner's voice; the owner edits them in WhatsApp
// before sending. Placeholders in the business profile are never put into a message.
import { isPlaceholder } from '@aa/core';
import { formatDate, formatPaise } from './format.ts';
import type { Catalog } from './hooks.ts';

function sender(catalog: Catalog | null): string {
  const owner = catalog?.business.ownerName ?? '';
  const brand = catalog?.business.brandName ?? 'A&A Creations';
  return owner && !isPlaceholder(owner) ? `${owner} from ${brand}` : brand;
}

export function realOwnerName(catalog: Catalog | null): string {
  const owner = catalog?.business.ownerName ?? '';
  return owner && !isPlaceholder(owner) ? owner : '';
}

export function leadMessage(catalog: Catalog | null, name: string): string {
  return `Hi ${name}, this is ${sender(catalog)}. Following up on our chat about your website. Is now a good time to talk?`;
}

/** First message to a lead who has not been contacted yet. */
export function introMessage(catalog: Catalog | null, name: string): string {
  return `Hi ${name}, this is ${sender(catalog)}. I build simple websites and WhatsApp catalogues for local businesses. Could I share a few ideas for your business? Reply STOP and I will not message again.`;
}

export function quoteMessage(catalog: Catalog | null, q: { name: string; number: string; title: string; total: number; validUntil: string }): string {
  return `Hi ${q.name}, here is quote ${q.number}${q.title ? ` for ${q.title}` : ''}: ${formatPaise(q.total)}, valid until ${formatDate(q.validUntil)}. I am sending the PDF here. Happy to answer any questions. - ${sender(catalog)}`;
}

export function invoiceMessage(catalog: Catalog | null, i: { name: string; number: string; total: number; balance: number; dueDate: string | null }): string {
  const due = i.dueDate ? `, due by ${formatDate(i.dueDate)}` : '';
  const bal = i.balance !== i.total ? ` Balance due: ${formatPaise(i.balance)}.` : '';
  return `Hi ${i.name}, invoice ${i.number} for ${formatPaise(i.total)}${due}.${bal} Payment details and the UPI QR are on the invoice I am sending here. Thank you! - ${sender(catalog)}`;
}

export function projectMessage(catalog: Catalog | null, p: { name: string; project: string; done: number; total: number; next: string }): string {
  const progress = p.total ? ` ${p.done} of ${p.total} steps are done.` : '';
  const next = p.next ? ` Next up: ${p.next}.` : '';
  return `Hi ${p.name}, a quick update on ${p.project}:${progress}${next} I will keep you posted. - ${sender(catalog)}`;
}
