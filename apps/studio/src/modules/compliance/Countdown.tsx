// One breach notice clock. Only this small component re-renders each second, and only while its tab is the
// active one, the window is visible and the clock is on screen (IntersectionObserver). The parent page never
// re-renders for the tick. role="timer" is not announced every second (implicit aria-live="off").
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useTab } from '../../hooks.ts';
import { Badge } from '../../components/ui.tsx';
import type { Tone } from '../../components/ui.tsx';
import { formatDateTime } from '../../format.ts';
import { DPDP_IN_FORCE_LABEL, clockState, formatDuration } from '../../../shared/compliance.ts';
import type { BreachClock } from '../../../shared/compliance.ts';

function useTicking(ref: RefObject<HTMLElement | null>, enabled: boolean): number {
  const tab = useTab();
  const [now, setNow] = useState(() => Date.now());
  const [onScreen, setOnScreen] = useState(true);
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => setOnScreen(entries.some((e) => e.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const running = enabled && tab.active && onScreen && pageVisible;
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  return now;
}

export function clockText(c: BreachClock, nowMs: number): { tone: Tone; badge: string; detail: string } {
  const s = clockState(c, nowMs);
  switch (s.state) {
    case 'sent':
      return { tone: 'green', badge: 'Sent', detail: formatDateTime(c.sentAt) };
    case 'overdue':
      return { tone: 'red', badge: 'Overdue', detail: `${formatDuration(s.msLeft ?? 0)} late` };
    case 'running':
      return { tone: (s.msLeft ?? 0) < 2 * 3_600_000 ? 'red' : 'amber', badge: 'Due', detail: `${formatDuration(s.msLeft ?? 0)} left` };
    case 'asap':
      return { tone: 'red', badge: 'Due now', detail: 'Without delay' };
    case 'not_in_force':
      return { tone: 'plain', badge: 'Not in force yet', detail: `Applies to incidents ${DPDP_IN_FORCE_LABEL}` };
    default:
      return { tone: 'plain', badge: 'Not needed', detail: 'Does not apply to this incident' };
  }
}

/** Badge + live time left for one clock. */
export function Countdown({ clock }: { clock: BreachClock }) {
  const ref = useRef<HTMLSpanElement>(null);
  const live = !clock.sentAt && clock.applies && clock.inForce && !!clock.dueAt;
  const now = useTicking(ref, live);
  const t = clockText(clock, now);
  return (
    <span ref={ref} className="cc-clock" data-testid={`clock-${clock.kind}`}>
      <Badge tone={t.tone}>{t.badge}</Badge>
      <span className="cc-clock-time" role={live ? 'timer' : undefined}>
        {t.detail}
      </span>
    </span>
  );
}
