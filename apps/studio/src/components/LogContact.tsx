// "Log contact" quick action for leads and clients: channel, outcome, note and date. It shows the playbook
// cadence suggestion (Day 0, 2, 5, 10, 30) live and pre-fills the next follow-up date, which stays editable.
// The server applies the same rules (shared/cadence.ts) and keeps the timeline.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage, fieldErrors, post } from '../api.ts';
import { formatDate, todayIso } from '../format.ts';
import { Icon } from './Icon.tsx';
import { Checkbox, Dialog, Notice, SelectField, TextArea, TextField, options, toast } from './ui.tsx';
import { CONTACT_CHANNELS, CONTACT_CHANNEL_LABEL, CONTACT_OUTCOMES, CONTACT_OUTCOME_LABEL, addDaysIso, suggestNext } from '../../shared/cadence.ts';
import type { ContactChannel, ContactOutcome } from '../../shared/cadence.ts';
import { LEAD_STATUS_LABEL } from '../../shared/constants.ts';
import type { LeadStatus } from '../../shared/constants.ts';

export interface ContactSubject {
  type: 'lead' | 'client';
  id: number;
  name: string;
  /** Lead status; null for clients. */
  status: LeadStatus | null;
  first_contacted_on: string | null;
  whatsapp_opt_in_at: string | null;
  do_not_contact: number | boolean;
  contact_count: number;
  /** Set when they withdrew marketing consent (website data request or by hand). */
  marketing_withdrawn_at?: string | null;
}

interface Values {
  channel: ContactChannel;
  outcome: ContactOutcome;
  contacted_on: string;
  note: string;
  follow_up_date: string;
  markLost: boolean;
  lost_reason: string;
  whatsapp_opt_in: boolean;
  do_not_contact: boolean;
}

function initialValues(today: string): Values {
  return {
    channel: 'whatsapp',
    outcome: 'no_reply',
    contacted_on: today,
    note: '',
    follow_up_date: '',
    markLost: false,
    lost_reason: '',
    whatsapp_opt_in: false,
    do_not_contact: false
  };
}

function suggestionFor(v: Values, subject: ContactSubject, today: string) {
  return suggestNext({
    firstContactOn: subject.first_contacted_on,
    contactOn: v.contacted_on && v.contacted_on <= today ? v.contacted_on : today,
    outcome: v.outcome,
    status: subject.status
  });
}

/** Applies the cadence suggestion to the form (the follow-up date only until the owner edits it). */
function withSuggestion(v: Values, subject: ContactSubject, today: string, keepDate: boolean): Values {
  const s = suggestionFor(v, subject, today);
  return {
    ...v,
    follow_up_date: keepDate ? v.follow_up_date : (s.followUpDate ?? ''),
    markLost: s.status === 'lost',
    lost_reason: s.status === 'lost' ? s.lostReason : v.lost_reason
  };
}

export function LogContactDialog({ subject, open, onClose }: { subject: ContactSubject; open: boolean; onClose: () => void }) {
  const formId = useId();
  const today = todayIso();
  const [values, setValues] = useState<Values>(() => withSuggestion(initialValues(today), subject, today, false));
  const touchedFollowUp = useRef(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Values>(k: K, v: Values[K]) => setValues((cur) => ({ ...cur, [k]: v }));
  /** Outcome and date drive the suggestion. */
  const setDriver = <K extends 'outcome' | 'contacted_on'>(k: K, v: Values[K]) =>
    setValues((cur) => withSuggestion({ ...cur, [k]: v }, subject, today, touchedFollowUp.current));

  useEffect(() => {
    if (open) {
      const t = todayIso();
      setValues(withSuggestion(initialValues(t), subject, t, false));
      touchedFollowUp.current = false;
      setErrors({});
      setError('');
    }
    // Reset only when the dialog opens.
  }, [open]);

  const suggestion = useMemo(() => suggestionFor(values, subject, today), [values, subject, today]);

  const dnc = !!subject.do_not_contact;
  // Opting out always sets do-not-contact.
  const stop = values.do_not_contact || values.outcome === 'opted_out';
  const needsConsent = values.channel === 'whatsapp' && !subject.whatsapp_opt_in_at && !values.whatsapp_opt_in;
  const autoStatus = subject.status === 'new' && suggestion.status && suggestion.status !== 'lost' ? suggestion.status : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const body: Record<string, unknown> = {
        channel: values.channel,
        outcome: values.outcome,
        note: values.note,
        contacted_on: values.contacted_on,
        follow_up_date: stop || values.markLost ? null : values.follow_up_date || null,
        whatsapp_opt_in: values.whatsapp_opt_in,
        do_not_contact: stop
      };
      if (subject.type === 'lead' && values.markLost) {
        body.status = 'lost';
        body.lost_reason = values.lost_reason;
      }
      await post(`/api/${subject.type === 'lead' ? 'leads' : 'clients'}/${subject.id}/contacts`, body);
      toast(`Contact with ${subject.name} logged.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={`Log contact: ${subject.name}`}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" form={formId} disabled={busy}>
            <Icon name="check" /> Save contact
          </button>
        </>
      }
    >
      <form id={formId} className="log-contact" onSubmit={submit} aria-label={`Log contact with ${subject.name}`} noValidate>
        {subject.marketing_withdrawn_at ? (
          <Notice tone="warn" title="Marketing consent withdrawn">
            On {formatDate(subject.marketing_withdrawn_at.slice(0, 10))}. Send no offers or sales follow-ups; replies about their own request are fine.
          </Notice>
        ) : null}
        {dnc ? (
          <Notice tone="warn" title="Marked do not contact">
            Log only contacts they started. No follow-up will be set.
          </Notice>
        ) : null}
        <div className="form-grid">
          <SelectField label="Channel" value={values.channel} onChange={(v) => set('channel', v as ContactChannel)} options={options(CONTACT_CHANNELS, CONTACT_CHANNEL_LABEL)} />
          <SelectField label="Outcome" value={values.outcome} onChange={(v) => setDriver('outcome', v as ContactOutcome)} options={options(CONTACT_OUTCOMES, CONTACT_OUTCOME_LABEL)} />
          <TextField label="Contacted on" type="date" value={values.contacted_on} max={today} min={addDaysIso(today, -365)} onChange={(v) => setDriver('contacted_on', v)} error={errors.contacted_on} />
          <TextField
            label="Next follow-up"
            type="date"
            value={stop || values.markLost ? '' : values.follow_up_date}
            readOnly={stop || values.markLost}
            onChange={(v) => {
              touchedFollowUp.current = true;
              set('follow_up_date', v);
            }}
            hint={stop || values.markLost ? 'No follow-up.' : suggestion.followUpDate ? `Suggested: ${formatDate(suggestion.followUpDate)}` : 'Leave empty for no follow-up.'}
            error={errors.follow_up_date}
          />
        </div>
        <TextArea label="Note" value={values.note} onChange={(v) => set('note', v)} rows={2} maxLength={1000} placeholder="What was said, what they need" error={errors.note} />
        <p className="cadence-note" data-testid="cadence-note">
          <Icon name="calendar" /> {suggestion.note}
          {autoStatus ? ` Status moves to ${LEAD_STATUS_LABEL[autoStatus]}.` : ''}
        </p>
        {subject.type === 'lead' && (suggestion.status === 'lost' || values.markLost) ? (
          <div className="form-grid">
            <Checkbox label="Mark this lead as Lost" checked={values.markLost} onChange={(v) => set('markLost', v)} />
            {values.markLost ? <TextField label="Lost reason" value={values.lost_reason} onChange={(v) => set('lost_reason', v)} maxLength={100} /> : null}
          </div>
        ) : null}
        {subject.whatsapp_opt_in_at ? (
          <p className="hint">WhatsApp opt-in logged on {formatDate(subject.whatsapp_opt_in_at)}.</p>
        ) : (
          <Checkbox
            label="They agreed to receive WhatsApp messages"
            checked={values.whatsapp_opt_in}
            onChange={(v) => set('whatsapp_opt_in', v)}
            hint="Logs the contact date as their WhatsApp opt-in date."
          />
        )}
        {needsConsent && !dnc ? (
          <Notice tone="warn" title="No WhatsApp opt-in logged">
            The sales playbook asks for their agreement before you send WhatsApp messages. Tick the box above once they agree.
          </Notice>
        ) : null}
        {!dnc ? (
          <Checkbox
            label="Do not contact again"
            checked={stop}
            onChange={(v) => set('do_not_contact', v)}
            hint={values.outcome === 'opted_out' ? 'Always on when they opted out.' : 'Blocks WhatsApp buttons and follow-ups for this record.'}
          />
        ) : null}
        {error ? (
          <Notice tone="error" title="Not saved">
            {error}
          </Notice>
        ) : null}
      </form>
    </Dialog>
  );
}

/** Button + dialog. Place it outside any other <form>. */
export function LogContactButton({ subject, small, label = 'Log contact' }: { subject: ContactSubject; small?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`btn ${small ? 'small' : ''}`} onClick={() => setOpen(true)} aria-label={small ? `Log contact with ${subject.name}` : undefined}>
        <Icon name="check" /> {label}
      </button>
      <LogContactDialog subject={subject} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** "Day N · 3 contacts · last 4 Dec" summary for lists and headers. */
export function contactSummary(s: { first_contacted_on: string | null; contact_count: number; last_contacted_at: string | null }, today: string): string {
  if (!s.contact_count) return 'Not contacted yet';
  const parts = [`${s.contact_count} contact${s.contact_count === 1 ? '' : 's'}`];
  if (s.first_contacted_on) {
    const [y, m, d] = s.first_contacted_on.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    const day = Math.round((Date.UTC(ty ?? 0, (tm ?? 1) - 1, td ?? 1) - Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)) / 86400000);
    parts.push(`Day ${day}`);
  }
  if (s.last_contacted_at) parts.push(`last ${formatDate(s.last_contacted_at.slice(0, 10))}`);
  return parts.join(' · ');
}
