// Outreach: contact channels, outcomes and the follow-up cadence from the sales playbook
// (private/playbook/JEWELLERY-TOOLS-PLAYBOOK.md section 10.4): touches on Day 0, 2, 5, 10 and 30 counted from
// the first contact. After the Day 30 touch with no reply, suggest Lost with the reason "no response".
// Pure functions: used by the server (log contact) and the UI (suggestion preview).
import type { LeadStatus } from './constants.ts';

export const CONTACT_CHANNELS = ['whatsapp', 'call', 'visit', 'email', 'linkedin', 'other'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];
export const CONTACT_CHANNEL_LABEL: Record<ContactChannel, string> = {
  whatsapp: 'WhatsApp',
  call: 'Call',
  visit: 'Visit',
  email: 'Email',
  linkedin: 'LinkedIn',
  other: 'Other'
};

export const CONTACT_OUTCOMES = ['no_reply', 'replied', 'interested', 'meeting_booked', 'not_interested', 'opted_out', 'wrong_number'] as const;
export type ContactOutcome = (typeof CONTACT_OUTCOMES)[number];
export const CONTACT_OUTCOME_LABEL: Record<ContactOutcome, string> = {
  no_reply: 'No reply yet',
  replied: 'Replied',
  interested: 'Interested',
  meeting_booked: 'Meeting / demo booked',
  not_interested: 'Not interested',
  opted_out: 'Asked not to be contacted',
  wrong_number: 'Wrong number'
};

export const LEAD_PRIORITIES = ['hot', 'warm', 'cold'] as const;
export type LeadPriority = (typeof LEAD_PRIORITIES)[number];
export const LEAD_PRIORITY_LABEL: Record<LeadPriority, string> = { hot: 'Hot', warm: 'Warm', cold: 'Cold' };

/** Days after the first contact on which to touch base again. */
export const CADENCE_DAYS = [0, 2, 5, 10, 30] as const;

export interface CadenceInput {
  /** Day 0: the date of the first logged contact (YYYY-MM-DD), or null if this is the first one. */
  firstContactOn: string | null;
  /** Date of the contact being logged (YYYY-MM-DD). */
  contactOn: string;
  outcome: ContactOutcome;
  /** Current lead status (clients: pass null; status suggestions are then left out). */
  status: LeadStatus | null;
}

export interface CadenceSuggestion {
  /** Suggested next follow-up date, or null for "no more follow-ups". */
  followUpDate: string | null;
  /** Suggested new lead status, or null to keep the current one. */
  status: LeadStatus | null;
  /** Reason to record when the suggestion is Lost. */
  lostReason: string;
  /** True when the person asked not to be contacted again. */
  doNotContact: boolean;
  /** Days since Day 0 at this contact. */
  day: number;
  /** The cadence day the suggested follow-up lands on, if any. */
  nextDay: number | null;
  /** One line explaining the suggestion. */
  note: string;
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86400000;
}

export function addDaysIso(date: string, days: number): string {
  const d = new Date((dayNumber(date) + days) * 86400000);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round(dayNumber(to) - dayNumber(from));
}

const ENGAGED: ContactOutcome[] = ['replied', 'interested', 'meeting_booked'];

export function suggestNext(input: CadenceInput): CadenceSuggestion {
  const anchor = input.firstContactOn ?? input.contactOn;
  const day = Math.max(0, daysBetween(anchor, input.contactOn));
  const base = { lostReason: '', doNotContact: false, day };
  const forLead = input.status !== null;

  if (input.outcome === 'opted_out') {
    return { ...base, followUpDate: null, status: forLead ? 'lost' : null, lostReason: 'opted out', doNotContact: true, nextDay: null, note: 'They asked not to be contacted: no more follow-ups, ever.' };
  }
  if (input.outcome === 'not_interested') {
    return { ...base, followUpDate: null, status: forLead ? 'lost' : null, lostReason: 'not interested', nextDay: null, note: 'Not interested: close it. You may try in person again after 90 days.' };
  }
  if (input.outcome === 'wrong_number') {
    return { ...base, followUpDate: null, status: null, nextDay: null, note: 'Fix the phone number before the next touch.' };
  }
  if (input.status === 'won' || input.status === 'lost') {
    return { ...base, followUpDate: null, status: null, nextDay: null, note: 'This lead is closed, so no follow-up is suggested.' };
  }

  const nextDay = CADENCE_DAYS.find((d) => d > day) ?? null;
  const engaged = ENGAGED.includes(input.outcome);

  if (nextDay === null) {
    if (engaged) {
      return { ...base, followUpDate: addDaysIso(input.contactOn, 7), status: null, nextDay: null, note: 'They replied after the cadence ended: follow up in a week.' };
    }
    return {
      ...base,
      followUpDate: null,
      status: forLead ? 'lost' : null,
      lostReason: 'no response',
      nextDay: null,
      note: `Day ${day}: no reply after the Day 30 touch. Suggest closing it as Lost (no response).`
    };
  }

  let status: LeadStatus | null = null;
  if (forLead && input.status === 'new') status = engaged ? 'contacted' : 'follow_up';
  return {
    ...base,
    followUpDate: addDaysIso(anchor, nextDay),
    status: status === input.status ? null : status,
    nextDay,
    note: `Day ${day} touch logged. Next touch on Day ${nextDay}.`
  };
}
