// Shapes of the audit API responses and the WhatsApp summary for a report.
import { isPlaceholder } from '@aa/core';
import type { Catalog } from '../../hooks.ts';
import type { AuditFinding } from '../../../shared/finder.ts';
import type { LeadStatus } from '../../../shared/constants.ts';

export interface AuditSummary {
  id: number;
  url: string;
  final_url: string;
  lead_id: number | null;
  lead_name: string | null;
  batch: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  score: number | null;
  error: string;
  created_at: string;
  fetched_at: string | null;
}

export interface AuditList {
  audits: AuditSummary[];
  queue: { queued: number; running: number };
  batch: { id: string; total: number; done: number; failed: number } | null;
}

export interface AuditReport {
  audit: Omit<AuditSummary, 'lead_name'> & { findings: AuditFinding[]; metrics: Record<string, unknown> };
  top: AuditFinding[];
  lead: {
    id: number;
    business_name: string;
    contact_name: string;
    phone: string;
    status: LeadStatus;
    contact_count: number;
    first_contacted_on: string | null;
    whatsapp_opt_in_at: string | null;
    do_not_contact: number;
    marketing_withdrawn_at: string | null;
  } | null;
  queue: { queued: number; running: number };
}

export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** WhatsApp text: score and the top three problems, in the owner's voice. The owner edits it before sending. */
export function auditMessage(catalog: Catalog | null, r: AuditReport): string {
  const owner = catalog?.business.ownerName ?? '';
  const brand = catalog?.business.brandName ?? 'A&A Creations';
  const from = owner && !isPlaceholder(owner) ? `${owner} from ${brand}` : brand;
  const name = r.lead ? r.lead.contact_name || r.lead.business_name : '';
  const site = siteName(r.audit.final_url || r.audit.url);
  const lines = r.top.map((f, i) => `${i + 1}. ${f.short.charAt(0).toUpperCase()}${f.short.slice(1)}`);
  const head = `Hi${name ? ` ${name}` : ''}, this is ${from}. I ran a free check of ${site}: it scored ${r.audit.score ?? 0}/100.`;
  const body = lines.length ? `The main things holding it back:\n${lines.join('\n')}` : 'It is in good shape overall.';
  const intro = r.lead && r.lead.contact_count > 0 ? '' : ' Reply STOP and I will not message again.';
  return `${head}\n\n${body}\n\nI can send you the full report as a PDF and show how we would fix these.${intro}`;
}
