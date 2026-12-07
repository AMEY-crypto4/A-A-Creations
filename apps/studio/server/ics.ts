// iCalendar (.ics) export of follow-ups, so reminders reach the owner's phone calendar. One VEVENT per
// follow-up at 10:00 local time (floating, so the phone's own time zone applies) with a 15-minute reminder.
// Only the lead/client name and phone go into the event: no notes, emails or other personal data.

export interface FollowUpEvent {
  /** Stable id, e.g. "lead-12": re-importing updates the same event instead of adding a copy. */
  uid: string;
  date: string;
  name: string;
  phone: string;
  /** Late follow-ups are moved to today; this keeps the original date for the description. */
  originalDate?: string;
}

/** Escapes TEXT values (RFC 5545 3.3.11). */
export function icsEscape(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Folds a content line at 75 octets without splitting a UTF-8 character (RFC 5545 3.1). */
export function icsFold(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch, 'utf8');
    const limit = out.length ? 74 : 75; // continuation lines start with a space
    if (bytes + size > limit) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += size;
  }
  out.push(cur);
  return out.join('\r\n ');
}

function compactDate(date: string): string {
  return date.replace(/-/g, '');
}

function utcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function buildFollowUpsIcs(events: FollowUpEvent[], nowMs: number, calendarName = 'A&A Studio follow-ups'): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//A&A Creations//Studio//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(calendarName)}`
  ];
  const stamp = utcStamp(nowMs);
  for (const e of events) {
    const day = compactDate(e.date);
    const summary = `Follow up: ${e.name}`;
    const description = [e.name, e.phone ? `Phone: ${e.phone}` : '', e.originalDate && e.originalDate !== e.date ? `Was due ${e.originalDate}` : '']
      .filter(Boolean)
      .join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}-${day}@studio.aa-creations.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${day}T100000`,
      `DTEND:${day}T101500`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(description)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-PT15M',
      `DESCRIPTION:${icsEscape(summary)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(icsFold).join('\r\n')}\r\n`;
}
