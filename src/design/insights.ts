import type { ReactNode } from 'react';
import type { AppIconName } from '@/design/Icons';
import type { InsightAction } from '@/design/InsightCard';

export interface Insight {
  /** Stable id of this insight; what "Dismiss" remembers. */
  id: string;
  /** Rule kind that produced it; what "Don't show this kind again" remembers. */
  kind: string;
  title: ReactNode;
  sentence: ReactNode;
  icon?: AppIconName;
  action?: InsightAction;
  /** Question for the "Ask AI" link. */
  askAi?: string;
  /** True when a model wrote the words (from facts the app worked out). Shown as a small "AI" mark. */
  ai?: boolean;
  /** Shown beside the "AI" mark: when the words were written, if not for the numbers on screen now. */
  aiNote?: string;
}

/** Drop insights the user dismissed (by id) or muted (by kind). */
export function visibleInsights<T extends Pick<Insight, 'id' | 'kind'>>(
  insights: readonly T[],
  preferences: { dismissed: readonly string[]; muted: readonly string[] },
): T[] {
  const dismissed = new Set(preferences.dismissed);
  const muted = new Set(preferences.muted);
  return insights.filter((insight) => !dismissed.has(insight.id) && !muted.has(insight.kind));
}
