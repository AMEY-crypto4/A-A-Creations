// Fill context for message templates: the picked lead or client (name, business, city, phone, email and the
// consent fields), plus a client's quotes and invoices with their figures formatted for a message.
import { all, one } from './db.ts';
import type { AppContext } from './router.ts';
import { notFound } from './errors.ts';
import type { ConsentTarget } from '../shared/templates.ts';

interface Person {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  client_id?: number | null;
  do_not_contact: number;
  whatsapp_opt_in_at: string | null;
  marketing_withdrawn_at: string | null;
  consent_marketing: number | null;
}

interface QuoteRow {
  id: number;
  number: string;
  title: string;
  total: number;
  valid_until: string | null;
  status: string;
}

interface InvoiceRow {
  id: number;
  number: string;
  total: number;
  amount_paid: number;
  due_date: string | null;
  status: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function messageDate(iso: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
}

export interface TemplateContext {
  target: ConsentTarget & { id: number; business_name: string; contact_name: string; phone: string; email: string };
  values: Record<string, string>;
  quotes: Array<{ id: number; label: string }>;
  invoices: Array<{ id: number; label: string }>;
  quote_id: number | null;
  invoice_id: number | null;
}

export function getContext(
  app: AppContext,
  pick: { lead: number | null; client: number | null; quote: number | null; invoice: number | null },
  money: (paise: number) => string
): TemplateContext {
  const kind = pick.lead ? 'lead' : 'client';
  const person = pick.lead
    ? one<Person>(app.db, 'SELECT id, business_name, contact_name, phone, email, city, client_id, do_not_contact, whatsapp_opt_in_at, marketing_withdrawn_at, consent_marketing FROM leads WHERE id = ?', pick.lead)
    : one<Person>(app.db, 'SELECT id, business_name, contact_name, phone, email, city, do_not_contact, whatsapp_opt_in_at, marketing_withdrawn_at, consent_marketing FROM clients WHERE id = ?', pick.client);
  if (!person) throw notFound(kind === 'lead' ? 'Lead not found.' : 'Client not found.');
  const contact = person.contact_name.trim() || person.business_name;
  const values: Record<string, string> = {
    'contact.name': contact,
    'contact.first_name': person.contact_name.trim().split(/\s+/)[0] || person.business_name,
    'contact.business': person.business_name,
    'contact.city': person.city
  };
  // Quotes and invoices belong to clients (a converted lead uses its client's).
  const clientId = kind === 'client' ? person.id : (person.client_id ?? null);
  const quotes = clientId ? all<QuoteRow>(app.db, 'SELECT id, number, title, total, valid_until, status FROM quotes WHERE client_id = ? ORDER BY id DESC LIMIT 20', clientId) : [];
  const invoices = clientId
    ? all<InvoiceRow>(app.db, "SELECT id, number, total, amount_paid, due_date, status FROM invoices WHERE client_id = ? AND status <> 'void' ORDER BY id DESC LIMIT 20", clientId)
    : [];
  const quote = quotes.find((x) => x.id === pick.quote) ?? quotes[0];
  const invoice = invoices.find((x) => x.id === pick.invoice) ?? invoices.find((x) => x.status === 'issued' || x.status === 'part_paid') ?? invoices[0];
  if (quote) {
    Object.assign(values, { 'quote.number': quote.number, 'quote.title': quote.title, 'quote.total': money(quote.total), 'quote.valid_until': messageDate(quote.valid_until) });
  }
  if (invoice) {
    Object.assign(values, {
      'invoice.number': invoice.number,
      'invoice.total': money(invoice.total),
      'invoice.balance': money(invoice.total - invoice.amount_paid),
      'invoice.due_date': messageDate(invoice.due_date)
    });
  }
  return {
    target: {
      kind,
      id: person.id,
      business_name: person.business_name,
      contact_name: person.contact_name,
      phone: person.phone,
      email: person.email,
      do_not_contact: person.do_not_contact,
      whatsapp_opt_in_at: person.whatsapp_opt_in_at,
      marketing_withdrawn_at: person.marketing_withdrawn_at,
      consent_marketing: person.consent_marketing
    },
    values,
    quotes: quotes.map((x) => ({ id: x.id, label: `${x.number || 'Draft'} · ${x.title || 'Quote'} · ${money(x.total)}` })),
    invoices: invoices.map((x) => ({ id: x.id, label: `${x.number || 'Draft'} · ${money(x.total)} · ${x.status.replace('_', ' ')}` })),
    quote_id: quote?.id ?? null,
    invoice_id: invoice?.id ?? null
  };
}
