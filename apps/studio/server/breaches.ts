// Breach log rows, their notice clocks (shared/compliance.ts) and templates A to D from
// docs/INCIDENT-RESPONSE.md §4, filled in from the record and the business profile. The owner copies the text
// into email or WhatsApp; Studio never sends anything itself.
import { one } from './db.ts';
import type { AppContext } from './router.ts';
import { notFound } from './errors.ts';
import { loadBusiness } from './business-file.ts';
import { isPlaceholder } from '@aa/core';
import { BREACH_DATA_LABEL, BREACH_SYSTEM_LABEL, breachClocks } from '../shared/compliance.ts';
import type { BreachClock, BreachData, BreachRole, BreachSystem } from '../shared/compliance.ts';

export interface BreachRow {
  id: number;
  title: string;
  description: string;
  detected_at: string;
  aware_at: string;
  role: BreachRole;
  client_id: number | null;
  data_categories: string;
  systems: string;
  people_affected: number;
  cert_in_applies: number;
  cert_in_sent_at: string | null;
  board_initial_sent_at: string | null;
  board_detailed_sent_at: string | null;
  extension_requested_at: string | null;
  principals_notified_at: string | null;
  client_notified_at: string | null;
  cause: string;
  mitigation: string;
  remediation: string;
  lessons: string;
  status: 'open' | 'closed';
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BreachView extends Omit<BreachRow, 'data_categories' | 'systems'> {
  data_categories: BreachData[];
  systems: BreachSystem[];
  client_name: string | null;
  clocks: BreachClock[];
}

function parseList<T extends string>(json: string): T[] {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as T[]) : [];
  } catch {
    return [];
  }
}

export function getBreach(app: AppContext, id: number): BreachRow {
  const b = one<BreachRow>(app.db, 'SELECT * FROM breaches WHERE id = ?', id);
  if (!b) throw notFound('Incident not found.');
  return b;
}

export function breachView(app: AppContext, b: BreachRow): BreachView {
  const client = b.client_id ? one<{ business_name: string }>(app.db, 'SELECT business_name FROM clients WHERE id = ?', b.client_id) : undefined;
  return { ...b, data_categories: parseList<BreachData>(b.data_categories), systems: parseList<BreachSystem>(b.systems), client_name: client?.business_name ?? null, clocks: breachClocks(b) };
}

/** "7 Dec 2026, 14:05 IST". */
export function ist(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const f = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${f.format(d)} IST`;
}

const real = (s: string | undefined) => (s && !isPlaceholder(s) ? s : '');
const or = (s: string, fallback: string) => (s.trim() ? s.trim() : fallback);

export interface BreachTemplate {
  id: 'A' | 'B' | 'C' | 'D';
  title: string;
  when: string;
  text: string;
}

export function breachTemplates(app: AppContext, b: BreachView): BreachTemplate[] {
  const biz = loadBusiness(app.config.businessJsonPath);
  const org = real(biz.legal.tradeName) || biz.brand.name;
  const officer = real(biz.grievance.officerName) || real(biz.owner.fullName) || '{{grievance officer name}}';
  const email = real(biz.grievance.email) || real(biz.contact.email) || '{{email}}';
  const phone = real(biz.contact.phoneDisplay) || '{{phone}}';
  const city = real(biz.location.city);
  const data = b.data_categories.map((d) => BREACH_DATA_LABEL[d].toLowerCase()).join(', ') || '{{the information involved}}';
  const systems = b.systems.map((s) => BREACH_SYSTEM_LABEL[s]).join('; ') || '{{systems affected}}';
  const what = or(b.description, b.title);
  const people = b.people_affected ? `${b.people_affected} ${b.people_affected === 1 ? 'person' : 'people'}` : '{{number of people}}';
  const mitigation = or(b.mitigation, '{{containment and fixes}}');
  const noticeReport = b.principals_notified_at ? `Affected people were told on ${ist(b.principals_notified_at)} (${people}).` : 'Affected people have not been told yet: {{when and how they will be told}}.';

  const a = [
    `Subject: Important: an incident affecting your information with ${org}`,
    '',
    'Hello {{name}},',
    '',
    `On ${ist(b.aware_at)} we found that ${what.replace(/\.$/, '')}. The information involved was ${data}. {{It was / was not}} {{further detail on extent and timing}}.`,
    '',
    'What this could mean for you: {{likely consequences, e.g. you may receive unexpected calls or messages}}.',
    '',
    `What we have done: ${mitigation}`,
    '',
    'What you can do: ignore messages claiming to be from us that ask for payment or codes; we will never ask for OTPs or bank details. {{other steps}}',
    '',
    `Questions: ${officer}, ${email}, ${phone}. We are sorry this happened.`,
    org
  ].join('\n');

  const bText = [
    `Detailed report to the Data Protection Board (Rule 7(2)(b)): ${org}`,
    '',
    `1. Description of the breach: ${what} Became aware: ${ist(b.aware_at)}. Detected: ${ist(b.detected_at)}. Systems: ${systems}. Data: ${data}. People affected: ${people}.`,
    `2. Events, circumstances and reasons: ${or(b.cause, '{{broad facts on what happened and why}}')}`,
    `3. Measures taken or proposed to mitigate risk: ${mitigation}`,
    `4. Findings on who caused it: {{findings, if known}}`,
    `5. Remedial steps to prevent a repeat: ${or(b.remediation, '{{remedial steps}}')}`,
    `6. Notices to affected people: ${noticeReport}`,
    '',
    `Business contact: ${officer}, ${biz.grievance.officerRole || 'Grievance Officer'}, ${email}, ${phone}.`
  ].join('\n');

  const c = [
    'To: incident@cert-in.org.in',
    `Subject: Incident report: ${org}${city ? `, ${city}` : ''}`,
    '',
    `Reporter: ${officer}, ${email}, ${phone}`,
    `Organisation: ${org}, ${biz.legal.entityType || 'sole proprietorship'}${city ? `, ${city}` : ''}`,
    `Incident type: {{e.g. data breach, data leak, unauthorised access, website defacement, malicious code}}`,
    `Date and time noticed: ${ist(b.aware_at)} (detected ${ist(b.detected_at)})`,
    `Systems affected: ${systems} {{add IP addresses or URLs}}`,
    `Description: ${what}`,
    `Actions taken: ${mitigation}`,
    `Personal data involved: ${b.data_categories.length ? `yes (${data}; ${people})` : '{{yes or no}}'}`,
    '',
    "Check cert-in.org.in for CERT-In's current incident reporting form before sending."
  ].join('\n');

  const client = b.client_name ?? '{{client}}';
  const d = [
    `Subject: Security incident affecting ${client}: action needed`,
    '',
    `Hello {{client contact}}, on ${ist(b.aware_at)} we became aware that ${what.replace(/\.$/, '')}, affecting ${systems}. Data involved: ${data}; ${people}. We have ${mitigation.replace(/\.$/, '')}.`,
    '',
    'As the Data Fiduciary for your visitors\' data you may need to notify the affected people and, from 13 May 2027, the Data Protection Board. We attach the details you need for those notices and will support you.',
    '',
    `Contact: ${biz.owner.displayName || officer}, ${phone}, ${email}.`
  ].join('\n');

  const out: BreachTemplate[] = [
    { id: 'A', title: 'To an affected person', when: 'Without delay (DPDP Rule 7(1), from 13 May 2027)', text: a },
    { id: 'B', title: 'Detailed report to the Data Protection Board', when: 'Within 72 hours (Rule 7(2)(b), from 13 May 2027)', text: bText },
    { id: 'C', title: 'CERT-In incident report', when: 'Within 6 hours (in force today)', text: c }
  ];
  if (b.role === 'processor') out.push({ id: 'D', title: 'A&A (processor) to the client', when: "Within 24 hours (A&A's DPA)", text: d });
  return out;
}
