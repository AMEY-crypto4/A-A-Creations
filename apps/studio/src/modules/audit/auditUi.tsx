// Small pieces shared by the audit pages: score badge and polling while audits run.
import { useEffect } from 'react';
import { useTab } from '../../hooks.ts';
import { Badge } from '../../components/ui.tsx';
import { scoreBand } from '../../../shared/finder.ts';

/** Reloads every 2 s while audits are waiting or running and this tab is in front. */
export function usePoll(active: boolean, reload: () => void): void {
  const tab = useTab();
  useEffect(() => {
    if (!active || !tab.active) return;
    const t = setInterval(reload, 2000);
    return () => clearInterval(t);
  }, [active, tab.active, reload]);
}

export function ScoreBadge({ score }: { score: number | null }) {
  const b = scoreBand(score);
  return <Badge tone={b.tone}>{score === null ? b.label : `${score}/100 · ${b.label}`}</Badge>;
}
